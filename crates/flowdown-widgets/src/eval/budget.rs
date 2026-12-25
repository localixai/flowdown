//! What an evaluation may spend and make. One budget belongs to the outermost evaluation and is
//! handed to everything it reaches (a `<let>` it names, a function it calls), so neither a chain
//! of names nor a function that calls itself starts afresh: fuel bounds the time, the steps
//! inside one another the stack. What it makes is bounded where it is made: a text's length, a
//! list's items, how deep a value nests and how much it holds, so that writing or dropping a value
//! ends too. The npm package has the same limits and pays the same for the same work
//! (`widgets/expr/budget.ts`).

use std::sync::atomic::{AtomicU64, Ordering};

use crate::expr::Mistake;
use crate::number::count;
use crate::show::MAX_TEXT;
use crate::text::len16;
use crate::value::{Action, Value};

/// The fuel of an evaluation: a step of the tree, an item, or 64 characters or values gone through,
/// made or read by name.
const FUEL: f64 = 200_000.0;
/// What the expressions of one reply spend in a frame at most: twenty of them at their dearest.
const REPLY_FUEL: f64 = 20.0 * FUEL;
/// The most steps inside one another. A debug build of this crate takes the worst of them in 384 KiB
/// of stack, and `tests/fuzz.rs` on a thread of 512 KiB.
const MAX_STEPS: usize = 200;
/// The most items a list an expression makes may hold.
pub(super) const MAX_ITEMS: usize = 10_000;
/// How deep a value may nest: as deep as an expression can write one.
const MAX_NEST: usize = 64;
/// The most values one may hold in all, 64 characters of its texts counted as one and a value held
/// twice counted twice: a list of itself doubles at every step, and is written out whole.
const MAX_HELD: usize = 200_000;

/// What a text costs to copy or to go through, beside its place.
pub(super) fn weight(text: &str) -> usize {
    len16(text) >> 6
}

/// What a value costs to copy beside its place: a text by its length, the others are shared.
fn copying(value: &Value) -> usize {
    match value {
        Value::Text(text) => weight(text),
        Value::Null | Value::Bool(_) | Value::Number(_) => 0,
        Value::List(_) | Value::Record(_) | Value::Function(_) | Value::Action(_) => 0,
    }
}

/// What a reply's expressions have spent in this frame: an expression ends by itself, and thousands
/// of them, one for each item of a loop, end here. The bits of an `f64`, so that a reply read by
/// two threads is still one reply.
#[derive(Debug, Default)]
pub(crate) struct Spent(AtomicU64);

impl Spent {
    /// `work` done on an expression's budget, or on what the frame has left when that is less.
    pub(crate) fn on<T>(&self, work: impl FnOnce(&mut Budget) -> T) -> T {
        let spent = f64::from_bits(self.0.load(Ordering::Relaxed));
        let given = (REPLY_FUEL - spent).clamp(0.0, FUEL);
        let mut budget = Budget {
            fuel: given,
            steps: 0,
        };
        let value = work(&mut budget);
        let spent = spent + given - budget.fuel.max(0.0);
        self.0.store(spent.to_bits(), Ordering::Relaxed);
        value
    }
}

impl Clone for Spent {
    fn clone(&self) -> Self {
        Self(AtomicU64::new(self.0.load(Ordering::Relaxed)))
    }
}

/// What is left to an evaluation.
pub(crate) struct Budget {
    fuel: f64,
    steps: usize,
}

impl Budget {
    /// `steps` of work spent; a mistake once the fuel is gone.
    pub(super) fn spend(&mut self, steps: f64) -> Result<(), Mistake> {
        if steps > 0.0 {
            self.fuel -= steps;
        }
        if self.fuel < 0.0 {
            Err(Mistake)
        } else {
            Ok(())
        }
    }

    /// Pays for copying `value`, which a step read or made.
    pub(super) fn read(&mut self, value: &Value) -> Result<(), Mistake> {
        self.spend(count(copying(value)))
    }

    /// Pays for going through `items` and copying them.
    pub(super) fn through<'v>(
        &mut self,
        items: impl IntoIterator<Item = &'v Value>,
    ) -> Result<(), Mistake> {
        self.spend(count(items.into_iter().map(|v| 1 + copying(v)).sum()))
    }

    /// One step inside another, to be left when this succeeds.
    pub(super) fn enter(&mut self) -> Result<(), Mistake> {
        if self.steps >= MAX_STEPS {
            return Err(Mistake);
        }
        self.steps += 1;
        Ok(())
    }

    pub(super) fn leave(&mut self) {
        self.steps = self.steps.saturating_sub(1);
    }
}

/// `value`, when it holds no text and no list past the limits.
pub(super) fn checked(value: Value) -> Result<Value, Mistake> {
    let over = match &value {
        Value::Text(t) => t.len() > MAX_TEXT && len16(t) > MAX_TEXT,
        Value::List(items) => items.len() > MAX_ITEMS,
        Value::Null | Value::Bool(_) | Value::Number(_) => false,
        Value::Record(_) | Value::Function(_) | Value::Action(_) => false,
    };
    if over { Err(Mistake) } else { Ok(value) }
}

/// How deep the deepest of `values` nests, what they hold paid for; a mistake past the limits.
pub(super) fn deepest<'v>(
    values: impl IntoIterator<Item = &'v Value>,
    budget: &mut Budget,
) -> Result<usize, Mistake> {
    let mut left = MAX_HELD;
    let mut depth = 0;
    for value in values {
        depth = depth.max(nest(value, 0, &mut left)?);
    }
    budget.spend(count((MAX_HELD - left) >> 6))?;
    Ok(depth)
}

/// Whether `value` nests no deeper and holds no more than an expression may make.
pub(crate) fn fits(value: &Value) -> bool {
    nest(value, 0, &mut { MAX_HELD }).is_ok()
}

/// How deep `value` nests, `above` values around it already; `left` is what may still be counted.
fn nest(value: &Value, above: usize, left: &mut usize) -> Result<usize, Mistake> {
    take(1 + copying(value), left)?;
    match value {
        Value::Null | Value::Bool(_) | Value::Number(_) | Value::Text(_) => Ok(0),
        Value::List(items) => around(items.iter(), above, left),
        Value::Record(record) => {
            take(record.iter().map(|(key, _)| weight(key)).sum(), left)?;
            around(record.iter().map(|(_, v)| v), above, left)
        }
        Value::Function(f) if above + f.depth > MAX_NEST => Err(Mistake),
        Value::Function(f) => Ok(f.depth),
        Value::Action(action) => nest_action(action, above, left),
    }
}

/// `values` more counted, of the `left` that may be.
fn take(values: usize, left: &mut usize) -> Result<(), Mistake> {
    *left = left.checked_sub(values).ok_or(Mistake)?;
    Ok(())
}

/// How deep a value nests that holds `values`.
fn around<'v>(
    values: impl Iterator<Item = &'v Value>,
    above: usize,
    left: &mut usize,
) -> Result<usize, Mistake> {
    if above >= MAX_NEST {
        return Err(Mistake);
    }
    let mut depth = 0;
    for value in values {
        depth = depth.max(nest(value, above + 1, left)?);
    }
    Ok(depth + 1)
}

fn nest_action(action: &Action, above: usize, left: &mut usize) -> Result<usize, Mistake> {
    match action {
        Action::Set { name: text, .. }
        | Action::Push { name: text, .. }
        | Action::Toggle { name: text }
        | Action::Send { text, .. }
        | Action::App { name: text, .. } => take(1 + weight(text), left)?,
        Action::Seq(_) => {}
    }
    match action {
        Action::Set { value, .. } | Action::Push { value, .. } => {
            around(std::iter::once(value), above, left)
        }
        Action::Toggle { .. } => around(std::iter::empty(), above, left),
        Action::Send { data, .. } => around(data.iter(), above, left),
        Action::App { args, .. } => around(args.iter(), above, left),
        Action::Seq(steps) => {
            let mut depth = around(std::iter::empty(), above, left)?;
            for step in steps {
                take(1, left)?;
                depth = depth.max(1 + nest_action(step, above + 1, left)?);
            }
            Ok(depth)
        }
    }
}
