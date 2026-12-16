//! Undo and redo with two stacks.
//!
//! `record` pushes a command on the "done" stack and empties the "undone"
//! stack. `undo` moves the top command from done to undone; `redo` moves it back.
//! A history can keep at most `limit` commands: past it, the oldest is forgotten.

use crate::trace::Tracer;

/// A last-in, first-out stack built on a `Vec`. The top is the end of the `Vec`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Stack<T> {
    items: Vec<T>,
}

impl<T> Default for Stack<T> {
    fn default() -> Self {
        Self { items: Vec::new() }
    }
}

impl<T> Stack<T> {
    /// An empty stack.
    pub fn new() -> Self {
        Self::default()
    }

    /// Put an item on top.
    pub fn push(&mut self, item: T) {
        self.items.push(item);
    }

    /// Take the top item off.
    pub fn pop(&mut self) -> Option<T> {
        self.items.pop()
    }

    /// The top item, without removing it.
    pub fn peek(&self) -> Option<&T> {
        self.items.last()
    }

    /// Number of items.
    pub fn len(&self) -> usize {
        self.items.len()
    }

    /// True when the stack has no items.
    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    /// Items from the top down.
    pub fn iter(&self) -> impl Iterator<Item = &T> {
        self.items.iter().rev()
    }

    /// Take the bottom (oldest) item off. O(n), used only on short stacks.
    pub fn drop_bottom(&mut self) -> Option<T> {
        (!self.items.is_empty()).then(|| self.items.remove(0))
    }

    fn clear(&mut self) {
        self.items.clear();
    }
}

/// Undo and redo history of commands of type `C`.
#[derive(Debug, Clone)]
pub struct History<C: Clone> {
    done: Stack<C>,
    undone: Stack<C>,
    /// Most commands kept on the done stack.
    limit: usize,
}

impl<C: Clone> Default for History<C> {
    fn default() -> Self {
        Self::new()
    }
}

impl<C: Clone> History<C> {
    /// An empty history with no limit.
    pub fn new() -> Self {
        Self::with_limit(usize::MAX)
    }

    /// An empty history that keeps at most `limit` commands (at least 1).
    pub fn with_limit(limit: usize) -> Self {
        Self {
            done: Stack::new(),
            undone: Stack::new(),
            limit: limit.max(1),
        }
    }

    /// Record a command that was just done. Steps: "push" on the done stack,
    /// "forget-oldest" if the stack went past the limit, then "clear-redo" if
    /// there was anything to redo (it is lost now).
    pub fn record(&mut self, cmd: C, tracer: &mut impl Tracer) {
        let slot = self.done.len();
        self.done.push(cmd);
        tracer.step(slot as u32, "push", || format!("done #{slot}"));
        if self.done.len() > self.limit {
            self.done.drop_bottom();
            let limit = self.limit;
            tracer.step(0, "forget-oldest", || format!("keeps {limit}"));
        }
        if !self.undone.is_empty() {
            let lost = self.undone.len();
            self.undone.clear();
            tracer.step(0, "clear-redo", || format!("dropped {lost}"));
        }
    }

    /// Take back the last done command. Steps: "pop" from done, "push" onto undone.
    pub fn undo(&mut self, tracer: &mut impl Tracer) -> Option<C> {
        Self::shift(&mut self.done, &mut self.undone, "done", "undone", tracer)
    }

    /// Redo the last undone command. Steps: "pop" from undone, "push" onto done.
    pub fn redo(&mut self, tracer: &mut impl Tracer) -> Option<C> {
        Self::shift(&mut self.undone, &mut self.done, "undone", "done", tracer)
    }

    /// Move the top of `from` to `to`, tracing both halves.
    fn shift(
        from: &mut Stack<C>,
        to: &mut Stack<C>,
        from_name: &'static str,
        to_name: &'static str,
        tracer: &mut impl Tracer,
    ) -> Option<C> {
        let cmd = from.pop()?;
        let from_slot = from.len();
        tracer.step(from_slot as u32, "pop", || {
            format!("{from_name} #{from_slot}")
        });
        let to_slot = to.len();
        to.push(cmd.clone());
        tracer.step(to_slot as u32, "push", || format!("{to_name} #{to_slot}"));
        Some(cmd)
    }

    /// True when there is a command to undo.
    pub fn can_undo(&self) -> bool {
        !self.done.is_empty()
    }

    /// True when there is a command to redo.
    pub fn can_redo(&self) -> bool {
        !self.undone.is_empty()
    }

    /// The done stack (top is the newest command).
    pub fn done(&self) -> &Stack<C> {
        &self.done
    }

    /// The undone stack (top is the next command to redo).
    pub fn undone(&self) -> &Stack<C> {
        &self.undone
    }

    /// Forget everything.
    pub fn clear(&mut self) {
        self.done.clear();
        self.undone.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trace::{Count, Trace};
    use proptest::prelude::*;

    #[test]
    fn stack_basics() {
        let mut s = Stack::new();
        assert!(s.is_empty() && s.peek().is_none() && s.pop().is_none());
        s.push(1);
        s.push(2);
        s.push(3);
        assert_eq!((s.len(), s.peek()), (3, Some(&3)));
        assert_eq!(s.iter().copied().collect::<Vec<_>>(), [3, 2, 1]);
        assert_eq!(s.pop(), Some(3));
    }

    #[test]
    fn undo_redo_round_trip() {
        let mut h = History::new();
        let mut c = Count::default();
        h.record("a", &mut c);
        h.record("b", &mut c);
        assert_eq!(h.undo(&mut c), Some("b"));
        assert!(h.can_undo() && h.can_redo());
        assert_eq!(h.redo(&mut c), Some("b"));
        assert!(!h.can_redo());
        assert_eq!(h.redo(&mut c), None);
        h.clear();
        assert!(!h.can_undo() && !h.can_redo());
        assert_eq!(h.undo(&mut c), None);
    }

    #[test]
    fn trace_of_known_operations() {
        let mut h = History::new();
        let mut t = Trace::new("history", "ops");
        h.record('a', &mut t);
        h.record('b', &mut t);
        h.undo(&mut t);
        h.record('c', &mut t);
        assert_eq!(
            t.actions(),
            ["push", "push", "pop", "push", "push", "clear-redo"]
        );
        assert_eq!(h.done().iter().copied().collect::<Vec<_>>(), ['c', 'a']);
        assert!(!h.can_redo());
    }

    #[test]
    fn a_limited_history_forgets_the_oldest() {
        let mut h = History::with_limit(3);
        let mut t = Trace::new("history", "ops");
        for x in 1..=5 {
            h.record(x, &mut t);
        }
        assert_eq!(h.done().iter().copied().collect::<Vec<_>>(), [5, 4, 3]);
        assert_eq!(
            t.actions()
                .iter()
                .filter(|a| **a == "forget-oldest")
                .count(),
            2
        );
        for _ in 0..3 {
            assert!(h.undo(&mut t).is_some());
        }
        assert_eq!(h.undo(&mut t), None);
        assert_eq!(h.undone().len(), 3);
    }

    #[derive(Debug, Clone)]
    enum Op {
        Record(u8),
        Undo,
        Redo,
    }

    proptest! {
        #[test]
        fn matches_replay_model(
            ops in prop::collection::vec(
                prop_oneof![any::<u8>().prop_map(Op::Record), Just(Op::Undo), Just(Op::Redo)], 0..200),
            limit in prop_oneof![Just(usize::MAX), 1usize..12],
        ) {
            let mut mine = History::with_limit(limit);
            let mut t = Trace::new("history", "op");
            // Reference: all commands in order, a cursor between done and undone,
            // and a floor below which commands are forgotten.
            let mut cmds: Vec<u8> = Vec::new();
            let mut cursor = 0usize;
            let mut floor = 0usize;
            for op in ops {
                match op {
                    Op::Record(x) => {
                        mine.record(x, &mut t);
                        cmds.truncate(cursor);
                        cmds.push(x);
                        cursor += 1;
                        if cursor - floor > limit { floor += 1; }
                    }
                    Op::Undo => {
                        let expected = (cursor > floor).then(|| { cursor -= 1; cmds[cursor] });
                        prop_assert_eq!(mine.undo(&mut t), expected);
                    }
                    Op::Redo => {
                        let expected = (cursor < cmds.len()).then(|| { cursor += 1; cmds[cursor - 1] });
                        prop_assert_eq!(mine.redo(&mut t), expected);
                    }
                }
                let done: Vec<u8> = mine.done().iter().copied().collect();
                let undone: Vec<u8> = mine.undone().iter().copied().collect();
                prop_assert_eq!(done, cmds[floor..cursor].iter().rev().copied().collect::<Vec<_>>());
                prop_assert_eq!(undone, cmds[cursor..].to_vec());
                prop_assert_eq!(mine.can_undo(), cursor > floor);
                prop_assert_eq!(mine.can_redo(), cursor < cmds.len());
            }
        }
    }
}
