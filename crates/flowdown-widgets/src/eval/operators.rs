//! What `set`, `toggle`, `push`, `send` and `seq` come to (a description of the change, done
//! when the reader presses), and the binary operators: `&&`, `||` and `??` short-circuited, `+`
//! joining texts when either side is one, comparisons of texts by their units.

use std::cmp::Ordering;
use std::sync::Arc;

use super::budget::checked;
use super::{Eval, Frame};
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
            "send" => self.send(args, frame)?,
            _ => self.seq(args, frame)?,
        };
        self.made(Value::Action(Arc::new(action)))
    }

    fn send(&mut self, args: &[Expr], frame: Option<&Frame<'_>>) -> Result<Action, Mistake> {
        let text = match args.first() {
            Some(e) => self.ev(e, frame)?,
            None => Value::Text(String::new()),
        };
        let text = self.text_of(Some(&text))?;
        let data = match args.get(1) {
            Some(e) => Some(self.ev(e, frame)?).filter(|d| matches!(d, Value::Record(_))),
            None => None,
        };
        Ok(Action::Send { text, data })
    }

    fn seq(&mut self, args: &[Expr], frame: Option<&Frame<'_>>) -> Result<Action, Mistake> {
        let mut steps = vec![];
        for arg in args {
            if let Value::Action(step) = self.ev(arg, frame)? {
                steps.push(step.as_ref().clone());
            }
        }
        Ok(Action::Seq(steps))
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
        self.operate(op, &a, &b)
    }

    /// An operator that takes both of its sides.
    fn operate(&mut self, op: Binary, a: &Value, b: &Value) -> Result<Value, Mistake> {
        if op == Binary::Equal {
            return Ok(Value::Bool(equal(a, b)));
        }
        if op == Binary::NotEqual {
            return Ok(Value::Bool(!same(a, b)));
        }
        if op == Binary::Add && (matches!(a, Value::Text(_)) || matches!(b, Value::Text(_))) {
            let joined = format!("{}{}", self.text_of(Some(a))?, self.text_of(Some(b))?);
            return checked(Value::Text(joined));
        }
        let compares = matches!(
            op,
            Binary::Less | Binary::LessEqual | Binary::Greater | Binary::GreaterEqual
        );
        let (x, y, by) = match (a, b) {
            (Value::Text(s), Value::Text(t)) if compares => (0.0, 0.0, Some(order(s, t))),
            _ => {
                let (x, y) = (self.number(a)?, self.number(b)?);
                (x, y, x.partial_cmp(&y))
            }
        };
        Ok(match op {
            Binary::Add => Value::Number(x + y),
            Binary::Subtract => Value::Number(x - y),
            Binary::Multiply => Value::Number(x * y),
            Binary::Divide => Value::Number(x / y),
            Binary::Remainder => Value::Number(x % y),
            Binary::Less => Value::Bool(by.is_some_and(Ordering::is_lt)),
            Binary::LessEqual => Value::Bool(by.is_some_and(Ordering::is_le)),
            Binary::Greater => Value::Bool(by.is_some_and(Ordering::is_gt)),
            Binary::GreaterEqual => Value::Bool(by.is_some_and(Ordering::is_ge)),
            // Compared or short-circuited above.
            Binary::Equal | Binary::NotEqual | Binary::And | Binary::Or | Binary::Nullish => {
                Value::Null
            }
        })
    }
}
