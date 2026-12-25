//! Calls: a function the reply wrote, made with the names it was written among and called over
//! them; a builtin, a method, an action of the reply's or of the host's (`app.copy(text)`).

use std::sync::Arc;

use super::budget::deepest;
use super::{Eval, Frame};
use crate::expr::{Expr, Mistake};
use crate::number::count;
use crate::value::{Action, Function, Value};

impl Eval<'_> {
    pub(super) fn function(
        &mut self,
        params: &Arc<Vec<String>>,
        body: &Arc<Expr>,
        frame: Option<&Frame<'_>>,
    ) -> Result<Value, Mistake> {
        let captured = flattened(frame);
        self.budget.through(captured.iter().map(|(_, v)| v))?;
        let depth = 1 + deepest(captured.iter().map(|(_, v)| v), self.budget)?;
        Ok(Value::Function(Arc::new(Function {
            params: Arc::clone(params),
            body: Arc::clone(body),
            captured,
            depth,
        })))
    }

    /// `f` called with `args`: its parameters over the names it was written among.
    pub(super) fn call(&mut self, f: &Value, args: &[Value]) -> Result<Value, Mistake> {
        let Value::Function(f) = f else {
            return Err(Mistake);
        };
        self.spend(count(f.params.len()))?;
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

    pub(super) fn call_expr(
        &mut self,
        f: &Expr,
        args: &[Expr],
        frame: Option<&Frame<'_>>,
    ) -> Result<Value, Mistake> {
        if let Expr::Id(name) = f {
            let action = matches!(name.as_str(), "set" | "toggle" | "push" | "seq" | "send");
            if action && self.lookup(name, frame).is_none() {
                // What it is given is a step inside the action, as well as inside the call.
                self.budget.enter()?;
                let action = self.action(name, args, frame);
                self.budget.leave();
                return action;
            }
        }
        let values = self.arguments(args, frame)?;
        match f {
            Expr::Get(obj, key) => self.call_member(obj, key, &values, frame),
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

    fn arguments(
        &mut self,
        args: &[Expr],
        frame: Option<&Frame<'_>>,
    ) -> Result<Vec<Value>, Mistake> {
        // A loop, not an iterator's adapters: they are frames of the stack a recursion passes through.
        let mut values = Vec::with_capacity(args.len());
        for arg in args {
            values.push(self.ev(arg, frame)?);
        }
        Ok(values)
    }

    /// `Math.name(args)`, `app.name(args)` or a method of a value.
    fn call_member(
        &mut self,
        obj: &Expr,
        key: &Expr,
        args: &[Value],
        frame: Option<&Frame<'_>>,
    ) -> Result<Value, Mistake> {
        let host = match obj {
            Expr::Id(name) => Some(name.as_str()).filter(|n| matches!(*n, "Math" | "app")),
            Expr::Lit(_)
            | Expr::List(_)
            | Expr::Rec(_)
            | Expr::Tpl(_)
            | Expr::Un(..)
            | Expr::Bin(..)
            | Expr::Cond(..)
            | Expr::Get(..)
            | Expr::Call(..)
            | Expr::Fn(..) => None,
        };
        let target = match host {
            Some(_) => Value::Null,
            None => self.ev(obj, frame)?,
        };
        let name = self.ev(key, frame)?;
        let name = self.text_of(Some(&name))?;
        match host {
            None => self.method(&target, &name, args),
            Some("app") => {
                let args = args.to_vec();
                self.made(Value::Action(Arc::new(Action::App { name, args })))
            }
            Some(_) => self.builtin(&name, args)?.ok_or(Mistake),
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
