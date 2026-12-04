//! What `set`, `toggle`, `push`, `send` and `seq` come to (a description of the change, done
//! when the reader presses), and the binary operators: `&&`, `||` and `??` short-circuited, `+`
//! joining texts when either side is one, comparisons of texts by their units.

use std::sync::Arc;

use super::{Eval, Frame, checked};
use crate::expr::{Binary, Expr, Lit, Mistake};
use crate::text::order;
use crate::value::{Action, Value, equal, same};

impl Eval<'_> {
    pub(super) fn action(
        &mut self,
        name: &str,
        args: &[Expr],
        frame: Option<&Frame<'_>>,
    ) -> Result<Value, Mistake> {
        let named = |e: Option<&Expr>| match e {
            Some(Expr::Id(n) | Expr::Lit(Lit::Text(n))) => Ok(n.clone()),
            _ => Err(Mistake),
        };
        let action = match name {
            "set" | "push" => {
                let target = named(args.first())?;
                let value = match args.get(1) {
                    Some(e) => self.ev(e, frame)?,
                    None => Value::Null,
                };
                if name == "set" {
                    Action::Set {
                        name: target,
                        value,
                    }
                } else {
                    Action::Push {
                        name: target,
                        value,
                    }
                }
            }
            "toggle" => Action::Toggle {
                name: named(args.first())?,
            },
            "send" => {
                let text = match args.first() {
                    Some(e) => self.ev(e, frame)?,
                    None => Value::Text(String::new()),
                };
                let text = self.text_of(Some(&text))?;
                let data = match args.get(1) {
                    Some(e) => Some(self.ev(e, frame)?).filter(|d| matches!(d, Value::Record(_))),
                    None => None,
                };
                Action::Send { text, data }
            }
            _ => {
                let mut steps = vec![];
                for arg in args {
                    if let Value::Action(step) = self.ev(arg, frame)? {
                        steps.push(step.as_ref().clone());
                    }
                }
                Action::Seq(steps)
            }
        };
        Ok(Value::Action(Arc::new(action)))
    }

    pub(super) fn binary(
        &mut self,
        op: Binary,
        a: &Expr,
        b: &Expr,
        frame: Option<&Frame<'_>>,
    ) -> Result<Value, Mistake> {
        match op {
            Binary::And => {
                let a = self.ev(a, frame)?;
                return if a.truthy() { self.ev(b, frame) } else { Ok(a) };
            }
            Binary::Or => {
                let a = self.ev(a, frame)?;
                return if a.truthy() { Ok(a) } else { self.ev(b, frame) };
            }
            Binary::Nullish => {
                let a = self.ev(a, frame)?;
                return if matches!(a, Value::Null) {
                    self.ev(b, frame)
                } else {
                    Ok(a)
                };
            }
            Binary::Equal
            | Binary::NotEqual
            | Binary::Less
            | Binary::LessEqual
            | Binary::Greater
            | Binary::GreaterEqual
            | Binary::Add
            | Binary::Subtract
            | Binary::Multiply
            | Binary::Divide
            | Binary::Remainder => {}
        }
        let a = self.ev(a, frame)?;
        let b = self.ev(b, frame)?;
        let compare = |want: fn(std::cmp::Ordering) -> bool, a: &Value, b: &Value| match (a, b) {
            (Value::Text(x), Value::Text(y)) => want(order(x, y)),
            _ => a.number().partial_cmp(&b.number()).is_some_and(want),
        };
        Ok(match op {
            Binary::Add if matches!(a, Value::Text(_)) || matches!(b, Value::Text(_)) => {
                let joined = format!("{}{}", self.text_of(Some(&a))?, self.text_of(Some(&b))?);
                return checked(Value::Text(joined));
            }
            Binary::Add => Value::Number(a.number() + b.number()),
            Binary::Subtract => Value::Number(a.number() - b.number()),
            Binary::Multiply => Value::Number(a.number() * b.number()),
            Binary::Divide => Value::Number(a.number() / b.number()),
            Binary::Remainder => Value::Number(a.number() % b.number()),
            Binary::Equal => Value::Bool(equal(&a, &b)),
            Binary::NotEqual => Value::Bool(!same(&a, &b)),
            Binary::Less => Value::Bool(compare(std::cmp::Ordering::is_lt, &a, &b)),
            Binary::LessEqual => Value::Bool(compare(std::cmp::Ordering::is_le, &a, &b)),
            Binary::Greater => Value::Bool(compare(std::cmp::Ordering::is_gt, &a, &b)),
            Binary::GreaterEqual => Value::Bool(compare(std::cmp::Ordering::is_ge, &a, &b)),
            // Short-circuited above.
            Binary::And | Binary::Or | Binary::Nullish => Value::Null,
        })
    }
}
