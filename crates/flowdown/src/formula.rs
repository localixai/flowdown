//! A formula in LaTeX's own brackets: `\(…\)` in a line, `\[…\]` on lines of its own. Both are also
//! how Markdown writes a bracket that is only text, so what they hold must look like a formula.

use crate::scan::find;

/// Where the backslash of the `\)` or `\]` (`close`) that ends a formula written from `from` is;
/// none when another formula opens before it, so many `\(` in a row cost one reading.
pub(crate) fn bracket_end(text: &[u8], from: usize, close: u8) -> Option<usize> {
    let open = if close == b')' { b'(' } else { b'[' };
    let mut at = from;
    loop {
        at = find(text, at, b'\\')?;
        match text.get(at + 1) {
            Some(next) if *next == close => return Some(at),
            Some(next) if *next == open => return None,
            _ => at += 2,
        }
    }
}

/// Whether `tex` is a formula: no code, no `**` and no two words side by side past its commands and
/// braces (the first of three letters, so `dx dy` is none), and a sign only math writes, or, in a line, no word at all.
pub(crate) fn looks(tex: &str, display: bool, alone: bool) -> bool {
    let (mut sign, mut some, mut wordy, mut braced) = (false, false, false, false);
    // The letters of the word being read, and whether a word of three stands right before it.
    let (mut letters, mut after) = (0, false);
    let mut chars = tex.chars().peekable();
    while let Some(ch) = chars.next() {
        let ch = match ch {
            '\\' if chars.peek().is_some_and(char::is_ascii_alphabetic) => {
                while chars.next_if(char::is_ascii_alphabetic).is_some() {}
                sign = true;
                '0'
            }
            '\\' => {
                chars.next();
                ' '
            }
            _ => ch,
        };
        sign |= "=^_{}<>+".contains(ch);
        some |= !ch.is_whitespace();
        if braced || ch == '{' {
            braced = ch != '}';
            (letters, after) = (0, false);
        } else if ch.is_alphabetic() {
            letters += 1;
            wordy |= letters == 2;
            if after && letters == 2 {
                return false;
            }
        } else if ch == '`' || (ch == '*' && chars.peek() == Some(&'*')) {
            return false;
        } else {
            let gap = ch.is_whitespace() || ".,;:".contains(ch);
            after = gap && (letters > 2 || (letters == 0 && after));
            letters = 0;
        }
    }
    (alone && !tex.is_empty()) || (some && (sign || !(display || wordy)))
}

/// The formula that the `\[` at `at` opens, and where it ends; none when it is text. The `\]` ends
/// a line, and every line up to it stands where the first one does, past as much of a prefix as
/// `prefix`, inside the same quotes and items; none is blank or may open a quote, a fence
/// or HTML.
pub(crate) fn display(text: &str, prefix: &str, at: usize) -> Option<(String, usize)> {
    let end = bracket_end(text.as_bytes(), at + 2, b']')?;
    let mut rest = text.as_bytes()[end + 2..].iter();
    if !matches!(
        rest.find(|b| !matches!(b, b' ' | b'\t')),
        None | Some(b'\n' | b'\r')
    ) {
        return None;
    }
    // What each line starts with: the marks of the quotes, and an item's as the spaces under it.
    let kept = |ch: char| if ch == '>' || ch == '\t' { ch } else { ' ' };
    let holder: String = prefix.chars().map(kept).collect();
    let mut lines = text.get(at + 2..end + 2)?.split('\n');
    let first = lines.next()?;
    let mut tex = first.to_owned();
    for line in lines {
        let own = line.strip_prefix(holder.as_str())?;
        let start = own.trim_start();
        let tag = |b: &u8| b.is_ascii_alphabetic() || b"!?/".contains(b);
        let html = start.starts_with('<') && start.as_bytes().get(1).is_some_and(tag);
        let opens = ["```", "~~~", ">"]
            .iter()
            .any(|mark| start.starts_with(mark));
        if html || opens || start.is_empty() {
            return None;
        }
        tex.push('\n');
        tex.push_str(own.trim_end_matches('\r'));
    }
    let tex = tex.get(..tex.len() - 2)?.trim();
    looks(tex, true, first.trim().is_empty()).then(|| (tex.to_owned(), end + 2))
}

#[cfg(test)]
#[path = "formula_tests.rs"]
mod tests;
