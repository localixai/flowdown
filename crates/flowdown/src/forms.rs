//! The forms of an agent's reply: a quote whose first line is a marker (`> [!STEPS]`) is a
//! callout, stages in order, variants side by side, figures, the case for and against, a folded
//! section or a list of sources. A form is asked for by its marker and never guessed; one with
//! nothing it can take stays the quote it was written as.

use crate::scan::{is_blank, trimmed};
use crate::tree::{Callout, Document, Kind, NONE, Span, pos};

/// Every form by its marker's name: what is read here, and what the prompt teaches (`prompt.rs`).
pub(crate) const FORMS: [(&str, Kind); 12] = [
    ("NOTE", Kind::Callout(Callout::Note)),
    ("TIP", Kind::Callout(Callout::Tip)),
    ("IMPORTANT", Kind::Callout(Callout::Important)),
    ("WARNING", Kind::Callout(Callout::Warning)),
    ("CAUTION", Kind::Callout(Callout::Caution)),
    ("STEPS", Kind::Steps),
    ("TABS", Kind::Tabs),
    ("STATS", Kind::Stats),
    ("PROS", Kind::Pros),
    ("CONS", Kind::Cons),
    ("DETAILS", Kind::Details),
    ("SOURCES", Kind::Sources),
];

/// The longest marker's name, `IMPORTANT`.
const LONGEST: usize = 9;

pub(crate) fn form(name: &str) -> Option<Kind> {
    FORMS
        .iter()
        .find(|(known, _)| known.eq_ignore_ascii_case(name))
        .map(|(_, kind)| *kind)
}

/// The kind of the block right after `from`.
fn after(doc: &Document<'_>, from: u32) -> Option<Kind> {
    let next = doc.raw(from).next;
    (next != NONE).then(|| doc.raw(next).kind)
}

/// Whether what the form takes is right after `from`: a list, or the heading of the first tab.
fn takes(doc: &Document<'_>, kind: Kind, from: u32) -> bool {
    if matches!(kind, Kind::Tabs) {
        matches!(after(doc, from), Some(Kind::Heading(_)))
    } else {
        matches!(after(doc, from), Some(Kind::List { .. }))
    }
}

/// The marker a quote's first paragraph starts with, read: the quote made the form it names, its
/// title the rest of the marker's line. `text` is the paragraph's, addressed from `base`; the tabs it
/// makes are added to `made`. Returns how much of the text the marker took.
pub(crate) fn marker(
    doc: &mut Document<'_>,
    quote: u32,
    paragraph: u32,
    text: &str,
    base: usize,
    made: &mut Vec<u32>,
) -> usize {
    let bytes = text.as_bytes();
    // Most quotes open with no marker, and a marker's name is short: neither is searched far.
    let name = bytes.strip_prefix(b"[!").unwrap_or_default();
    let mut within = name.iter().take(LONGEST + 1);
    let Some(close) = within.position(|byte| *byte == b']').map(|at| at + 2) else {
        return 0;
    };
    let Some(kind) = text.get(2..close).and_then(form) else {
        return 0;
    };
    let mut rest = bytes[close..].iter();
    let line = rest
        .position(|byte| *byte == b'\n')
        .map_or(text.len(), |at| close + at);
    let (start, end) = trimmed(bytes, close + 1, line);
    let callout = matches!(kind, Kind::Callout(_));
    // A callout's line with formatting on it is the first line of its text, not a title.
    let body = callout
        && bytes[start..end]
            .iter()
            .any(|byte| b"*_`[<~".contains(byte));
    let taken = if body {
        start
    } else {
        (line + 1).min(text.len())
    };
    let empty = bytes[taken..].iter().all(|byte| is_blank(*byte));
    if !callout && !matches!(kind, Kind::Details) {
        // The content is quoted with the marker, or follows the quote.
        let quoted = empty && takes(doc, kind, paragraph);
        let after = empty && doc.raw(paragraph).next == NONE && takes(doc, kind, quote);
        if !quoted && !after {
            return 0;
        }
        let next = doc.raw(if quoted { paragraph } else { quote }).next;
        if matches!(kind, Kind::Tabs) {
            tabs(doc, quote, next, quoted, made);
        } else if after {
            doc.unlink(next);
            doc.append(quote, next);
        }
    }
    let raw = doc.raw_mut(quote);
    raw.kind = kind;
    if !body {
        raw.extra = Span::new(pos(base + start), pos(base + end));
    }
    if empty {
        doc.unlink(paragraph);
    }
    taken
}

/// The text under `node` as it reads with no formatting, onto `out`.
fn plain(doc: &Document<'_>, node: u32, out: &mut String) {
    let mut child = doc.raw(node).first;
    while child != NONE {
        let raw = doc.raw(child);
        if matches!(raw.kind, Kind::Text | Kind::Code) {
            out.push_str(doc.text(raw.span));
        } else if matches!(raw.kind, Kind::SoftBreak | Kind::HardBreak) {
            out.push(' ');
        } else {
            plain(doc, child, out);
        }
        child = raw.next;
    }
}

/// The blocks from `next` on made the tabs of `node`: each heading of the first one's level opens a
/// tab, its first block until its label is read (`label`). `quoted` with the marker, they are the
/// node's children; else they follow it, up to a shallower heading, a rule (which only ends them) or
/// the end. A rule right before a heading of that level parts two tabs instead (models write one
/// between variants) and is dropped. The tabs are made as the marker is read, before the markers
/// after it are: one of those that stands in a tab then takes only what is in that tab.
fn tabs(doc: &mut Document<'_>, node: u32, mut next: u32, quoted: bool, made: &mut Vec<u32>) {
    let first = doc.raw(next).kind;
    let ends = |kind| match (first, kind) {
        (Kind::Heading(level), Kind::Heading(other)) => !quoted && other < level,
        // The tabs made so far stand after the blocks quoted with the marker.
        _ => matches!(kind, Kind::Tab),
    };
    let mut tab = NONE;
    while next != NONE && !ends(doc.raw(next).kind) {
        let block = next;
        let (kind, parts) = (doc.raw(block).kind, after(doc, block) == Some(first));
        next = doc.raw(block).next;
        doc.unlink(block);
        if !quoted && matches!(kind, Kind::Rule) {
            if parts {
                continue;
            }
            break;
        }
        if kind == first {
            tab = doc.push(node, Kind::Tab, Span::default());
            made.push(tab);
        }
        doc.append(tab, block);
    }
}

/// The heading each tab opens with made its label.
pub(crate) fn labels(doc: &mut Document<'_>, tabs: &[u32]) {
    let mut text = String::new();
    for tab in tabs {
        let heading = doc.raw(*tab).first;
        text.clear();
        plain(doc, heading, &mut text);
        doc.unlink(heading);
        let start = doc.src.len() + doc.own.len();
        doc.own.push_str(&text);
        doc.raw_mut(*tab).extra = Span::new(pos(start), pos(start + text.len()));
    }
}

#[cfg(test)]
#[path = "forms_tests.rs"]
mod tests;
