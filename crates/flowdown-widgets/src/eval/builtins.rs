//! The functions a reply may call by name or on `Math` (`range`, `round`, `min`, `sum`,
//! `format`…) and the methods of numbers and texts (a list's: `eval/lists.rs`), each as JavaScript's does it, and
//! each paying fuel for the items and characters it goes through.

use std::sync::Arc;

use super::Eval;
use super::budget::{MAX_ITEMS, checked};
use crate::expr::Mistake;
use crate::number::{count, places, to_fixed};
use crate::show::MAX_TEXT;
use crate::text::{len16, pad_start, slice, split, trim};
use crate::value::Value;

/// `x ** y` as JavaScript computes it, where it differs from IEEE's `pow`.
pub(super) fn power(x: f64, y: f64) -> f64 {
    if y.is_nan() || (x.abs() == 1.0 && y.is_infinite()) {
        return f64::NAN;
    }
    x.powf(y)
}

/// `Math.round(x)`: to the nearest whole number, a half up, the sign of a zero kept.
fn round(x: f64) -> f64 {
    if !x.is_finite() {
        return x;
    }
    let floor = x.floor();
    let r = if x - floor >= 0.5 { floor + 1.0 } else { floor };
    if r == 0.0 && (x < 0.0 || x.is_sign_negative()) {
        -0.0
    } else {
        r
    }
}

/// `Math.min` or `Math.max` of `numbers`: NaN if one is, -0 below 0.
fn extreme(numbers: &[f64], least: bool) -> f64 {
    let mut out = if least {
        f64::INFINITY
    } else {
        f64::NEG_INFINITY
    };
    for &n in numbers {
        if n.is_nan() {
            return f64::NAN;
        }
        let better = if least {
            n < out || (n == 0.0 && out == 0.0 && n.is_sign_negative())
        } else {
            n > out || (n == 0.0 && out == 0.0 && out.is_sign_negative())
        };
        if better {
            out = n;
        }
    }
    out
}

impl Eval<'_> {
    /// The builtin `name` called with `args`; none when there is no builtin of that name.
    pub(super) fn builtin(&mut self, name: &str, args: &[Value]) -> Result<Option<Value>, Mistake> {
        for arg in args {
            if let Value::List(items) = arg {
                self.budget.through(items.iter())?;
            }
        }
        let list = |at: usize| match args.get(at) {
            Some(Value::List(items)) => Some(Arc::clone(items)),
            _ => None,
        };
        let value = match name {
            "range" => return self.range(args).map(Some),
            "String" => return Ok(Some(Value::Text(self.text_of(args.first())?))),
            "format" => {
                let digits = match args.get(1) {
                    None | Some(Value::Null) => 2.0,
                    Some(d) => self.number(d)?,
                };
                let digits = places(digits).ok_or(Mistake)?;
                let text = to_fixed(self.arg(args, 0)?, digits);
                return Ok(Some(Value::Text(text)));
            }
            "round" => {
                let factor = power(10.0, self.arg(args, 1)?);
                round(self.arg(args, 0)? * factor) / factor
            }
            "min" | "max" => {
                let numbers = match list(0) {
                    Some(items) => self.numbers(&items)?,
                    None => self.numbers(args)?,
                };
                extreme(&numbers, name == "min")
            }
            "sum" => match list(0) {
                Some(items) => self.numbers(&items)?.iter().sum(),
                None => self.arg(args, 0)?,
            },
            "avg" => match list(0).filter(|items| !items.is_empty()) {
                Some(items) => self.numbers(&items)?.iter().sum::<f64>() / count(items.len()),
                None => 0.0,
            },
            "abs" => self.arg(args, 0)?.abs(),
            "floor" => self.arg(args, 0)?.floor(),
            "ceil" => self.arg(args, 0)?.ceil(),
            "sqrt" => self.arg(args, 0)?.sqrt(),
            "pow" => power(self.arg(args, 0)?, self.arg(args, 1)?),
            "Number" => self.arg(args, 0)?,
            _ => return Ok(None),
        };
        Ok(Some(Value::Number(value)))
    }

    /// The argument at `at` as a number, 0 when it is not given.
    fn arg(&mut self, args: &[Value], at: usize) -> Result<f64, Mistake> {
        args.get(at).map_or(Ok(0.0), |v| self.number(v))
    }

    fn numbers(&mut self, values: &[Value]) -> Result<Vec<f64>, Mistake> {
        values.iter().map(|v| self.number(v)).collect()
    }

    /// What `slice(start, end)` was given.
    pub(super) fn span(&mut self, args: &[Value]) -> Result<(f64, Option<f64>), Mistake> {
        let end = args.get(1).map(|v| self.number(v)).transpose()?;
        Ok((self.arg(args, 0)?, end))
    }

    fn range(&mut self, args: &[Value]) -> Result<Value, Mistake> {
        let (from, to, step) = match args {
            [_, _, step, ..] => (self.arg(args, 0)?, self.arg(args, 1)?, self.number(step)?),
            [_, _] => (self.arg(args, 0)?, self.arg(args, 1)?, 1.0),
            _ => (0.0, self.arg(args, 0)?, 1.0),
        };
        if step <= 0.0 || (to - from) / step > count(MAX_ITEMS) {
            return Err(Mistake);
        }
        self.spend((to - from) / step)?;
        let mut out = vec![];
        let mut x = from;
        while x < to {
            // A step too small for a number this large leaves it where it was, without end.
            if x + step == x {
                return Err(Mistake);
            }
            out.push(Value::Number(x));
            x += step;
        }
        checked(Value::list(out))
    }

    /// `target.name(args)`.
    pub(super) fn method(
        &mut self,
        target: &Value,
        name: &str,
        args: &[Value],
    ) -> Result<Value, Mistake> {
        match target {
            Value::Number(n) => match name {
                "toFixed" => {
                    let d = self.arg(args, 0)?;
                    let d = if d.is_nan() { 0.0 } else { d.clamp(0.0, 20.0) };
                    Ok(Value::Text(to_fixed(*n, places(d).unwrap_or(0))))
                }
                "toString" => Ok(Value::Text(self.text_of(Some(target))?)),
                _ => Err(Mistake),
            },
            Value::Text(s) => {
                self.spend(count(len16(s) >> 6))?;
                self.text_method(s, name, args)
            }
            Value::List(items) => {
                self.budget.through(items.iter())?;
                self.list_method(items, name, args)
            }
            Value::Null
            | Value::Bool(_)
            | Value::Record(_)
            | Value::Function(_)
            | Value::Action(_) => Err(Mistake),
        }
    }

    /// An argument as text, `null` and a missing one as `or`.
    fn arg_text(&mut self, args: &[Value], at: usize, or: &str) -> Result<String, Mistake> {
        match args.get(at) {
            None | Some(Value::Null) => Ok(or.to_owned()),
            Some(v) => self.text_of(Some(v)),
        }
    }

    fn text_method(&mut self, s: &str, name: &str, args: &[Value]) -> Result<Value, Mistake> {
        let bool = |b: bool| Ok(Value::Bool(b));
        match name {
            "includes" => bool(s.contains(self.arg_text(args, 0, "")?.as_str())),
            "startsWith" => bool(s.starts_with(self.arg_text(args, 0, "")?.as_str())),
            "endsWith" => bool(s.ends_with(self.arg_text(args, 0, "")?.as_str())),
            "slice" => {
                let (start, end) = self.span(args)?;
                Ok(Value::Text(slice(s, start, end)))
            }
            "split" => {
                let by = self.arg_text(args, 0, "")?;
                checked(Value::list(
                    split(s, &by).into_iter().map(Value::Text).collect(),
                ))
            }
            "toUpperCase" => Ok(Value::Text(s.to_uppercase())),
            "toLowerCase" => Ok(Value::Text(s.to_lowercase())),
            "trim" => Ok(Value::Text(trim(s).to_owned())),
            "replace" => {
                let by = self.arg_text(args, 0, "")?;
                let with = self.arg_text(args, 1, "")?;
                let parts: Vec<Value> = split(s, &by).into_iter().map(Value::Text).collect();
                self.join(&parts, &with)
            }
            "padStart" => {
                let width = self.arg(args, 0)?;
                if width > count(MAX_TEXT) {
                    return Err(Mistake);
                }
                let fill = self.arg_text(args, 1, " ")?;
                let width = crate::number::index(if width.is_nan() {
                    0.0
                } else {
                    width.trunc().max(0.0)
                });
                Ok(Value::Text(pad_start(s, width.unwrap_or(0), &fill)))
            }
            _ => Err(Mistake),
        }
    }

    /// `items` as texts joined by `by`, failing once the text passes the limit.
    pub(super) fn join(&mut self, items: &[Value], by: &str) -> Result<Value, Mistake> {
        let mut out = String::new();
        let mut length = 0;
        for (at, item) in items.iter().enumerate() {
            if at > 0 {
                out.push_str(by);
                length += len16(by);
            }
            let text = self.text_of(Some(item))?;
            length += len16(&text);
            out.push_str(&text);
            if length > MAX_TEXT {
                return Err(Mistake);
            }
        }
        Ok(Value::Text(out))
    }
}
