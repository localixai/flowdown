//! The values a reply computes with, as JavaScript has them: nothing, a yes or no, a number, a
//! text, a list, a record, a function and an action. A list, a record, a function and an action
//! are shared, and the same one is equal to itself alone, as an object is in JavaScript: a list
//! read twice is the same list, `[1] === [1]` is false.

use std::sync::Arc;

use crate::expr::Expr;
use crate::number::parse_js;
use crate::show::written;

/// A value of an expression.
#[derive(Clone, Debug)]
pub enum Value {
    /// `null`, and what `undefined` is written as.
    Null,
    /// `true` or `false`.
    Bool(bool),
    /// A number, as JavaScript's are: a double.
    Number(f64),
    /// A text.
    Text(String),
    /// A list.
    List(Arc<Vec<Value>>),
    /// A record, its keys in JavaScript's order.
    Record(Arc<Record>),
    /// A function written in the reply: `v => v * 2`.
    Function(Arc<Function>),
    /// What a press does, computed and not yet done.
    Action(Arc<Action>),
}

/// A record's keys and values, in the order JavaScript keeps them: keys that are list indices
/// first, by number, then the others as they were added.
#[derive(Clone, Debug, Default)]
pub struct Record {
    entries: Vec<(String, Value)>,
}

impl Record {
    /// The value under `key`.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&Value> {
        self.entries.iter().find(|(k, _)| k == key).map(|(_, v)| v)
    }

    /// Its keys and values, in order.
    pub fn iter(&self) -> impl Iterator<Item = (&str, &Value)> {
        self.entries.iter().map(|(k, v)| (k.as_str(), v))
    }

    /// How many keys it has.
    #[must_use]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    /// Whether it has none.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// `key` set to `value`: in its place when it is there, else where JavaScript puts it.
    pub(crate) fn set(&mut self, key: &str, value: Value) {
        if let Some(slot) = self.entries.iter_mut().find(|(k, _)| k == key) {
            slot.1 = value;
            return;
        }
        let at = match array_index(key) {
            Some(n) => self
                .entries
                .iter()
                .position(|(k, _)| array_index(k).is_none_or(|m| m > n))
                .unwrap_or(self.entries.len()),
            None => self.entries.len(),
        };
        self.entries.insert(at, (key.to_owned(), value));
    }
}

/// `key` as a list index, when JavaScript reads it as one: digits with no leading zero, below 2^32 - 1.
fn array_index(key: &str) -> Option<u32> {
    let canonical = key == "0" || (!key.starts_with('0') && !key.is_empty());
    if !canonical || !key.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    key.parse::<u32>().ok().filter(|n| *n < u32::MAX)
}

/// A function: its parameters, its body, the names it was written among.
#[derive(Debug)]
pub struct Function {
    pub(crate) params: Arc<Vec<String>>,
    pub(crate) body: Arc<Expr>,
    pub(crate) captured: Vec<(String, Value)>,
    /// How many values deep it nests: one past the deepest of those names.
    pub(crate) depth: usize,
}

/// What a press does, as an action expression computed it.
#[derive(Clone, Debug)]
pub enum Action {
    /// `set(name, value)`.
    Set {
        /// The variable.
        name: String,
        /// Its new value.
        value: Value,
    },
    /// `push(name, value)`: `value` added at the end of the list `name`.
    Push {
        /// The variable.
        name: String,
        /// What is added.
        value: Value,
    },
    /// `toggle(name)`.
    Toggle {
        /// The variable.
        name: String,
    },
    /// `send(text, data)`: the reader's message to the model.
    Send {
        /// The message.
        text: String,
        /// The values sent with it, a record.
        data: Option<Value>,
    },
    /// `app.name(args)`: an action of the host's own.
    App {
        /// Its name.
        name: String,
        /// Its arguments, computed.
        args: Vec<Value>,
    },
    /// `seq(a, b, …)`: actions one after another.
    Seq(Vec<Action>),
}

impl Value {
    /// The value as a page shows it: a number to twelve digits, a list as `a, b`, a record as
    /// JSON, nothing for `null`, a function or an action.
    #[must_use]
    pub fn shown(&self) -> String {
        written(self, crate::show::MAX_TEXT).0
    }

    /// Whether JavaScript takes it as true.
    #[must_use]
    pub fn truthy(&self) -> bool {
        match self {
            Self::Null => false,
            Self::Bool(b) => *b,
            Self::Number(n) => *n != 0.0 && !n.is_nan(),
            Self::Text(t) => !t.is_empty(),
            Self::List(_) | Self::Record(_) | Self::Function(_) | Self::Action(_) => true,
        }
    }

    /// `Number(value)`, as JavaScript reads it: NaN for what is not a number. A list is read as the
    /// text of its items joined by commas: never a number when it holds two, and what the item reads
    /// as when it holds one. So it is never joined, however much it holds.
    #[must_use]
    pub fn number(&self) -> f64 {
        let listed = matches!(self, Self::List(_));
        match self.sole() {
            Self::Null => 0.0,
            Self::List(items) if items.is_empty() => 0.0,
            // In a list `true` is read as its word, and -0 is written `0`.
            Self::Bool(b) if !listed => f64::from(u8::from(*b)),
            Self::Number(n) if listed => n + 0.0,
            Self::Number(n) => *n,
            Self::Text(t) => parse_js(t),
            Self::Bool(_)
            | Self::List(_)
            | Self::Record(_)
            | Self::Function(_)
            | Self::Action(_) => f64::NAN,
        }
    }

    /// The value a list of one holds, however deep; any other value itself.
    pub(crate) fn sole(&self) -> &Self {
        let mut one = self;
        while let Self::List(items) = one
            && let [item] = items.as_slice()
        {
            one = item;
        }
        one
    }

    /// The value as `JSON.stringify` writes it: what `send` hands the host as data.
    #[must_use]
    pub fn json(&self) -> String {
        crate::show::json_whole(self)
    }

    /// The text it holds, when it is one.
    #[must_use]
    pub fn as_text(&self) -> Option<&str> {
        match self {
            Self::Text(t) => Some(t),
            Self::Null
            | Self::Bool(_)
            | Self::Number(_)
            | Self::List(_)
            | Self::Record(_)
            | Self::Function(_)
            | Self::Action(_) => None,
        }
    }

    /// The items it holds, when it is a list.
    #[must_use]
    pub fn as_list(&self) -> Option<&[Value]> {
        match self {
            Self::List(items) => Some(items),
            Self::Null
            | Self::Bool(_)
            | Self::Number(_)
            | Self::Text(_)
            | Self::Record(_)
            | Self::Function(_)
            | Self::Action(_) => None,
        }
    }

    /// A list of `items`.
    #[must_use]
    pub fn list(items: Vec<Self>) -> Self {
        Self::List(Arc::new(items))
    }

    /// A record of `entries`, in JavaScript's order; a key given twice keeps its last value.
    #[must_use]
    pub fn record(entries: impl IntoIterator<Item = (String, Self)>) -> Self {
        let mut record = Record::default();
        for (key, value) in entries {
            record.set(&key, value);
        }
        Self::Record(Arc::new(record))
    }
}

/// `a === b`: the same primitive, or the same list, record, function or action.
pub(crate) fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Null, Value::Null) => true,
        (Value::Bool(x), Value::Bool(y)) => x == y,
        (Value::Number(x), Value::Number(y)) => x == y,
        (Value::Text(x), Value::Text(y)) => x == y,
        (Value::List(x), Value::List(y)) => Arc::ptr_eq(x, y),
        (Value::Record(x), Value::Record(y)) => Arc::ptr_eq(x, y),
        (Value::Function(x), Value::Function(y)) => Arc::ptr_eq(x, y),
        (Value::Action(x), Value::Action(y)) => Arc::ptr_eq(x, y),
        _ => false,
    }
}

/// `a == b` as a reply's expressions have it: `===`, and NaN equal to NaN (both write `NaN`).
pub(crate) fn equal(a: &Value, b: &Value) -> bool {
    same(a, b) || matches!((a, b), (Value::Number(x), Value::Number(y)) if x.is_nan() && y.is_nan())
}

#[cfg(test)]
#[path = "value_tests.rs"]
mod tests;
