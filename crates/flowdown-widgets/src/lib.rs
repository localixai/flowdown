//! Generative Markdown for Rust hosts, with no screen: the state, expressions and actions of the
//! components a reply holds, read by `flowdown::parse_widgets`. A host draws the tree its own way
//! and asks this crate for everything that is not drawing: which tags to read and what to tell
//! the model (`catalog.rs`, `prompt.rs`), what a `<state>` and a `<let>` declare, what a
//! `{value}`, an attribute and a block of logic come to, and what a press does (`runtime.rs`).
//! Expressions are JavaScript's (`expr.rs`, `eval.rs`), computed as the npm package computes
//! them, numbers written as JavaScript writes them (`number.rs`, `show.rs`): one reply behaves
//! the same on a page and in a terminal.
//!
//! The README follows, its example run as a test.
#![doc = include_str!("../README.md")]

mod catalog;
mod eval;
mod expr;
mod number;
mod prompt;
mod runtime;
mod show;
mod text;
mod value;

pub use catalog::{Catalog, Section, Sections};
pub use runtime::{Effect, Locals, Logic, Reply, binding};
pub use value::{Action, Function, Record, Value};
