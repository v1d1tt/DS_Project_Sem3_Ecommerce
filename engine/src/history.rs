//! Undo and redo with two stacks.
//!
//! `record` pushes a command on the "done" stack and empties the "undone"
//! stack. `undo` moves the top command from done to undone; `redo` moves it back.
//! A history can keep at most `limit` commands: past it, the oldest is forgotten.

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

    /// All items, the bottom one first.
    pub fn to_vec(&self) -> Vec<T>
    where
        T: Clone,
    {
        self.items.clone()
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

impl<C: Clone> History<C> {
    /// An empty history that keeps at most `limit` commands (at least 1).
    pub fn with_limit(limit: usize) -> Self {
        Self {
            done: Stack::new(),
            undone: Stack::new(),
            limit: limit.max(1),
        }
    }

    /// A history from its two stacks, the bottom items first.
    pub fn restore(done: Vec<C>, undone: Vec<C>, limit: usize) -> Self {
        let mut history = Self::with_limit(limit);
        let extra = done.len().saturating_sub(history.limit);
        history.done.items = done.into_iter().skip(extra).collect();
        history.undone.items = undone;
        history
    }

    /// Record a command that was just done. What was undone before is lost now.
    pub fn record(&mut self, cmd: C) {
        self.done.push(cmd);
        if self.done.len() > self.limit {
            // Moves every other item, but the stack is short.
            self.done.items.remove(0);
        }
        self.undone.clear();
    }

    /// Take back the last done command.
    pub fn undo(&mut self) -> Option<C> {
        Self::shift(&mut self.done, &mut self.undone)
    }

    /// Redo the last undone command.
    pub fn redo(&mut self) -> Option<C> {
        Self::shift(&mut self.undone, &mut self.done)
    }

    /// Move the top of `from` to `to`.
    fn shift(from: &mut Stack<C>, to: &mut Stack<C>) -> Option<C> {
        let cmd = from.pop()?;
        to.push(cmd.clone());
        Some(cmd)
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
    use proptest::prelude::*;

    #[test]
    fn stack_basics() {
        let mut s = Stack::new();
        assert!(s.is_empty() && s.peek().is_none() && s.pop().is_none());
        s.push(1);
        s.push(2);
        s.push(3);
        assert_eq!((s.len(), s.peek()), (3, Some(&3)));
        assert_eq!(s.to_vec(), [1, 2, 3]);
        assert_eq!(s.pop(), Some(3));
    }

    #[test]
    fn undo_redo_round_trip() {
        let mut h = History::with_limit(9);
        h.record("a");
        h.record("b");
        assert_eq!(h.undo(), Some("b"));
        assert_eq!(h.redo(), Some("b"));
        assert_eq!(h.redo(), None);
        h.clear();
        assert_eq!(h.undo(), None);
    }

    #[test]
    fn a_limited_history_forgets_the_oldest() {
        let mut h = History::with_limit(3);
        for x in 1..=5 {
            h.record(x);
        }
        assert_eq!(h.done().to_vec(), [3, 4, 5]);
        for _ in 0..3 {
            assert!(h.undo().is_some());
        }
        assert_eq!(h.undo(), None);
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
            // Reference: all commands in order, a cursor between done and undone,
            // and a floor below which commands are forgotten.
            let mut cmds: Vec<u8> = Vec::new();
            let mut cursor = 0usize;
            let mut floor = 0usize;
            for op in ops {
                match op {
                    Op::Record(x) => {
                        mine.record(x);
                        cmds.truncate(cursor);
                        cmds.push(x);
                        cursor += 1;
                        if cursor - floor > limit { floor += 1; }
                    }
                    Op::Undo => {
                        let expected = (cursor > floor).then(|| { cursor -= 1; cmds[cursor] });
                        prop_assert_eq!(mine.undo(), expected);
                    }
                    Op::Redo => {
                        let expected = (cursor < cmds.len()).then(|| { cursor += 1; cmds[cursor - 1] });
                        prop_assert_eq!(mine.redo(), expected);
                    }
                }
                prop_assert_eq!(mine.done().to_vec(), cmds[floor..cursor].to_vec());
                let undone: Vec<u8> = cmds[cursor..].iter().rev().copied().collect();
                prop_assert_eq!(mine.undone().to_vec(), undone);
            }
        }
    }
}
