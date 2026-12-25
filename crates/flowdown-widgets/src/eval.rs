//! Evaluates an expression tree against the names a reply knows. Every step costs fuel, and the
//! steps inside one another are counted: one budget (`eval/budget.rs`) for an expression and all it
//! reaches, its `<let>`s and the functions it calls, itself among them. So no expression a model
//! writes can hang the program that draws it or run out of its stack. Time and randomness are
//! not here.
//!
//! An action (`set`, `toggle`, `push`, `seq`, `send`, `app.…`) evaluates to a description of the
//! change, not the change: the runtime applies it when the reader presses (`runtime.rs`). The
//! builtins (`range`, `round`, `Math.…`) and the methods of numbers, texts and lists are in
//! `eval/builtins.rs`.

mod budget;
mod builtins;
mod calls;
mod lists;
mod operators;

use std::sync::Arc;

pub(crate) use budget::{Budget, Spent, fits};
use budget::{checked, deepest, weight};

use crate::expr::{Entry, Expr, Item, Lit, Mistake, Part, Unary};
use crate::number::count;
use crate::show::{MAX_TEXT, written};
use crate::text::{len16, unit_at};
use crate::value::{Record, Value};

/// What a name means at the top of an evaluation: a reply's values, its `<let>`s.
pub(crate) trait Names {
    /// The value of `name`, computed on `budget`; `busy` are the `<let>`s being computed, which
    /// have none yet.
    fn name(&self, name: &str, busy: Option<&Busy<'_>>, budget: &mut Budget) -> Option<Value>;
}

/// The `<let>`s being computed, innermost first: a `<let>` that reaches itself has no value.
pub(crate) struct Busy<'a> {
    pub(crate) name: &'a str,
    pub(crate) up: Option<&'a Busy<'a>>,
}

impl Busy<'_> {
    pub(crate) fn has(&self, name: &str) -> bool {
        self.name == name || self.up.is_some_and(|up| up.has(name))
    }
}

/// The names a function's parameters give, over the names around it.
struct Frame<'a> {
    names: &'a [(String, Value)],
    up: Option<&'a Frame<'a>>,
}

/// `expr`'s value, the names it reads given by `names`, on what is left of `budget`.
pub(crate) fn evaluate(
    expr: &Expr,
    names: &dyn Names,
    busy: Option<&Busy<'_>>,
    budget: &mut Budget,
) -> Result<Value, Mistake> {
    let mut eval = Eval {
        budget,
        names,
        busy,
    };
    eval.ev(expr, None)
}

pub(crate) struct Eval<'n> {
    budget: &'n mut Budget,
    names: &'n dyn Names,
    busy: Option<&'n Busy<'n>>,
}

impl Eval<'_> {
    /// `steps` of work spent; a mistake once the fuel is gone.
    pub(crate) fn spend(&mut self, steps: f64) -> Result<(), Mistake> {
        self.budget.spend(steps)
    }

    /// `value`, a list, a record or an action just made: a mistake when it holds too much or
    /// nests too deep, what it holds paid for.
    pub(crate) fn made(&mut self, value: Value) -> Result<Value, Mistake> {
        let value = checked(value)?;
        deepest([&value], self.budget)?;
        Ok(value)
    }

    /// `value` as a number, a text paid for by its length.
    pub(crate) fn number(&mut self, value: &Value) -> Result<f64, Mistake> {
        self.budget.read(value.sole())?;
        Ok(value.number())
    }

    /// `value` as text inside an expression, which may not pass the limit.
    pub(crate) fn text_of(&mut self, value: Option<&Value>) -> Result<String, Mistake> {
        let (text, whole, seen) =
            value.map_or_else(|| (String::new(), true, 1), |v| written(v, MAX_TEXT));
        if !whole {
            return Err(Mistake);
        }
        self.spend(count((len16(&text) + seen) >> 6))?;
        Ok(text)
    }

    fn lookup(&mut self, name: &str, frame: Option<&Frame<'_>>) -> Option<Value> {
        let mut at = frame;
        while let Some(f) = at {
            if let Some((_, v)) = f.names.iter().find(|(n, _)| n == name) {
                return Some(v.clone());
            }
            at = f.up;
        }
        self.names.name(name, self.busy, self.budget)
    }

    /// `e`'s value, one step inside the one that asks for it.
    fn ev(&mut self, e: &Expr, frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        self.spend(1.0)?;
        self.budget.enter()?;
        let value = self.step(e, frame);
        self.budget.leave();
        let value = value?;
        self.budget.read(&value)?;
        Ok(value)
    }

    /// What a step does. The frames of this and of what it calls are what a reply's recursion costs
    /// the stack: an arm that needs room of its own is a function.
    fn step(&mut self, e: &Expr, frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        match e {
            Expr::Lit(lit) => Ok(match lit {
                Lit::Null => Value::Null,
                Lit::Bool(b) => Value::Bool(*b),
                Lit::Number(n) => Value::Number(*n),
                Lit::Text(t) => Value::Text(t.clone()),
            }),
            Expr::Id(name) => match self.lookup(name, frame) {
                Some(v) => Ok(v),
                None if name == "Math" => Ok(Value::Null),
                None => Err(Mistake),
            },
            Expr::List(items) => self.list(items, frame),
            Expr::Rec(entries) => self.record(entries, frame),
            Expr::Tpl(parts) => self.template(parts, frame),
            Expr::Un(op, a) => {
                let a = self.ev(a, frame)?;
                Ok(match op {
                    Unary::Not => Value::Bool(!a.truthy()),
                    Unary::Minus => Value::Number(-self.number(&a)?),
                    Unary::Plus => Value::Number(self.number(&a)?),
                })
            }
            Expr::Cond(test, yes, no) => {
                let pick = if self.ev(test, frame)?.truthy() {
                    yes
                } else {
                    no
                };
                self.ev(pick, frame)
            }
            Expr::Fn(params, body) => self.function(params, body, frame),
            Expr::Get(obj, key) => self.get(obj, key, frame),
            Expr::Call(f, args) => self.call_expr(f, args, frame),
            Expr::Bin(op, a, b) => self.binary(*op, a, b, frame),
        }
    }

    fn template(&mut self, parts: &[Part], frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        let mut out = String::new();
        for part in parts {
            match part {
                Part::Text(t) => out.push_str(t),
                Part::Expr(e) => {
                    let v = self.ev(e, frame)?;
                    out.push_str(&self.text_of(Some(&v))?);
                }
            }
        }
        checked(Value::Text(out))
    }

    fn list(&mut self, items: &[Item], frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        let mut out = vec![];
        for item in items {
            match item {
                Item::One(e) => out.push(self.ev(e, frame)?),
                Item::Spread(e) => {
                    let Value::List(v) = self.ev(e, frame)? else {
                        return Err(Mistake);
                    };
                    self.budget.through(v.iter())?;
                    out.extend(v.iter().cloned());
                }
            }
        }
        self.made(Value::list(out))
    }

    fn record(&mut self, entries: &[Entry], frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        let mut out = Record::default();
        for entry in entries {
            match entry {
                Entry::Pair(key, e) => {
                    self.spend(count(weight(key)))?;
                    let v = self.ev(e, frame)?;
                    out.set(key, v);
                }
                Entry::Spread(e) => {
                    let Value::Record(r) = self.ev(e, frame)? else {
                        return Err(Mistake);
                    };
                    self.budget.through(r.iter().map(|(_, v)| v))?;
                    self.spend(count(r.iter().map(|(key, _)| weight(key)).sum()))?;
                    for (key, v) in r.iter() {
                        out.set(key, v.clone());
                    }
                }
            }
        }
        self.made(Value::Record(Arc::new(out)))
    }

    fn get(&mut self, obj: &Expr, key: &Expr, frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        let value = self.ev(obj, frame)?;
        let key = self.ev(key, frame)?;
        Ok(match &value {
            Value::List(items) => match &key {
                Value::Text(k) if k == "length" => Value::Number(count(items.len())),
                Value::Null
                | Value::Bool(_)
                | Value::Number(_)
                | Value::Text(_)
                | Value::List(_)
                | Value::Record(_)
                | Value::Function(_)
                | Value::Action(_) => crate::number::index(self.number(&key)?)
                    .and_then(|at| items.get(at).cloned())
                    .unwrap_or(Value::Null),
            },
            Value::Text(text) => match &key {
                Value::Text(k) if k == "length" => Value::Number(count(len16(text))),
                Value::Null
                | Value::Bool(_)
                | Value::Number(_)
                | Value::Text(_)
                | Value::List(_)
                | Value::Record(_)
                | Value::Function(_)
                | Value::Action(_) => crate::number::index(self.number(&key)?)
                    .and_then(|at| unit_at(text, at))
                    .map_or(Value::Null, Value::Text),
            },
            Value::Record(record) => {
                let name = self.text_of(Some(&key))?;
                record.get(&name).cloned().unwrap_or(Value::Null)
            }
            Value::Null
            | Value::Bool(_)
            | Value::Number(_)
            | Value::Function(_)
            | Value::Action(_) => Value::Null,
        })
    }
}

#[cfg(test)]
#[path = "eval_tests.rs"]
mod tests;
