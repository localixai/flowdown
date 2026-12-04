//! An expression's tokens, as the npm package reads them: numbers, names, quoted texts with
//! JavaScript's escapes, template strings with the source of each `${…}` kept to be read later,
//! and operators, the longest first.

use crate::expr::Mistake;
use crate::text::is_space;

/// A token.
#[derive(Debug, PartialEq)]
pub(crate) enum Token {
    Num(String),
    Id(String),
    Str(String),
    /// A template: its texts and, between them, the sources of its `${…}`.
    Tpl(Vec<TplPart>),
    Op(String),
}

#[derive(Debug, PartialEq)]
pub(crate) enum TplPart {
    Text(String),
    Source(String),
}

/// Operators of more than one character, the longest first where one starts another.
const PUNCT: [&str; 12] = [
    "===", "!==", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "...",
];

/// A name's first character: a letter, `_`, `$`, or any from U+00C0 on.
const fn starts_name(c: char) -> bool {
    c.is_ascii_alphabetic() || c == '_' || c == '$' || c >= '\u{c0}'
}

const fn continues_name(c: char) -> bool {
    starts_name(c) || c.is_ascii_digit()
}

/// The tokens of `src`.
pub(crate) fn tokens(src: &str) -> Result<Vec<Token>, Mistake> {
    let chars: Vec<char> = src.chars().collect();
    let mut out = vec![];
    let mut i = 0;
    while let Some(&c) = chars.get(i) {
        if is_space(c) {
            i += 1;
        } else if c.is_ascii_digit()
            || (c == '.' && chars.get(i + 1).is_some_and(char::is_ascii_digit))
        {
            let end = number_end(&chars, i);
            out.push(Token::Num(
                chars.get(i..end).unwrap_or(&[]).iter().collect(),
            ));
            i = end;
        } else if starts_name(c) {
            let end = (i..chars.len()).find(|&j| !chars.get(j).is_some_and(|&c| continues_name(c)));
            let end = end.unwrap_or(chars.len());
            out.push(Token::Id(chars.get(i..end).unwrap_or(&[]).iter().collect()));
            i = end;
        } else if c == '"' || c == '\'' {
            let (text, next) = quoted(&chars, i + 1, c)?;
            out.push(Token::Str(text));
            i = next;
        } else if c == '`' {
            let (parts, next) = template(&chars, i + 1)?;
            out.push(Token::Tpl(parts));
            i = next;
        } else {
            let rest: String = chars
                .get(i..(i + 3).min(chars.len()))
                .unwrap_or(&[])
                .iter()
                .collect();
            let op = PUNCT
                .iter()
                .find(|op| rest.starts_with(**op))
                .map_or_else(|| c.to_string(), |op| (*op).to_owned());
            i += op.chars().count();
            out.push(Token::Op(op));
        }
    }
    Ok(out)
}

/// Where a number that starts at `i` ends: `\d+\.?\d*` or `\.\d+`, then an exponent.
fn number_end(chars: &[char], mut i: usize) -> usize {
    let digit = |at: usize| chars.get(at).is_some_and(char::is_ascii_digit);
    if chars.get(i) == Some(&'.') {
        i += 1;
        while digit(i) {
            i += 1;
        }
    } else {
        while digit(i) {
            i += 1;
        }
        if chars.get(i) == Some(&'.') {
            i += 1;
            while digit(i) {
                i += 1;
            }
        }
    }
    if matches!(chars.get(i), Some('e' | 'E')) {
        let sign = usize::from(matches!(chars.get(i + 1), Some('+' | '-')));
        if digit(i + 1 + sign) {
            i += 1 + sign;
            while digit(i) {
                i += 1;
            }
        }
    }
    i
}

/// A quoted text from `i` to its closing `quote`, and where reading goes on.
fn quoted(chars: &[char], mut i: usize, quote: char) -> Result<(String, usize), Mistake> {
    let mut text = String::new();
    loop {
        match chars.get(i) {
            None => return Err(Mistake),
            Some(&c) if c == quote => return Ok((text, i + 1)),
            Some('\\') => i = escaped(chars, i, &mut text),
            Some(&c) => {
                text.push(c);
                i += 1;
            }
        }
    }
}

/// A template from `i` to its closing backtick: its texts and its `${…}` sources.
fn template(chars: &[char], mut i: usize) -> Result<(Vec<TplPart>, usize), Mistake> {
    let mut parts = vec![];
    let mut text = String::new();
    loop {
        match chars.get(i) {
            None => return Err(Mistake),
            Some('`') => {
                parts.push(TplPart::Text(text));
                return Ok((parts, i + 1));
            }
            Some('\\') => i = escaped(chars, i, &mut text),
            Some('$') if chars.get(i + 1) == Some(&'{') => {
                let mut depth = 1;
                let mut k = i + 2;
                while depth > 0 {
                    match chars.get(k) {
                        None => break,
                        Some('{') => depth += 1,
                        Some('}') => depth -= 1,
                        Some(_) => {}
                    }
                    k += 1;
                }
                let inner = chars
                    .get(i + 2..k.saturating_sub(1).max(i + 2))
                    .unwrap_or(&[]);
                parts.push(TplPart::Text(std::mem::take(&mut text)));
                parts.push(TplPart::Source(inner.iter().collect()));
                i = k;
            }
            Some(&c) => {
                text.push(c);
                i += 1;
            }
        }
    }
}

/// The character a backslash at `at` writes, as JavaScript reads it, added to `text`; where
/// reading goes on. A pair of `😀` escapes is one character; half of one is U+FFFD.
fn escaped(chars: &[char], at: usize, text: &mut String) -> usize {
    let hex = |from: usize, count: usize| -> Option<u32> {
        let digits: String = chars.get(from..from + count)?.iter().collect();
        u32::from_str_radix(&digits, 16).ok()
    };
    match chars.get(at + 1) {
        None => at + 2,
        Some('u') => {
            if chars.get(at + 2) == Some(&'{') {
                let close =
                    (at + 3..(at + 10).min(chars.len())).find(|&j| chars.get(j) == Some(&'}'));
                if let Some(close) = close.filter(|&j| j > at + 3)
                    && let Some(code) = hex(at + 3, close - at - 3).filter(|c| *c <= 0x10_ffff)
                {
                    text.push(char::from_u32(code).unwrap_or('\u{fffd}'));
                    return close + 1;
                }
            } else if let Some(code) = hex(at + 2, 4) {
                return unit(chars, at + 6, code, text, &hex);
            }
            text.push('u');
            at + 2
        }
        Some('x') => match hex(at + 2, 2) {
            Some(code) => {
                text.push(char::from_u32(code).unwrap_or('\u{fffd}'));
                at + 4
            }
            None => {
                text.push('x');
                at + 2
            }
        },
        Some(&c) => {
            text.push(match c {
                'n' => '\n',
                't' => '\t',
                'r' => '\r',
                'b' => '\u{8}',
                'f' => '\u{c}',
                'v' => '\u{b}',
                '0' => '\0',
                c => c,
            });
            at + 2
        }
    }
}

/// A `\uXXXX` unit: a character, the first half of a pair the next escape ends, or U+FFFD.
fn unit(
    chars: &[char],
    next: usize,
    code: u32,
    text: &mut String,
    hex: &dyn Fn(usize, usize) -> Option<u32>,
) -> usize {
    if (0xd800..0xdc00).contains(&code)
        && chars.get(next) == Some(&'\\')
        && chars.get(next + 1) == Some(&'u')
        && let Some(low) = hex(next + 2, 4).filter(|low| (0xdc00..0xe000).contains(low))
    {
        let joined = 0x1_0000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        text.push(char::from_u32(joined).unwrap_or('\u{fffd}'));
        return next + 6;
    }
    text.push(char::from_u32(code).unwrap_or('\u{fffd}'));
    next
}
