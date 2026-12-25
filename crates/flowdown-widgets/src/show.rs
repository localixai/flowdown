//! A value as text, built a piece at a time so that no value makes a text longer than the limit:
//! a list of ten thousand long texts is shown as its first hundred thousand characters, never
//! joined whole first. A number reads to twelve digits, a list `a, b`, a record as JSON.

use std::fmt::Write as _;

use crate::number::{js, to_precision};
use crate::text::{len16, units};
use crate::value::{Action, Value};

/// The characters (UTF-16 units) a value is shown in at most.
pub(crate) const MAX_TEXT: usize = 100_000;

/// A text being written and the units it may still take; once past, it stops.
struct Out {
    text: String,
    left: isize,
    /// The values gone through: a value nested deep is few characters.
    seen: usize,
}

impl Out {
    /// Adds `piece`; false once the limit is passed, `piece` cut where it was.
    fn put(&mut self, piece: &str) -> bool {
        let length = isize::try_from(len16(piece)).unwrap_or(isize::MAX);
        self.left = self.left.saturating_sub(length);
        if self.left < 0 {
            let keep = usize::try_from(length.saturating_add(self.left)).unwrap_or(0);
            self.text.push_str(&units(piece, 0, keep));
            return false;
        }
        self.text.push_str(piece);
        true
    }
}

/// `value` as a page shows it, at most `limit` units; whether it is whole, and how many values were
/// gone through.
pub(crate) fn written(value: &Value, limit: usize) -> (String, bool, usize) {
    let mut out = Out {
        text: String::new(),
        left: isize::try_from(limit).unwrap_or(isize::MAX),
        seen: 0,
    };
    let whole = plain(value, &mut out);
    (out.text, whole, out.seen)
}

/// `value` written whole as `JSON.stringify` writes it.
pub(crate) fn json_whole(value: &Value) -> String {
    let mut out = Out {
        text: String::new(),
        left: isize::MAX,
        seen: 0,
    };
    json(value, &mut out);
    out.text
}

fn plain(value: &Value, out: &mut Out) -> bool {
    out.seen += 1;
    match value {
        Value::Null | Value::Function(_) | Value::Action(_) => true,
        Value::Number(n) => out.put(&js(if n.is_finite() {
            to_precision(*n, 12)
        } else {
            *n
        })),
        Value::Bool(b) => out.put(if *b { "true" } else { "false" }),
        Value::Text(t) => out.put(t),
        Value::List(items) => {
            for (at, item) in items.iter().enumerate() {
                if (at > 0 && !out.put(", ")) || !plain(item, out) {
                    return false;
                }
            }
            true
        }
        Value::Record(_) => json(value, out),
    }
}

fn json(value: &Value, out: &mut Out) -> bool {
    out.seen += 1;
    match value {
        Value::Null | Value::Function(_) => out.put("null"),
        Value::Bool(b) => out.put(if *b { "true" } else { "false" }),
        Value::Number(n) => out.put(&if n.is_finite() { js(*n) } else { "null".into() }),
        Value::Text(t) => out.put(&quoted(t)),
        Value::List(items) => {
            if !out.put("[") {
                return false;
            }
            for (at, item) in items.iter().enumerate() {
                if (at > 0 && !out.put(",")) || !json(item, out) {
                    return false;
                }
            }
            out.put("]")
        }
        Value::Record(record) => {
            let entries = record
                .iter()
                .filter(|(_, v)| !matches!(v, Value::Function(_)));
            object(entries.map(|(k, v)| (k, v.clone())), out)
        }
        Value::Action(action) => object(action_entries(action).into_iter(), out),
    }
}

/// `{"key":value,…}`.
fn object<'k>(entries: impl Iterator<Item = (&'k str, Value)>, out: &mut Out) -> bool {
    if !out.put("{") {
        return false;
    }
    for (at, (key, item)) in entries.enumerate() {
        let comma = if at > 0 { "," } else { "" };
        if !out.put(&format!("{comma}{}:", quoted(key))) || !json(&item, out) {
            return false;
        }
    }
    out.put("}")
}

/// An action's fields as a record of JavaScript's would hold them.
fn action_entries(action: &Action) -> Vec<(&'static str, Value)> {
    let text = |t: &str| Value::Text(t.to_owned());
    match action {
        Action::Set { name, value } => {
            vec![
                ("action", text("set")),
                ("name", text(name)),
                ("value", value.clone()),
            ]
        }
        Action::Push { name, value } => {
            vec![
                ("action", text("push")),
                ("name", text(name)),
                ("value", value.clone()),
            ]
        }
        Action::Toggle { name } => vec![("action", text("toggle")), ("name", text(name))],
        Action::Send { text: words, data } => {
            let mut out = vec![("action", text("send")), ("text", text(words))];
            if let Some(data) = data {
                out.push(("data", data.clone()));
            }
            out
        }
        Action::App { name, args } => vec![
            ("action", text("app")),
            ("name", text(name)),
            ("args", Value::list(args.clone())),
        ],
        Action::Seq(steps) => {
            let steps = steps
                .iter()
                .map(|s| Value::Action(s.clone().into()))
                .collect();
            vec![("action", text("seq")), ("steps", Value::list(steps))]
        }
    }
}

/// `text` in double quotes, escaped as `JSON.stringify` escapes it.
fn quoted(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if u32::from(c) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", u32::from(c));
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

#[cfg(test)]
#[path = "show_tests.rs"]
mod tests;
