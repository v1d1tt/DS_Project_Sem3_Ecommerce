//! Traces: the steps one operation took inside a structure.
//!
//! The X-ray panel draws a trace. A trace is evidence, not decoration: each
//! step is recorded by the structure while it runs.
//!
//! Structures take `&mut impl Tracer`. Features pass a [`Trace`] to record the
//! steps; benchmarks pass [`Count`], which only counts, so the label strings are
//! never built (the label is a closure for that reason).

use serde::Serialize;

/// Receives the steps of an operation.
pub trait Tracer {
    /// Record one step. `label` is only called by tracers that keep labels.
    fn step(&mut self, node: u32, action: &'static str, label: impl FnOnce() -> String);
}

/// One step of an operation, such as "visit node 12" or "rotate left at 7".
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Step {
    /// Arena index of the node, or the array slot, the step touched.
    pub node: u32,
    /// What happened there, in a short fixed vocabulary per structure.
    pub action: &'static str,
    /// A human label for the node (a letter, a price, a title).
    pub label: String,
}

/// All steps of one operation.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Trace {
    pub structure: &'static str,
    pub operation: &'static str,
    pub steps: Vec<Step>,
}

/// Keeps every step with its label, for the X-ray.
impl Trace {
    pub fn new(structure: &'static str, operation: &'static str) -> Self {
        Self {
            structure,
            operation,
            steps: Vec::new(),
        }
    }

    /// Number of steps; the "work done" figure shown in the X-ray.
    pub fn len(&self) -> usize {
        self.steps.len()
    }

    pub fn is_empty(&self) -> bool {
        self.steps.is_empty()
    }

    /// The actions in order, for compact test assertions.
    pub fn actions(&self) -> Vec<&'static str> {
        self.steps.iter().map(|s| s.action).collect()
    }
}

impl Tracer for Trace {
    fn step(&mut self, node: u32, action: &'static str, label: impl FnOnce() -> String) {
        self.steps.push(Step {
            node,
            action,
            label: label(),
        });
    }
}

/// Counts steps and keeps nothing else. Used by the Lab and benchmarks.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Count(pub u64);

impl Tracer for Count {
    fn step(&mut self, _node: u32, _action: &'static str, _label: impl FnOnce() -> String) {
        self.0 += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trace_keeps_labels_and_count_does_not_build_them() {
        let mut t = Trace::new("demo", "op");
        t.step(3, "visit", || "c".into());
        assert_eq!(
            t.steps,
            vec![Step {
                node: 3,
                action: "visit",
                label: "c".into()
            }]
        );

        let mut c = Count::default();
        c.step(3, "visit", || unreachable!("Count must not build labels"));
        assert_eq!(c.0, 1);
    }
}
