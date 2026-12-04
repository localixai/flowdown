//! A component or a block of logic the block pass kept whole, read: its opening tag or its head
//! kept on its node, what it holds read by a parse of its own, components that stand beside it
//! on its last line made its siblings.

use super::tags::{Scan, assignment, dedent, logic_line, logic_open, opener, opening_tag};
use super::{Place, Scope, graft, level, put, reads};
use crate::inline;
use crate::notes::Notes;
use crate::refs::Refs;
use crate::tree::{Document, Kind, Span, pos};

/// Components inside components, each read by a parse of its own: deeper than this is text.
const DEEPEST: u8 = 32;

/// The component or block of logic `id`, read.
pub(super) fn block(doc: &mut Document<'_>, id: u32, scope: Scope<'_>, depth: u8) {
    let span = doc.raw(id).span;
    let whole = doc.text(span);
    let text = whole.strip_suffix('\n').unwrap_or(whole).to_owned();
    let base = crate::tree::at(span.start);
    if matches!(doc.raw(id).kind, Kind::Logic) {
        logic(doc, id, &text, base, scope, depth);
    } else {
        components(doc, id, &text, base, scope, depth);
    }
}

/// A component, and what stands beside it on the line where it closes: components side by side
/// (`<button>7</button><button>8</button>`) are each their own.
fn components(
    doc: &mut Document<'_>,
    id: u32,
    text: &str,
    base: usize,
    scope: Scope<'_>,
    depth: u8,
) {
    let Some(name) = opener(text.trim_start().as_bytes(), scope.catalog.blocks) else {
        return;
    };
    let mut scan = Scan::new(name);
    let (mut end, mut at) = (None, 0);
    for row in text.split('\n') {
        if !scan.in_fence(row.as_bytes())
            && let Some(close) = scan.line(row.as_bytes())
        {
            end = Some(at + close);
            break;
        }
        at += row.len() + 1;
    }
    let rest = end
        .and_then(|end| text.get(end..))
        .filter(|rest| !rest.trim().is_empty());
    let whole = match (end, rest) {
        (Some(end), Some(_)) => text.get(..end).unwrap_or(text),
        _ => text,
    };
    let read = (name, scan.depth == 0, scan.empty);
    component(doc, id, whole, base, read, scope, depth);
    if let Some(rest) = rest {
        nested(doc, rest, Place::After(id), scope, depth);
    }
}

/// One component: its node keeps its opening tag and its name, its children are what it holds.
fn component(
    doc: &mut Document<'_>,
    id: u32,
    text: &str,
    base: usize,
    (name, closed, empty): (&str, bool, bool),
    scope: Scope<'_>,
    depth: u8,
) {
    let lt = text.find('<').unwrap_or(0);
    let raw = doc.raw_mut(id);
    let assigned = assignment(text.as_bytes(), 0).filter(|_| empty && name == "let");
    let opening = || opening_tag(text.as_bytes());
    let tag = assigned.map_or_else(opening, |(end, read)| read.map(|_| (end, true)));
    // A tag still being written draws nothing until its `>` (or a `let`'s `/>`) arrives.
    let Some((end, alone)) = tag else {
        raw.kind = Kind::HtmlBlock;
        raw.span = Span::new(raw.span.start, raw.span.start);
        return;
    };
    raw.span = Span::new(pos(base + lt), pos(base + end));
    raw.extra = Span::new(pos(base + lt + 1), pos(base + lt + 1 + name.len()));
    // A component that holds nothing holds nothing, its tag closed by `/>` or not.
    if alone || empty {
        return;
    }
    let close = text
        .rmatch_indices("</")
        .find(|(at, _)| text.get(at + 2..).is_some_and(|tag| tag.starts_with(name)))
        .filter(|_| closed)
        .map_or(text.len(), |(at, _)| at);
    let inner = text.get(end..close.max(end)).unwrap_or_default();
    let within = Scope {
        within: true,
        ..scope
    };
    nested(doc, inner, Place::Under(id), within, depth);
}

/// A block of logic: its word and head kept on its node, its two branches under it.
fn logic(doc: &mut Document<'_>, id: u32, text: &str, base: usize, scope: Scope<'_>, depth: u8) {
    let first = text.split('\n').next().unwrap_or_default();
    let ((word, word_end), (head, head_end)) = logic_open(first.as_bytes()).unwrap_or_default();
    let raw = doc.raw_mut(id);
    raw.extra = Span::new(pos(base + word), pos(base + word_end));
    raw.span = Span::new(pos(base + head), pos(base + head_end));
    // Where each line starts; the text's end counts as one more line's start.
    let (body, mut at) = (first.len() + 1, first.len() + 1);
    let (mut open, mut otherwise, mut end) = (0_i32, None, text.len() + 1);
    for row in text.get(body..).unwrap_or_default().split('\n') {
        let (delta, other) = logic_line(row.as_bytes());
        if other && open == 0 && otherwise.is_none() {
            otherwise = Some((at, at + row.len() + 1));
        }
        open += delta;
        if open < 0 {
            end = at;
            break;
        }
        at += row.len() + 1;
    }
    let part =
        |from: usize, to: usize| text.get(from..to.saturating_sub(1).max(from)).unwrap_or("");
    let within = Scope {
        within: true,
        ..scope
    };
    let then = part(body, otherwise.map_or(end, |(at, _)| at));
    let other = otherwise.map_or("", |(_, after)| part(after, end));
    for branch in [then, other] {
        let node = doc.push(id, Kind::Branch, Span::default());
        blocks(doc, branch, Place::Under(node), within, depth);
    }
}

/// What a component or a branch holds: blocks, or the text of one line.
fn nested(doc: &mut Document<'_>, text: &str, place: Place, scope: Scope<'_>, depth: u8) {
    if text.contains('\n') {
        return blocks(doc, text, place, scope, depth);
    }
    let line = text.trim();
    if opener(line.as_bytes(), scope.catalog.blocks).is_some() {
        blocks(doc, &format!("{line}\n"), place, scope, depth);
    } else if !line.is_empty() {
        let mut sub = Document::new(line);
        let paragraph = sub.push(0, Kind::Paragraph, Span::new(0, pos(line.len())));
        let reads = reads(scope);
        inline::read(&mut sub, line, &Refs::default(), Notes::default(), reads);
        graft(doc, &sub, paragraph, place);
    }
}

/// `text` read as blocks, its first line left out when blank and its common indentation taken off.
fn blocks(doc: &mut Document<'_>, text: &str, mut place: Place, scope: Scope<'_>, depth: u8) {
    if depth >= DEEPEST {
        let start = doc.src.len() + doc.own.len();
        doc.own.push_str(text);
        let node = doc.make(Kind::Text, Span::new(pos(start), pos(start + text.len())));
        return put(doc, node, &mut place);
    }
    let first = text.find('\n').unwrap_or(text.len());
    let blank = text
        .get(..first)
        .is_some_and(|line| line.trim_matches([' ', '\t']).is_empty());
    let text = if blank && first < text.len() {
        text.get(first + 1..).unwrap_or_default()
    } else {
        text
    };
    let text = dedent(text);
    let sub = level(&text, scope, depth + 1);
    graft(doc, &sub, 0, place);
}
