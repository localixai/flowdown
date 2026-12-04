//! What a line of Generative Markdown holds: a coloured span, `[words]{.blue}`; an inline
//! component, `<badge color=green>A2</badge>`; and, inside a component, a value, `{flow * 15}`.
//! Each is read where its first character is met, and gives way to Markdown's own reading when
//! what follows is not its own.

use super::{Inline, Runs, Stacks};
use crate::tree::{Kind, Span, pos};
use crate::widgets::PALETTE;
use crate::widgets::tags::{Scan, closing_brace, opener, opening_tag};

/// The longest a span's words are, and its list of attributes: a few words, not a paragraph.
const SPAN_WORDS: usize = 300;
const SPAN_LIST: usize = 256;
/// The longest a value's expression or a component's tag in a line is: a `{` or a `<` with no
/// close near it is text, and the text is not searched to its end at each one.
const REACH: usize = 4096;
/// The deepest spans and components in a line stand in one another; deeper, Markdown reads them.
const DEEPEST: u8 = 16;

/// Where the `[` at `open` closes within reach, brackets inside it counted, escapes skipped.
fn bracket(text: &[u8], open: usize) -> Option<usize> {
    let mut depth = 0_usize;
    let mut at = open + 1;
    while at < text.len().min(open + SPAN_WORDS) {
        match text.get(at) {
            Some(b'\\') => at += 1,
            Some(b'[') => depth += 1,
            Some(b']') if depth == 0 => return Some(at),
            Some(b']') => depth -= 1,
            _ => {}
        }
        at += 1;
    }
    None
}

/// The span's look from its list at `at` (`{.blue .mark}`, `{blue}`, `{color=blue}`): its hue's
/// place in the palette from 1 (0 for none), whether it is marked, and where the list ends.
fn look(text: &[u8], at: usize) -> Option<(u32, bool, usize)> {
    let hue = |name: &[u8]| {
        PALETTE
            .iter()
            .position(|hue| name.eq_ignore_ascii_case(hue.as_bytes()))
    };
    let (mut class, mut color, mut mark) = (None, None, false);
    let limit = text.len().min(at + SPAN_LIST);
    let mut next = at + 1;
    let word = |from: usize, first: bool| {
        let len = text
            .get(from..limit)?
            .iter()
            .enumerate()
            .take_while(|(index, b)| {
                b.is_ascii_alphabetic()
                    || (*index > 0 || !first) && (b.is_ascii_digit() || matches!(b, b'_' | b'-'))
            });
        let len = len.count();
        (len > 0).then_some((text.get(from..from + len)?, from + len))
    };
    loop {
        match *text.get(next).filter(|_| next < limit)? {
            b' ' | b'\t' => next += 1,
            b'}' => break,
            b'.' | b'#' | b'A'..=b'Z' | b'a'..=b'z' => {
                let dotted = matches!(text.get(next), Some(b'.' | b'#'));
                let (name, end) = word(next + usize::from(dotted), true)?;
                next = end;
                if dotted || text.get(next) != Some(&b'=') {
                    mark |= name.eq_ignore_ascii_case(b"mark");
                    class = class.or_else(|| hue(name));
                    continue;
                }
                let quote = text
                    .get(next + 1)
                    .copied()
                    .filter(|q| matches!(q, b'"' | b'\''));
                let (value, end) = if let Some(quote) = quote {
                    let close = next
                        + 2
                        + text
                            .get(next + 2..limit)?
                            .iter()
                            .position(|b| *b == quote)?;
                    (text.get(next + 2..close)?, close + 1)
                } else {
                    let len = text
                        .get(next + 1..limit)?
                        .iter()
                        .take_while(|b| !b" \t\n\r\"'{}=".contains(b));
                    let end = next + 1 + len.count();
                    (
                        text.get(next + 1..end).filter(|value| !value.is_empty())?,
                        end,
                    )
                };
                next = end;
                mark |= name.eq_ignore_ascii_case(b"mark");
                if name.eq_ignore_ascii_case(b"color") {
                    color = Some(value);
                }
            }
            _ => return None,
        }
    }
    let hue = match color {
        Some(color) => Some(PALETTE.iter().position(|hue| hue.as_bytes() == color)?),
        None => class,
    };
    let hue = hue.map_or(0, |hue| pos(hue + 1));
    (hue != 0 || mark).then_some((hue, mark, next + 1))
}

impl Inline<'_, '_, '_> {
    /// The text from `start` to `end`, read into inlines under `parent` with stacks of its own.
    fn nested(&mut self, parent: u32, start: usize, end: usize) {
        let Some(text) = self.text.get(start..end) else {
            return;
        };
        let mut stacks = Stacks::new();
        Inline {
            doc: &mut *self.doc,
            refs: self.refs,
            notes: &mut *self.notes,
            stacks: &mut stacks,
            text,
            bytes: text.as_bytes(),
            base: self.base + start,
            edge: self.edge,
            parent,
            pos: 0,
            from: 0,
            runs: Runs::Unread,
            dollar_runs: Runs::Unread,
            no_single: usize::MAX,
            note_stop: 0,
            apart: false,
            marks: self.marks,
            pace: self.pace,
            widgets: self.widgets,
            depth: self.depth + 1,
            spans: None,
        }
        .run();
    }

    /// `[words]{.blue}`: the words in a hue of the palette, `.mark` behind them. Whether it was one.
    pub(super) fn color(&mut self) -> bool {
        let at = self.pos;
        if !self.widgets.is_some_and(|scope| scope.catalog.colors)
            || self.depth >= DEEPEST
            || self.bytes.get(at + 1) == Some(&b'!')
        {
            return false;
        }
        let next = match self.spans {
            Some(next) if next >= at => next,
            _ => (self.text.get(at..).and_then(|rest| rest.find("]{")))
                .map_or(usize::MAX, |found| at + found),
        };
        self.spans = Some(next);
        if next == usize::MAX {
            return false;
        }
        let Some(close) =
            bracket(self.bytes, at).filter(|close| self.bytes.get(close + 1) == Some(&b'{'))
        else {
            return false;
        };
        let Some((hue, mark, end)) = look(self.bytes, close + 1) else {
            return false;
        };
        self.flush(at);
        let node = self.push(Kind::Color { mark }, Span::default());
        self.doc.raw_mut(node).num = hue;
        self.nested(node, at + 1, close);
        self.moved(end);
        true
    }

    /// `{expression}` inside a component: its value. Anywhere else a `{` is a character.
    pub(super) fn value(&mut self) {
        let at = self.pos;
        let reach = self
            .bytes
            .get(..self.bytes.len().min(at + REACH))
            .unwrap_or_default();
        let close = closing_brace(reach, at);
        let source = close
            .and_then(|close| self.text.get(at + 1..close))
            .unwrap_or_default();
        let Some(close) =
            close.filter(|_| !source.trim().is_empty() && !source.starts_with(['#', '/', ':']))
        else {
            self.pos += 1;
            return;
        };
        self.flush(at);
        let span = self.span(at + 1, close);
        self.push(Kind::Value, span);
        self.moved(close + 1);
    }

    /// `<badge color=green>A2</badge>`: a component in a line, up to its own closing tag.
    pub(super) fn component(&mut self) -> bool {
        let at = self.pos;
        let Some(scope) = self.widgets.filter(|_| self.depth < DEEPEST) else {
            return false;
        };
        let rest = self.bytes.get(at..).unwrap_or_default();
        let Some(name) = opener(rest, scope.catalog.inlines) else {
            return false;
        };
        let Some((tag, alone)) = opening_tag(rest.get(..rest.len().min(REACH)).unwrap_or_default())
        else {
            return false;
        };
        let (mut inner, mut end) = (tag..tag, tag);
        if !alone {
            let close = Scan::new(name).line(rest);
            end = close.unwrap_or(rest.len());
            let text = self.text.get(at..at + end).unwrap_or_default();
            let closer = close.and_then(|_| {
                text.rmatch_indices("</")
                    .find(|(found, _)| text.get(found + 2..).is_some_and(|t| t.starts_with(name)))
            });
            inner = tag..closer.map_or(end, |(found, _)| found).max(tag);
        }
        self.flush(at);
        let node = self.push(Kind::Component, self.span(at, at + tag));
        self.doc.raw_mut(node).extra = self.span(at + 1, at + 1 + name.len());
        if !inner.is_empty() {
            self.nested(node, at + inner.start, at + inner.end);
        }
        self.moved(at + end);
        true
    }
}
