//! The state of one reply's components, with no screen: the variables `<state>` declares, the
//! values `<let>` computes, what the reader changed, the names a `{#each}` gives each item, and
//! what an action does to them. A host draws from this and sends the reader's presses back to
//! it, so a reply behaves the same in a terminal as on a page. Values in, values out: nothing here
//! keeps time or touches a screen.

mod head;

use std::sync::Arc;

use flowdown::{Attribute, Kind, Node};

use crate::eval::{Budget, Busy, Names, Spent, evaluate, fits};
use crate::expr::{Expr, parse};
use crate::number::parse_js;
use crate::value::{Action, Value};
pub use head::binding;
use head::each_head;

/// The most items a `{#each}` draws.
const MAX_ITEMS: usize = 1000;
/// The most items the `{#each}` blocks of one reply draw in all, in a frame.
const MAX_REPLY_ITEMS: usize = 10_000;
/// The most items `push` keeps: the last ones.
const MAX_PUSHED: usize = 10_000;

/// The names `{#each}` blocks give, innermost last; cheap to extend.
#[derive(Clone, Debug, Default)]
pub struct Locals(Arc<Vec<(String, Value)>>);

impl Locals {
    /// These names with `name` added, over any of that name.
    #[must_use]
    pub fn with(&self, name: &str, value: Value) -> Self {
        let mut names = self.0.as_ref().clone();
        names.push((name.to_owned(), value));
        Self(Arc::new(names))
    }

    fn get(&self, name: &str) -> Option<&Value> {
        self.0.iter().rev().find(|(n, _)| n == name).map(|(_, v)| v)
    }
}

/// What a block of logic says, read from its head.
#[derive(Clone, Debug)]
pub enum Logic {
    /// `{#each list as item, i}`: the items, at most a thousand, and the names they take.
    Each {
        /// The items to draw the block for.
        items: Vec<Value>,
        /// The name each item takes.
        item: String,
        /// The name its place takes, when one is given.
        index: Option<String>,
    },
    /// `{#if test}`: whether the part before `{:else}` is drawn.
    If(bool),
}

/// What a press asks of the host once the values are set, in the order it was written.
#[derive(Clone, Debug)]
pub enum Effect {
    /// The reader's message to the model, with the values sent along, a record.
    Send {
        /// The message.
        text: String,
        /// The values, when the action gave any.
        data: Option<Value>,
    },
    /// An action of the host's own: `app.copy(text)`.
    App {
        /// Its name.
        name: String,
        /// Its arguments.
        args: Vec<Value>,
    },
}

/// One reply's state: what it declared as it was drawn, and what the reader set.
#[derive(Clone, Debug, Default)]
pub struct Reply {
    state: Vec<(String, Value)>,
    lets: Vec<(String, Arc<Expr>)>,
    values: Vec<(String, Value)>,
    /// Items the reply's `{#each}` blocks drew in this frame.
    drawn: usize,
    /// What its expressions spent in this frame.
    spent: Spent,
}

/// A reply's names as an expression sees them from where it stands.
struct Scope<'r> {
    reply: &'r Reply,
    locals: &'r Locals,
}

impl Names for Scope<'_> {
    fn name(&self, name: &str, busy: Option<&Busy<'_>>, budget: &mut Budget) -> Option<Value> {
        if let Some(v) = self.locals.get(name) {
            return Some(v.clone());
        }
        if let Some(v) = self
            .reply
            .set_value(name)
            .or_else(|| self.reply.declared(name))
        {
            return Some(v.clone());
        }
        let (_, expr) = self.reply.lets.iter().find(|(n, _)| n == name)?;
        if busy.is_some_and(|b| b.has(name)) {
            return None;
        }
        let inner = Busy { name, up: busy };
        Some(evaluate(expr, self, Some(&inner), budget).unwrap_or(Value::Null))
    }
}

impl Reply {
    /// A reply with nothing declared and nothing set.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// A new frame: the reply's `{#each}` blocks have drawn nothing yet, and its expressions have
    /// spent nothing. A host calls it each time it draws the reply: what the expressions of a frame
    /// may do in all is bounded, and past that each is a blank.
    pub fn begin(&mut self) {
        self.drawn = 0;
        self.spent = Spent::default();
    }

    fn set_value(&self, name: &str) -> Option<&Value> {
        self.values.iter().find(|(n, _)| n == name).map(|(_, v)| v)
    }

    fn declared(&self, name: &str) -> Option<&Value> {
        self.state.iter().find(|(n, _)| n == name).map(|(_, v)| v)
    }

    /// The value of `expression` where `locals` stand; none when it is not one or fails.
    #[must_use]
    pub fn value(&self, expression: &str, locals: &Locals) -> Option<Value> {
        let expr = parse(expression).ok()?;
        let scope = Scope {
            reply: self,
            locals,
        };
        (self
            .spent
            .on(|budget| evaluate(&expr, &scope, None, budget)))
        .ok()
    }

    /// `{expression}` as a page shows it; nothing when it fails.
    #[must_use]
    pub fn show(&self, expression: &str, locals: &Locals) -> String {
        self.value(expression, locals)
            .map(|v| v.shown())
            .unwrap_or_default()
    }

    /// A `<state>` or a `<let>`, declared as the reply is drawn, so a block below sees it. A
    /// state's first value is kept: a reply drawn again does not reset what it started with.
    pub fn declare(&mut self, component: Node<'_>, locals: &Locals) {
        let lets = match (component.kind(), component.name()) {
            (Kind::Component, "let") => true,
            (Kind::Component, "state") => false,
            _ => return,
        };
        for (key, raw) in component.attributes() {
            if lets {
                if let Attribute::Expr(source) = raw
                    && let Ok(expr) = parse(source)
                {
                    self.lets.retain(|(n, _)| n != key);
                    self.lets.push((key.to_owned(), Arc::new(expr)));
                }
            } else if self.declared(key).is_none() {
                let value = self.literal(raw, locals).unwrap_or(Value::Null);
                self.state.push((key.to_owned(), value));
            }
        }
    }

    /// A written value as a value: a bare `age=29` is a number, as `age={29}` is; a quoted one is
    /// text, as in HTML (`cur="0"` is the text a display shows).
    fn literal(&self, raw: Attribute<'_>, locals: &Locals) -> Option<Value> {
        match raw {
            Attribute::Flag => Some(Value::Bool(true)),
            Attribute::Expr(source) => self.value(source, locals),
            Attribute::Text(text) => Some(Value::Text(text.to_owned())),
            Attribute::Word(word) => {
                let n = parse_js(word);
                Some(if !word.is_empty() && n.is_finite() {
                    Value::Number(n)
                } else {
                    Value::Text(word.to_owned())
                })
            }
        }
    }

    /// The attribute `key` of `node`, computed: a quoted or bare value is its text, a name alone
    /// `true`, an `{expression}` its value; none when it is not there or its expression fails.
    #[must_use]
    pub fn attribute(&self, node: Node<'_>, key: &str, locals: &Locals) -> Option<Value> {
        let (_, raw) = node.attributes().find(|(k, _)| *k == key)?;
        match raw {
            Attribute::Flag => Some(Value::Bool(true)),
            Attribute::Text(text) | Attribute::Word(text) => Some(Value::Text(text.to_owned())),
            Attribute::Expr(source) => self.value(source, locals),
        }
    }

    /// What a block of logic says where `locals` stand. A `{#each}` draws at most a thousand
    /// items, and the blocks of a reply ten thousand in all in a frame (`begin`).
    pub fn logic(&mut self, node: Node<'_>, locals: &Locals) -> Logic {
        let head = node.text();
        if node.name() != "each" {
            return Logic::If(self.value(head, locals).is_some_and(|v| v.truthy()));
        }
        let Some((list, item, index)) = each_head(head) else {
            return Logic::Each {
                items: vec![],
                item: "item".into(),
                index: None,
            };
        };
        let mut items = match self.value(list, locals) {
            Some(Value::List(all)) => all.iter().take(MAX_ITEMS).cloned().collect(),
            _ => vec![],
        };
        items.truncate(MAX_REPLY_ITEMS.saturating_sub(self.drawn));
        self.drawn += items.len();
        Logic::Each {
            items,
            item: item.to_owned(),
            index: index.map(str::to_owned),
        }
    }

    /// The action the attribute `key` of `node` holds (`onpress`, `onsubmit`), computed where
    /// `locals` stand.
    #[must_use]
    pub fn action(&self, node: Node<'_>, key: &str, locals: &Locals) -> Option<Action> {
        let (_, raw) = node.attributes().find(|(k, _)| *k == key)?;
        let Attribute::Expr(source) = raw else {
            return None;
        };
        match self.value(source, locals)? {
            Value::Action(action) => Some(action.as_ref().clone()),
            Value::Null
            | Value::Bool(_)
            | Value::Number(_)
            | Value::Text(_)
            | Value::List(_)
            | Value::Record(_)
            | Value::Function(_) => None,
        }
    }

    /// A press: `action` applied to the values, each step reading what was there before the
    /// press; what it asks of the host, in the order written.
    pub fn press(&mut self, action: &Action) -> Vec<Effect> {
        let mut effects = vec![];
        self.apply(action, &mut effects);
        effects
    }

    fn apply(&mut self, action: &Action, effects: &mut Vec<Effect>) {
        let current = |reply: &Self, name: &str| {
            reply
                .set_value(name)
                .or_else(|| reply.declared(name))
                .cloned()
                .unwrap_or(Value::Null)
        };
        match action {
            Action::Set { name, value } => self.set(name, value.clone()),
            Action::Toggle { name } => {
                let on = current(self, name).truthy();
                self.set(name, Value::Bool(!on));
            }
            Action::Push { name, value } => {
                let mut list = current(self, name)
                    .as_list()
                    .map(<[Value]>::to_vec)
                    .unwrap_or_default();
                list.push(value.clone());
                let cut = list.len().saturating_sub(MAX_PUSHED);
                let list = Value::list(list.split_off(cut));
                // A list pushed into itself, press after press, stops growing at the limits.
                if fits(&list) {
                    self.set(name, list);
                }
            }
            Action::Send { text, data } => effects.push(Effect::Send {
                text: text.clone(),
                data: data.clone(),
            }),
            Action::App { name, args } => effects.push(Effect::App {
                name: name.clone(),
                args: args.clone(),
            }),
            Action::Seq(steps) => {
                for step in steps {
                    self.apply(step, effects);
                }
            }
        }
    }

    /// The value of `name`: the reader's, else the declared one, else a `<let>`'s; `null` for none.
    #[must_use]
    pub fn get(&self, name: &str) -> Value {
        let scope = Scope {
            reply: self,
            locals: &Locals::default(),
        };
        (self.spent.on(|budget| scope.name(name, None, budget))).unwrap_or(Value::Null)
    }

    /// `name` set to `value`, as a bound field sets it.
    pub fn set(&mut self, name: &str, value: Value) {
        match self.values.iter_mut().find(|(n, _)| n == name) {
            Some(slot) => slot.1 = value,
            None => self.values.push((name.to_owned(), value)),
        }
    }

    /// The values the reader set, in the order first set.
    #[must_use]
    pub fn values(&self) -> &[(String, Value)] {
        &self.values
    }
}

#[cfg(test)]
#[path = "runtime_tests.rs"]
mod tests;
