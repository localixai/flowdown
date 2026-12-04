//! The expressions a reply computes with: the part of JavaScript's expression grammar models write
//! without being taught (arithmetic, comparisons, `?:`, `??`, member access, lists, records,
//! template strings, arrow functions as arguments), read into a tree and nothing else. No
//! statements, no assignment, no `new`, no globals: reading one runs nothing. Tokens are read in
//! `expr/token.rs`, the tree in `expr/parse.rs`.

mod parse;
mod token;

use std::sync::Arc;

pub(crate) use parse::parse;

/// An expression, as read.
#[derive(Debug)]
pub(crate) enum Expr {
    /// `null`, `true`, `12`, `"text"`.
    Lit(Lit),
    /// A name.
    Id(String),
    /// `[a, ...b]`.
    List(Vec<Item>),
    /// `{ a: 1, b, ...c }`.
    Rec(Vec<Entry>),
    /// `` `a ${b}` ``.
    Tpl(Vec<Part>),
    /// `!a`, `-a`, `+a`.
    Un(Unary, Box<Expr>),
    /// `a + b`, `a && b`.
    Bin(Binary, Box<Expr>, Box<Expr>),
    /// `a ? b : c`.
    Cond(Box<Expr>, Box<Expr>, Box<Expr>),
    /// `a.b`, `a?.b`, `a[b]`.
    Get(Box<Expr>, Box<Expr>),
    /// `f(a, b)`.
    Call(Box<Expr>, Vec<Expr>),
    /// `(a, b) => body`.
    Fn(Arc<Vec<String>>, Arc<Expr>),
}

/// A literal.
#[derive(Debug)]
pub(crate) enum Lit {
    Null,
    Bool(bool),
    Number(f64),
    Text(String),
}

/// An item of a list: an expression, or a list spread into it.
#[derive(Debug)]
pub(crate) enum Item {
    One(Expr),
    Spread(Expr),
}

/// An entry of a record: a key and its value, or a record spread into it.
#[derive(Debug)]
pub(crate) enum Entry {
    Pair(String, Expr),
    Spread(Expr),
}

/// A piece of a template: its text, or what a `${…}` computes.
#[derive(Debug)]
pub(crate) enum Part {
    Text(String),
    Expr(Expr),
}

#[derive(Clone, Copy, Debug)]
pub(crate) enum Unary {
    Not,
    Minus,
    Plus,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Binary {
    Nullish,
    Or,
    And,
    Equal,
    NotEqual,
    Less,
    LessEqual,
    Greater,
    GreaterEqual,
    Add,
    Subtract,
    Multiply,
    Divide,
    Remainder,
}

impl Binary {
    /// The operator an operator token is, with how tightly it binds.
    pub(crate) fn of(op: &str) -> Option<(Self, u8)> {
        Some(match op {
            "??" => (Self::Nullish, 1),
            "||" => (Self::Or, 2),
            "&&" => (Self::And, 3),
            "==" | "===" => (Self::Equal, 4),
            "!=" | "!==" => (Self::NotEqual, 4),
            "<" => (Self::Less, 5),
            "<=" => (Self::LessEqual, 5),
            ">" => (Self::Greater, 5),
            ">=" => (Self::GreaterEqual, 5),
            "+" => (Self::Add, 6),
            "-" => (Self::Subtract, 6),
            "*" => (Self::Multiply, 7),
            "/" => (Self::Divide, 7),
            "%" => (Self::Remainder, 7),
            _ => return None,
        })
    }
}

/// Why an expression was not read or not computed: it is not one, it is too long or too deep,
/// it ran out of fuel or made a text or a list past the limits. A mistake leaves one blank.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Mistake;

#[cfg(test)]
#[path = "expr_tests.rs"]
mod tests;
