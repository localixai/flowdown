//! The functions a reply may call by name or on `Math` (`range`, `round`, `min`, `sum`,
//! `format`…) and the methods of numbers, texts and lists, each as JavaScript's does it, and
//! each paying fuel for the items and characters it goes through.

use std::sync::Arc;

use super::{Eval, MAX_ITEMS, checked};
use crate::expr::Mistake;
use crate::number::{count, places, to_fixed};
use crate::show::MAX_TEXT;
use crate::text::{len16, pad_start, slice, split, trim};
use crate::value::{Value, same};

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
                self.spend(count(items.len()))?;
            }
        }
        let num = |at: usize| args.get(at).map_or(0.0, Value::number);
        let list = |at: usize| match args.get(at) {
            Some(Value::List(items)) => Some(Arc::clone(items)),
            _ => None,
        };
        let number = |n: f64| Ok(Some(Value::Number(n)));
        match name {
            "range" => self.range(args).map(Some),
            "round" => {
                let factor = power(10.0, args.get(1).map_or(0.0, Value::number));
                number(round(num(0) * factor) / factor)
            }
            "min" | "max" => {
                let numbers: Vec<f64> = match list(0) {
                    Some(items) => items.iter().map(Value::number).collect(),
                    None => args.iter().map(Value::number).collect(),
                };
                number(extreme(&numbers, name == "min"))
            }
            "sum" => number(
                list(0).map_or_else(|| num(0), |items| items.iter().map(Value::number).sum()),
            ),
            "avg" => number(
                list(0)
                    .filter(|items| !items.is_empty())
                    .map_or(0.0, |items| {
                        items.iter().map(Value::number).sum::<f64>() / count(items.len())
                    }),
            ),
            "abs" => number(num(0).abs()),
            "floor" => number(num(0).floor()),
            "ceil" => number(num(0).ceil()),
            "sqrt" => number(num(0).sqrt()),
            "pow" => number(power(num(0), num(1))),
            "String" => Ok(Some(Value::Text(self.text_of(args.first())?))),
            "Number" => number(num(0)),
            "format" => {
                let digits = match args.get(1) {
                    None | Some(Value::Null) => 2.0,
                    Some(d) => d.number(),
                };
                Ok(Some(Value::Text(to_fixed(
                    num(0),
                    places(digits).ok_or(Mistake)?,
                ))))
            }
            _ => Ok(None),
        }
    }

    fn range(&mut self, args: &[Value]) -> Result<Value, Mistake> {
        let num = |at: usize| args.get(at).map_or(0.0, Value::number);
        let (from, to, step) = match args.get(1) {
            None => (0.0, num(0), 1.0),
            Some(_) => (num(0), num(1), args.get(2).map_or(1.0, Value::number)),
        };
        if step <= 0.0 || (to - from) / step > count(MAX_ITEMS) {
            return Err(Mistake);
        }
        let steps = (to - from) / step;
        self.spend(if steps.is_nan() { 0.0 } else { steps.max(0.0) })?;
        let mut out = vec![];
        let mut x = from;
        while x < to && out.len() <= MAX_ITEMS {
            out.push(Value::Number(x));
            x += step;
        }
        Ok(Value::list(out))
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
                    let d = args.first().map_or(0.0, Value::number);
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
                self.spend(count(items.len()))?;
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
        let start = || args.first().map_or(0.0, Value::number);
        match name {
            "includes" => bool(s.contains(self.arg_text(args, 0, "")?.as_str())),
            "startsWith" => bool(s.starts_with(self.arg_text(args, 0, "")?.as_str())),
            "endsWith" => bool(s.ends_with(self.arg_text(args, 0, "")?.as_str())),
            "slice" => Ok(Value::Text(slice(
                s,
                start(),
                args.get(1).map(Value::number),
            ))),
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
                let width = start();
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
    fn join(&mut self, items: &[Value], by: &str) -> Result<Value, Mistake> {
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

    fn list_method(
        &mut self,
        items: &[Value],
        name: &str,
        args: &[Value],
    ) -> Result<Value, Mistake> {
        let f = args.first().cloned().unwrap_or(Value::Null);
        let at = |i: usize| Value::Number(count(i));
        match name {
            "map" => {
                let mut out = Vec::with_capacity(items.len());
                for (i, x) in items.iter().enumerate() {
                    out.push(self.call(&f, &[x.clone(), at(i)])?);
                }
                checked(Value::list(out))
            }
            "filter" | "find" | "some" | "every" => {
                let mut kept = vec![];
                for (i, x) in items.iter().enumerate() {
                    let yes = self.call(&f, &[x.clone(), at(i)])?.truthy();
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
            "reduce" => {
                let mut acc = args.get(1).cloned().unwrap_or(Value::Null);
                for (i, x) in items.iter().enumerate() {
                    acc = self.call(&f, &[acc, x.clone(), at(i)])?;
                }
                Ok(acc)
            }
            "includes" => Ok(Value::Bool(items.iter().any(|x| same(x, &f)))),
            "indexOf" => Ok(Value::Number(
                items.iter().position(|x| same(x, &f)).map_or(-1.0, count),
            )),
            "slice" => {
                let (from, to) = crate::text::bounds(
                    items.len(),
                    args.first().map_or(0.0, Value::number),
                    args.get(1).map(Value::number),
                );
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
                checked(Value::list(out))
            }
            "reverse" => Ok(Value::list(items.iter().rev().cloned().collect())),
            _ => Err(Mistake),
        }
    }
}
