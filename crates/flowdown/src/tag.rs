//! HTML as CommonMark reads it inside a line: a tag, a comment, an instruction, a declaration,
//! a CDATA section. Nothing is checked beyond its shape.

use crate::scan::is_blank;

/// Where the first `pattern` in `text`, from `from` on, ends.
fn seek(text: &[u8], from: usize, pattern: &[u8]) -> Option<usize> {
    text.get(from..)?
        .windows(pattern.len())
        .position(|window| window == pattern)
        .map(|at| from + at + pattern.len())
}

fn blanks(text: &[u8], at: usize) -> usize {
    past(text, at, |byte| is_blank(*byte))
}

/// Past the bytes from `at` on that are `of` a kind.
fn past(text: &[u8], at: usize, of: impl Fn(&u8) -> bool) -> usize {
    let rest = text.get(at..).unwrap_or_default();
    at + rest.iter().take_while(|byte| of(byte)).count()
}

/// A tag's name from `at`: where it ends.
fn name(text: &[u8], at: usize) -> Option<usize> {
    if !text.get(at)?.is_ascii_alphabetic() {
        return None;
    }
    Some(past(text, at + 1, |byte| {
        byte.is_ascii_alphanumeric() || *byte == b'-'
    }))
}

/// An attribute's value from `at`: where it ends.
fn value(text: &[u8], at: usize) -> Option<usize> {
    let first = *text.get(at)?;
    if first == b'"' || first == b'\'' {
        let close = text.get(at + 1..)?.iter().position(|byte| *byte == first)?;
        return Some(at + close + 2);
    }
    let end = past(text, at, |byte| {
        !is_blank(*byte) && !matches!(byte, b'"' | b'\'' | b'=' | b'<' | b'>' | b'`')
    });
    (end > at).then_some(end)
}

/// The attributes from `at`, each after whitespace: where the last one ends.
fn attributes(text: &[u8], mut at: usize) -> usize {
    loop {
        let start = blanks(text, at);
        let named = text
            .get(start)
            .is_some_and(|byte| byte.is_ascii_alphabetic() || matches!(byte, b'_' | b':'));
        if start == at || !named {
            return at;
        }
        let mut end = past(text, start + 1, |byte| {
            byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'.' | b':' | b'-')
        });
        let equals = blanks(text, end);
        if text.get(equals) == Some(&b'=') {
            match value(text, blanks(text, equals + 1)) {
                Some(after) => end = after,
                None => return at,
            }
        }
        at = end;
    }
}

/// The open or closing tag that starts at `text[at]` (a `<`): where it ends.
pub(crate) fn tag(text: &[u8], at: usize) -> Option<usize> {
    let closing = text.get(at + 1) == Some(&b'/');
    let mut end = name(text, at + 1 + usize::from(closing))?;
    if !closing {
        end = attributes(text, end);
    }
    end = blanks(text, end);
    if !closing && text.get(end) == Some(&b'/') {
        end += 1;
    }
    (text.get(end) == Some(&b'>')).then_some(end + 1)
}

/// The HTML that starts at `text[at]` (a `<`): where it ends.
pub(crate) fn html(text: &[u8], at: usize) -> Option<usize> {
    let rest = text.get(at + 1..)?;
    for whole in [&b"!-->"[..], b"!--->"] {
        if rest.starts_with(whole) {
            return Some(at + 1 + whole.len());
        }
    }
    let ends = [
        (&b"!--"[..], &b"-->"[..]),
        (b"?", b"?>"),
        (b"![CDATA[", b"]]>"),
    ];
    for (open, close) in ends {
        if rest.starts_with(open) {
            return seek(text, at + 1 + open.len(), close);
        }
    }
    if rest.starts_with(b"!") && rest.get(1).is_some_and(u8::is_ascii_alphabetic) {
        return seek(text, at + 2, b">");
    }
    tag(text, at)
}

#[cfg(test)]
#[path = "tag_tests.rs"]
mod tests;
