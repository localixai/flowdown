//! The methods of lists, each as JavaScript's does it. Those that call a function the reply wrote
//! are functions of their own: a reply may call itself through them, and each costs stack.

use super::Eval;
use crate::expr::Mistake;
use crate::number::count;
use crate::value::{Value, same};

impl Eval<'_> {
    pub(super) fn list_method(
        &mut self,
        items: &[Value],
        name: &str,
        args: &[Value],
    ) -> Result<Value, Mistake> {
        match name {
            "map" | "filter" | "find" | "some" | "every" | "reduce" => {
                // What the function does is a step inside the method, as well as inside the call.
                self.budget.enter()?;
                let value = match name {
                    "map" => self.map(items, first(args)),
                    "reduce" => self.reduce(items, first(args), args.get(1)),
                    _ => self.sift(items, name, first(args)),
                };
                self.budget.leave();
                value
            }
            _ => self.plain_method(items, name, args),
        }
    }

    fn map(&mut self, items: &[Value], f: &Value) -> Result<Value, Mistake> {
        let mut out = Vec::with_capacity(items.len());
        for (i, x) in items.iter().enumerate() {
            out.push(self.call(f, &[x.clone(), at(i)])?);
        }
        self.made(Value::list(out))
    }

    fn sift(&mut self, items: &[Value], name: &str, f: &Value) -> Result<Value, Mistake> {
        let mut kept = vec![];
        for (i, x) in items.iter().enumerate() {
            let yes = self.call(f, &[x.clone(), at(i)])?.truthy();
            match (name, yes) {
                ("find", true) => return Ok(x.clone()),
                ("some", true) => return Ok(Value::Bool(true)),
                ("every", false) => return Ok(Value::Bool(false)),
                ("filter", true) => kept.push(x.clone()),
                _ => {}
            }
        }
        Ok(match name {
            "find" => Value::Null,
            "some" => Value::Bool(false),
            "every" => Value::Bool(true),
            _ => Value::list(kept),
        })
    }

    fn reduce(
        &mut self,
        items: &[Value],
        f: &Value,
        start: Option<&Value>,
    ) -> Result<Value, Mistake> {
        let mut acc = start.cloned().unwrap_or(Value::Null);
        for (i, x) in items.iter().enumerate() {
            acc = self.call(f, &[acc, x.clone(), at(i)])?;
        }
        Ok(acc)
    }

    /// The methods that call nothing.
    fn plain_method(
        &mut self,
        items: &[Value],
        name: &str,
        args: &[Value],
    ) -> Result<Value, Mistake> {
        match name {
            "includes" => Ok(Value::Bool(items.iter().any(|x| same(x, first(args))))),
            "indexOf" => Ok(Value::Number(
                (items.iter().position(|x| same(x, first(args)))).map_or(-1.0, count),
            )),
            "slice" => {
                let (start, end) = self.span(args)?;
                let (from, to) = crate::text::bounds(items.len(), start, end);
                Ok(Value::list(items.get(from..to).unwrap_or(&[]).to_vec()))
            }
            "join" => match args.first() {
                None => self.join(items, ","),
                Some(by) => {
                    let by = self.text_of(Some(by))?;
                    self.join(items, &by)
                }
            },
            "concat" => {
                let mut out = items.to_vec();
                for arg in args {
                    match arg {
                        Value::List(more) => out.extend(more.iter().cloned()),
                        other @ (Value::Null
                        | Value::Bool(_)
                        | Value::Number(_)
                        | Value::Text(_)
                        | Value::Record(_)
                        | Value::Function(_)
                        | Value::Action(_)) => out.push(other.clone()),
                    }
                }
                self.made(Value::list(out))
            }
            "reverse" => Ok(Value::list(items.iter().rev().cloned().collect())),
            _ => Err(Mistake),
        }
    }
}

/// The argument a method takes first; `null` when none is given.
fn first(args: &[Value]) -> &Value {
    args.first().unwrap_or(&Value::Null)
}

/// An item's place, as the function a method calls is told it.
fn at(i: usize) -> Value {
    Value::Number(count(i))
}
