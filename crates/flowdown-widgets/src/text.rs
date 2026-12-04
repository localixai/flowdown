//! Text as JavaScript counts it: in UTF-16 code units, so that `"a😀b".length` is 4 and a slice
//! cuts where a page's would. A unit that is half of a pair, cut apart, is written as U+FFFD: a
//! Rust string holds no half character.

use crate::number::{count, index};

/// Whether `c` is a space as JavaScript's `\s` and `trim` read it.
pub(crate) const fn is_space(c: char) -> bool {
    matches!(
        c,
        '\t' | '\n' | '\u{b}' | '\u{c}' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202f}'
                | '\u{205f}'
                | '\u{3000}'
                | '\u{feff}'
    )
}

/// The length of `text` in UTF-16 units.
pub(crate) fn len16(text: &str) -> usize {
    // A byte or more for each unit: a text short in bytes is short in units.
    if text.is_ascii() {
        return text.len();
    }
    text.chars().map(char::len_utf16).sum()
}

/// The units of `text` from `start` to `end`.
pub(crate) fn units(text: &str, start: usize, end: usize) -> String {
    if text.is_ascii() {
        return text.get(start..end.max(start)).unwrap_or("").to_owned();
    }
    let all: Vec<u16> = text.encode_utf16().collect();
    let part = all.get(start..end.max(start)).unwrap_or(&[]);
    String::from_utf16_lossy(part)
}

/// Where JavaScript's `slice(start, end)` cuts a sequence of `length`: a negative place counts
/// from the end, a fraction is cut off, and both are held to the sequence.
pub(crate) fn bounds(length: usize, start: f64, end: Option<f64>) -> (usize, usize) {
    let total = count(length);
    let place = |x: f64| {
        let x = if x.is_nan() { 0.0 } else { x.trunc() };
        let x = if x < 0.0 {
            (total + x).max(0.0)
        } else {
            x.min(total)
        };
        index(x).unwrap_or(0)
    };
    let from = place(start);
    let to = end.map_or(length, place);
    (from, to.max(from))
}

/// `text.slice(start, end)`.
pub(crate) fn slice(text: &str, start: f64, end: Option<f64>) -> String {
    let (from, to) = bounds(len16(text), start, end);
    units(text, from, to)
}

/// The unit at `at`, as `text[at]` reads it.
pub(crate) fn unit_at(text: &str, at: usize) -> Option<String> {
    (at < len16(text)).then(|| units(text, at, at + 1))
}

/// `text.split(by)`: by each unit when `by` is empty.
pub(crate) fn split(text: &str, by: &str) -> Vec<String> {
    if by.is_empty() {
        let all: Vec<u16> = text.encode_utf16().collect();
        return all
            .iter()
            .map(|unit| String::from_utf16_lossy(std::slice::from_ref(unit)))
            .collect();
    }
    text.split(by).map(str::to_owned).collect()
}

/// `text.trim()`.
pub(crate) fn trim(text: &str) -> &str {
    text.trim_matches(is_space)
}

/// `a < b` between texts: by UTF-16 units, as JavaScript compares them.
pub(crate) fn order(a: &str, b: &str) -> std::cmp::Ordering {
    if a.is_ascii() && b.is_ascii() {
        return a.cmp(b);
    }
    a.encode_utf16().cmp(b.encode_utf16())
}

/// `text.padStart(width, fill)`: `fill` repeated before `text` until it is `width` units long.
pub(crate) fn pad_start(text: &str, width: usize, fill: &str) -> String {
    let have = len16(text);
    if width <= have || fill.is_empty() {
        return text.to_owned();
    }
    let need = width - have;
    let fill16: Vec<u16> = fill.encode_utf16().collect();
    let pad: Vec<u16> = fill16.iter().copied().cycle().take(need).collect();
    format!("{}{text}", String::from_utf16_lossy(&pad))
}

#[cfg(test)]
#[path = "text_tests.rs"]
mod tests;
