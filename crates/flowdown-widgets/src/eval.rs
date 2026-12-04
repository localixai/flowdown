//! Evaluates an expression tree against the names a reply knows. Every step costs fuel and the
//! fuel is bounded, so no expression a model writes can hang the program that draws it; a
//! function cannot reach itself, so nothing recurses. Time and randomness are not here.
//!
//! An action (`set`, `toggle`, `push`, `seq`, `send`, `app.…`) evaluates to a description of the
//! change, not the change: the runtime applies it when the reader presses (`runtime.rs`). The
//! builtins (`range`, `round`, `Math.…`) and the methods of numbers, texts and lists are in
//! `eval/builtins.rs`.

mod builtins;
mod operators;

use std::sync::Arc;

use crate::expr::{Entry, Expr, Item, Lit, Mistake, Part, Unary};
use crate::number::count;
use crate::show::{MAX_TEXT, written};
use crate::text::{len16, unit_at};
use crate::value::{Action, Function, Record, Value};

/// The fuel one evaluation has: a step of the tree, an item, or 64 characters a builtin goes through.
const FUEL: f64 = 200_000.0;
/// The most items a list an expression makes may hold.
pub(crate) const MAX_ITEMS: usize = 10_000;

/// What a name means at the top of an evaluation: a reply's values, its `<let>`s.
pub(crate) trait Names {
    /// The value of `name`; `busy` are the `<let>`s being computed, which have none yet.
    fn name(&self, name: &str, busy: Option<&Busy<'_>>) -> Option<Value>;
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

/// `expr`'s value, the names it reads given by `names`.
pub(crate) fn evaluate(
    expr: &Expr,
    names: &dyn Names,
    busy: Option<&Busy<'_>>,
) -> Result<Value, Mistake> {
    let mut eval = Eval {
        fuel: FUEL,
        names,
        busy,
    };
    eval.ev(expr, None)
}

pub(crate) struct Eval<'n> {
    fuel: f64,
    names: &'n dyn Names,
    busy: Option<&'n Busy<'n>>,
}

impl Eval<'_> {
    /// `steps` of work spent; a mistake once the fuel is gone.
    pub(crate) fn spend(&mut self, steps: f64) -> Result<(), Mistake> {
        if steps > 0.0 {
            self.fuel -= steps;
        }
        if self.fuel < 0.0 {
            Err(Mistake)
        } else {
            Ok(())
        }
    }

    /// `value` as text inside an expression, which may not pass the limit.
    pub(crate) fn text_of(&mut self, value: Option<&Value>) -> Result<String, Mistake> {
        let (text, whole) = value.map_or_else(|| (String::new(), true), |v| written(v, MAX_TEXT));
        if !whole {
            return Err(Mistake);
        }
        self.spend(count(len16(&text) >> 6))?;
        Ok(text)
    }

    fn lookup(&self, name: &str, frame: Option<&Frame<'_>>) -> Option<Value> {
        let mut at = frame;
        while let Some(f) = at {
            if let Some((_, v)) = f.names.iter().find(|(n, _)| n == name) {
                return Some(v.clone());
            }
            at = f.up;
        }
        self.names.name(name, self.busy)
    }

    /// `f` called with `args`: its parameters over the names it was written among.
    pub(crate) fn call(&mut self, f: &Value, args: &[Value]) -> Result<Value, Mistake> {
        let Value::Function(f) = f else {
            return Err(Mistake);
        };
        let own: Vec<(String, Value)> = f
            .params
            .iter()
            .enumerate()
            .map(|(i, p)| (p.clone(), args.get(i).cloned().unwrap_or(Value::Null)))
            .collect();
        let captured = Frame {
            names: &f.captured,
            up: None,
        };
        let frame = Frame {
            names: &own,
            up: Some(&captured),
        };
        let body = Arc::clone(&f.body);
        self.ev(&body, Some(&frame))
    }

    fn ev(&mut self, e: &Expr, frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        self.spend(1.0)?;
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
            Expr::Tpl(parts) => {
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
            Expr::Un(op, a) => {
                let a = self.ev(a, frame)?;
                Ok(match op {
                    Unary::Not => Value::Bool(!a.truthy()),
                    Unary::Minus => Value::Number(-a.number()),
                    Unary::Plus => Value::Number(a.number()),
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
            Expr::Fn(params, body) => Ok(Value::Function(Arc::new(Function {
                params: params.as_ref().clone(),
                body: Arc::clone(body),
                captured: flattened(frame),
            }))),
            Expr::Get(obj, key) => self.get(obj, key, frame),
            Expr::Call(f, args) => self.call_expr(f, args, frame),
            Expr::Bin(op, a, b) => self.binary(*op, a, b, frame),
        }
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
                    self.spend(count(v.len()))?;
                    out.extend(v.iter().cloned());
                }
            }
        }
        checked(Value::list(out))
    }

    fn record(&mut self, entries: &[Entry], frame: Option<&Frame<'_>>) -> Result<Value, Mistake> {
        let mut out = Record::default();
        for entry in entries {
            match entry {
                Entry::Pair(key, e) => {
                    let v = self.ev(e, frame)?;
                    out.set(key, v);
                }
                Entry::Spread(e) => {
                    let Value::Record(r) = self.ev(e, frame)? else {
                        return Err(Mistake);
                    };
                    self.spend(count(r.len()))?;
                    for (key, v) in r.iter() {
                        out.set(key, v.clone());
                    }
                }
            }
        }
        Ok(Value::Record(Arc::new(out)))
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
                | Value::Action(_) => crate::number::index(key.number())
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
                | Value::Action(_) => crate::number::index(key.number())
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

    fn call_expr(
        &mut self,
        f: &Expr,
        args: &[Expr],
        frame: Option<&Frame<'_>>,
    ) -> Result<Value, Mistake> {
        if let Expr::Id(name) = f {
            let action = matches!(name.as_str(), "set" | "toggle" | "push" | "seq" | "send");
            if action && self.lookup(name, frame).is_none() {
                return self.action(name, args, frame);
            }
        }
        let mut values = Vec::with_capacity(args.len());
        for arg in args {
            values.push(self.ev(arg, frame)?);
        }
        match f {
            Expr::Get(obj, key) if matches!(obj.as_ref(), Expr::Id(n) if n == "Math") => {
                let name = self.ev(key, frame)?;
                let name = self.text_of(Some(&name))?;
                self.builtin(&name, &values)?.ok_or(Mistake)
            }
            Expr::Get(obj, key) if matches!(obj.as_ref(), Expr::Id(n) if n == "app") => {
                let name = self.ev(key, frame)?;
                let name = self.text_of(Some(&name))?;
                Ok(Value::Action(Arc::new(Action::App { name, args: values })))
            }
            Expr::Get(obj, key) => {
                let target = self.ev(obj, frame)?;
                let name = self.ev(key, frame)?;
                let name = self.text_of(Some(&name))?;
                self.method(&target, &name, &values)
            }
            Expr::Id(name) => match self.lookup(name, frame) {
                Some(own) => self.call(&own, &values),
                None => self.builtin(name, &values)?.ok_or(Mistake),
            },
            Expr::Lit(_)
            | Expr::List(_)
            | Expr::Rec(_)
            | Expr::Tpl(_)
            | Expr::Un(..)
            | Expr::Bin(..)
            | Expr::Cond(..)
            | Expr::Call(..)
            | Expr::Fn(..) => Err(Mistake),
        }
    }
}

/// The names of `frame` and those around it, innermost first: what a function written there sees.
fn flattened(frame: Option<&Frame<'_>>) -> Vec<(String, Value)> {
    let mut out = vec![];
    let mut at = frame;
    while let Some(f) = at {
        out.extend(f.names.iter().cloned());
        at = f.up;
    }
    out
}

/// `value`, when it holds no text and no list past the limits.
pub(crate) fn checked(value: Value) -> Result<Value, Mistake> {
    let over = match &value {
        Value::Text(t) => t.len() > MAX_TEXT && len16(t) > MAX_TEXT,
        Value::List(items) => items.len() > MAX_ITEMS,
        Value::Null | Value::Bool(_) | Value::Number(_) => false,
        Value::Record(_) | Value::Function(_) | Value::Action(_) => false,
    };
    if over { Err(Mistake) } else { Ok(value) }
}

#[cfg(test)]
#[path = "eval_tests.rs"]
mod tests;
