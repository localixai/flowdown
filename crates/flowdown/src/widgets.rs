//! Generative Markdown: a reply that lays out components written as tags (`<card>…</card>`),
//! shows values (`{expression}`), repeats and chooses parts (`{#each …}`, `{#if …}`) and colours
//! words (`[words]{.blue}`). The block pass keeps a component or a block of logic whole, as it
//! keeps a block of HTML (`tags.rs` says how far one reaches); each is then read by a parse of its
//! own (`expand.rs`) and its nodes moved into the document (`graft`).

mod expand;
pub(crate) mod tags;

use std::collections::BTreeSet;

use crate::inline::{self, Reads};
use crate::tree::{Document, Kind, NONE, Span, pos};
use crate::{blocks, cut};

/// The components a reply may hold, by the names of their tags. A tag of any other name is
/// HTML, read as CommonMark reads it.
#[derive(Clone, Copy, Debug)]
pub struct Widgets<'w> {
    /// Components that open a block: `<card>`, `<slider />`.
    pub blocks: &'w [&'w str],
    /// Components inside a line: `<badge>A2</badge>`.
    pub inlines: &'w [&'w str],
    /// Whether `[words]{.blue}` colours its words.
    pub colors: bool,
}

/// An attribute of a component's opening tag, as written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Attribute<'d> {
    /// `key="text"` or `key='text'`: the text, its quotes taken off.
    Text(&'d str),
    /// `key=word`, bare.
    Word(&'d str),
    /// `key={expression}`: the expression's source, its braces taken off.
    Expr(&'d str),
    /// `key` alone.
    Flag,
}

/// A component's attributes in the order they are written, each its key and its value. A key
/// written twice is the first one, as the npm package reads it.
#[derive(Clone, Debug)]
pub struct Attributes<'d> {
    rest: &'d str,
    /// The keys given so far: a set, so a tag of many keys is read in time that grows with it.
    seen: BTreeSet<&'d str>,
    /// `<let name = expression />`: its one name and expression, not read yet.
    assigned: Option<(&'d str, &'d str)>,
}

/// The palette a colour's hue is one of; a node keeps its place, from 1.
pub(crate) const PALETTE: [&str; 9] = [
    "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray",
];

/// The catalog a text is read with, and whether a value may stand where it is read.
#[derive(Clone, Copy)]
pub(crate) struct Scope<'w> {
    pub(crate) catalog: &'w Widgets<'w>,
    pub(crate) within: bool,
}

/// Where what a parse of its own read is put: under a node, or after one.
#[derive(Clone, Copy)]
enum Place {
    Under(u32),
    After(u32),
}

/// `text` read as an agent's reply (as `parse` reads it), with the components `widgets` names,
/// blocks of logic, values and, when asked, coloured words. Any text is a document.
#[must_use]
pub fn parse_widgets<'a>(text: &'a str, widgets: &Widgets<'_>) -> Document<'a> {
    let scope = Scope {
        catalog: widgets,
        within: false,
    };
    level(cut(text), scope, 0)
}

/// What a reply's reading reads beyond CommonMark, with the widgets of `scope`.
fn reads(scope: Scope<'_>) -> Reads<'_> {
    Reads {
        gfm: true,
        forms: true,
        math: true,
        widgets: Some(scope),
    }
}

/// `text` read into blocks, its components and blocks of logic each by a parse of its own.
fn level<'a>(text: &'a str, scope: Scope<'_>, depth: u8) -> Document<'a> {
    let reads = reads(scope);
    let (mut doc, refs, notes) = blocks::read(text, reads);
    let pending: Vec<u32> = (doc.nodes.iter().enumerate())
        .filter(|(_, raw)| matches!(raw.kind, Kind::Component | Kind::Logic))
        .map(|(id, _)| pos(id))
        .collect();
    inline::read(&mut doc, text, &refs, notes, reads);
    for id in pending {
        expand::block(&mut doc, id, scope, depth);
    }
    doc
}

/// `node` put at `place`, and the place for what comes after it.
fn put(doc: &mut Document<'_>, node: u32, place: &mut Place) {
    match *place {
        Place::Under(parent) => doc.append(parent, node),
        Place::After(sibling) => {
            doc.insert_after(sibling, node);
            *place = Place::After(node);
        }
    }
}

/// The children of `from` in `sub`, moved into `doc` at `place`: every node of `sub` is copied
/// after `doc`'s, its texts after `doc`'s own.
fn graft(doc: &mut Document<'_>, sub: &Document<'_>, from: u32, mut place: Place) {
    let text = pos(doc.src.len() + doc.own.len());
    let ids = pos(doc.nodes.len());
    let (titles, aligns) = (pos(doc.titles.len()), pos(doc.aligns.len()));
    doc.own.reserve(sub.src.len() + sub.own.len());
    doc.own.push_str(&sub.src);
    doc.own.push_str(&sub.own);
    let span = |span: Span| {
        Span::new(
            span.start.saturating_add(text),
            span.end.saturating_add(text),
        )
    };
    let id = |node: u32| if node == NONE { NONE } else { node + ids };
    doc.nodes.reserve(sub.nodes.len());
    for raw in &sub.nodes {
        let mut raw = *raw;
        raw.span = span(raw.span);
        if matches!(raw.kind, Kind::Table) {
            raw.num += aligns;
        } else {
            raw.extra = span(raw.extra);
        }
        if matches!(raw.kind, Kind::Link | Kind::Image) && raw.num > 0 {
            raw.num += titles;
        }
        (raw.parent, raw.prev, raw.next) = (id(raw.parent), id(raw.prev), id(raw.next));
        (raw.first, raw.last) = (id(raw.first), id(raw.last));
        doc.nodes.push(raw);
    }
    doc.titles
        .extend(sub.titles.iter().map(|title| span(*title)));
    doc.aligns.extend_from_slice(&sub.aligns);
    let mut child = sub
        .nodes
        .get(crate::tree::at(from))
        .map_or(NONE, |raw| raw.first);
    while child != NONE {
        let next = sub.raw(child).next;
        put(doc, child + ids, &mut place);
        child = next;
    }
}

impl<'d> Iterator for Attributes<'d> {
    type Item = (&'d str, Attribute<'d>);

    fn next(&mut self) -> Option<Self::Item> {
        if let Some((key, expr)) = self.assigned.take() {
            return Some((key, Attribute::Expr(expr)));
        }
        loop {
            let (key, found) = self.read()?;
            if self.seen.insert(key) {
                return Some((key, found));
            }
        }
    }
}

impl<'d> Attributes<'d> {
    /// The next attribute as written, a key given before included.
    fn read(&mut self) -> Option<(&'d str, Attribute<'d>)> {
        let text = self.rest.trim_start();
        self.rest = "";
        let key = text
            .bytes()
            .enumerate()
            .take_while(|(at, b)| {
                b.is_ascii_alphabetic()
                    || *b == b'_'
                    || *at > 0 && (b.is_ascii_digit() || *b == b'-')
            })
            .count();
        let (key, after) = (text.get(..key)?, text.get(key..)?);
        if key.is_empty() {
            return None;
        }
        let Some(value) = after.strip_prefix('=') else {
            self.rest = after;
            return Some((key, Attribute::Flag));
        };
        let (found, rest) = match value.bytes().next()? {
            quote @ (b'"' | b'\'') => {
                let body = value.get(1..)?;
                let close = body.find(char::from(quote))?;
                (Attribute::Text(body.get(..close)?), body.get(close + 1..)?)
            }
            b'{' => {
                let close = tags::closing_brace(value.as_bytes(), 0)?;
                (
                    Attribute::Expr(value.get(1..close)?),
                    value.get(close + 1..)?,
                )
            }
            _ => {
                let end = value.find(|c: char| c.is_whitespace() || c == '/' || c == '>');
                let end = end.unwrap_or(value.len());
                (
                    Attribute::Word(value.get(..end).filter(|word| !word.is_empty())?),
                    value.get(end..)?,
                )
            }
        };
        self.rest = rest;
        Some((key, found))
    }

    /// The attributes of the opening tag `tag`, `<name …>`.
    pub(crate) fn of(tag: &'d str) -> Self {
        // `<let name = expression />` reads as `<let name={expression} />`, and nothing else.
        let text = |bytes| std::str::from_utf8(bytes).ok();
        let read = tags::assignment(tag.as_bytes(), 0).and_then(|(_, read)| read);
        let assigned = read.and_then(|(name, expr)| text(name).zip(text(expr)));
        let tag = if assigned.is_some() { "" } else { tag };
        let tag = tag.trim_start().strip_prefix('<').unwrap_or_default();
        let name = tag.find(|c: char| c.is_whitespace() || c == '/' || c == '>');
        Self {
            rest: tag.get(name.unwrap_or(tag.len())..).unwrap_or_default(),
            seen: BTreeSet::new(),
            assigned,
        }
    }
}

#[cfg(test)]
#[path = "widgets_tests.rs"]
mod tests;
