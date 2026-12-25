//! What the parser asks of a byte or a character: its class, as CommonMark names them.

use crate::tree::at;

/// Unicode's punctuation past ASCII (general categories P and S), as sorted ranges: first and
/// last code point, three bytes each. The npm package writes it (`bun run crate-tables`) from the
/// test its own parser makes, `\p{P}` and `\p{S}`, so both delimit emphasis alike.
const PUNCT: &[u8] = include_bytes!("../data/punct.bin");

pub(crate) const fn is_space(byte: u8) -> bool {
    byte == b' ' || byte == b'\t'
}

/// A space, a tab or a line ending.
pub(crate) const fn is_blank(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\n' | b'\r' | 0x0b | 0x0c)
}

pub(crate) const fn is_ascii_punct(byte: u8) -> bool {
    byte.is_ascii_punctuation()
}

fn point(at: usize) -> u32 {
    PUNCT.get(at..at + 3).map_or(u32::MAX, |b| {
        u32::from(b[0]) << 16 | u32::from(b[1]) << 8 | u32::from(b[2])
    })
}

pub(crate) fn is_punct(ch: char) -> bool {
    if ch.is_ascii() {
        return ch.is_ascii_punctuation();
    }
    let code = u32::from(ch);
    let (mut low, mut high) = (0, PUNCT.len() / 6);
    while low < high {
        let mid = usize::midpoint(low, high);
        if code < point(mid * 6) {
            high = mid;
        } else if code > point(mid * 6 + 3) {
            low = mid + 1;
        } else {
            return true;
        }
    }
    false
}

/// Unicode whitespace, as CommonMark has it: a space separator, a tab or a line ending.
pub(crate) fn is_whitespace(ch: char) -> bool {
    matches!(ch, '\t' | '\n' | '\x0c' | '\r') || (ch.is_whitespace() && !ch.is_control())
}

/// Whether `ch` is a full-width or CJK punctuation mark, the full-width space, or one from `—` to
/// `…`, the curly quotes among them, which Chinese and Japanese write too: a sentence there goes on
/// with one right after an address. The npm package's `reBareLink` has the same marks.
pub(crate) const fn is_wide_mark(ch: char) -> bool {
    matches!(ch, '\u{2014}'..='\u{2026}' | '\u{3000}'..='\u{3003}'
        | '\u{3008}'..='\u{3011}' | '\u{3014}'..='\u{301f}' | '\u{ff01}'..='\u{ff0f}'
        | '\u{ff1a}'..='\u{ff20}' | '\u{ff3b}'..='\u{ff40}' | '\u{ff5b}'..='\u{ff65}')
}

/// The character that ends right before `at`.
pub(crate) fn char_before(text: &[u8], at: usize) -> Option<char> {
    let mut start = at.checked_sub(1)?;
    while start > 0 && text[start] & 0xc0 == 0x80 {
        start -= 1;
    }
    char_at(text, start)
}

/// The character that starts at `at`.
pub(crate) fn char_at(text: &[u8], at: usize) -> Option<char> {
    let first = *text.get(at)?;
    if first < 0x80 {
        return Some(char::from(first));
    }
    let len = match first {
        0xc0..=0xdf => 2,
        0xe0..=0xef => 3,
        _ => 4,
    };
    str::from_utf8(text.get(at..(at + len).min(text.len()))?)
        .ok()?
        .chars()
        .next()
}

/// `text` without the spaces, tabs and line endings at its two ends: where it starts and ends.
pub(crate) fn trimmed(text: &[u8], mut start: usize, mut end: usize) -> (usize, usize) {
    while start < end && is_blank(text[start]) {
        start += 1;
    }
    while end > start && is_blank(text[end - 1]) {
        end -= 1;
    }
    (start, end)
}

/// Whether `outer`, a letter of Chinese, Japanese or Korean, parts a phrase as a space does where the
/// phrase begins or ends with the mark `inner`: these languages put no space around a bold phrase.
/// Not at a mark of `never`: one no phrase begins with (`CLOSING`), or none ends with (`OPENING`).
pub(crate) fn is_unspaced(outer: char, inner: char, never: &str) -> bool {
    matches!(outer, '\u{1100}'..='\u{11ff}' | '\u{3005}'..='\u{9fff}' | '\u{ac00}'..='\u{d7ff}'
        | '\u{f900}'..='\u{faff}' | '\u{ff66}'..='\u{ffdc}' | '\u{20000}'..='\u{3ffff}')
        && !never.contains(inner)
}
/// Closing brackets, quotes and marks of a sentence, and opening ones: the npm package's
/// `flanking.ts` has the same.
pub(crate) const CLOSING: &str = ")]},:;!?’”»…、。，．：；！？）］｝〉》」』】〕〗〙〛｠｣";
pub(crate) const OPENING: &str = "([{‘“«（［｛〈《「『【〔〖〘〚｟｢";

const ONES: u64 = 0x0101_0101_0101_0101;
const TOPS: u64 = ONES << 7;

/// The first byte of `text`, from `from` on, that `is` what is looked for: 32 bytes at a look.
/// `marks` sets the top bit of every byte of a word that may be one, and of none before the
/// first that is; `is` then says which are.
#[inline(always)]
fn first(
    text: &[u8],
    from: usize,
    marks: impl Fn(u64) -> u64,
    is: impl Fn(u8) -> bool,
) -> Option<usize> {
    let rest = text.get(from..)?;
    let marked = |word: &[u8; 8]| marks(u64::from_le_bytes(*word));
    let among = |mut marks: u64, base: usize| {
        while marks != 0 {
            let here = base + at(marks.trailing_zeros() / 8);
            if is(text[here]) {
                return Some(here);
            }
            marks &= marks - 1;
        }
        None
    };
    let (blocks, tail) = rest.as_chunks::<32>();
    let mut done = from;
    for block in blocks {
        let (words, _) = block.as_chunks::<8>();
        let marks = [
            marked(&words[0]),
            marked(&words[1]),
            marked(&words[2]),
            marked(&words[3]),
        ];
        if marks[0] | marks[1] | marks[2] | marks[3] != 0 {
            for (index, marks) in marks.into_iter().enumerate() {
                if let Some(found) = among(marks, done + index * 8) {
                    return Some(found);
                }
            }
        }
        done += 32;
    }
    let (words, tail) = tail.as_chunks::<8>();
    for word in words {
        if let Some(found) = among(marked(word), done) {
            return Some(found);
        }
        done += 8;
    }
    Some(done + tail.iter().position(|byte| is(*byte))?)
}

/// Where `byte` is in `text`, from `from` on.
pub(crate) fn find(text: &[u8], from: usize, byte: u8) -> Option<usize> {
    let wanted = ONES * u64::from(byte);
    // A byte of `differs` is zero where the text has `byte`; the trick marks a zero byte.
    let marks = |word: u64| {
        let differs = word ^ wanted;
        differs.wrapping_sub(ONES) & !differs & TOPS
    };
    first(text, from, marks, |other| other == byte)
}

/// Where the line that holds `text[from]` ends: at its `\n` or `\r`, in one pass for the two.
pub(crate) fn line_end(text: &[u8], from: usize) -> Option<usize> {
    // Marks every byte below 0x0e: the two line endings, and the tab and its like beside them.
    let marks = |word: u64| word.wrapping_sub(ONES * 0x0e) & !word & TOPS;
    first(text, from, marks, |byte| matches!(byte, b'\n' | b'\r'))
}

/// Where that line ends, and where `byte` first is on it: the two in one pass, for a line that
/// would be looked through for `byte` anyway.
pub(crate) fn line_end_and(text: &[u8], from: usize, byte: u8) -> (Option<usize>, Option<usize>) {
    let wanted = ONES * u64::from(byte);
    let marks = |word: u64| {
        let differs = word ^ wanted;
        (word.wrapping_sub(ONES * 0x0e) & !word | differs.wrapping_sub(ONES) & !differs) & TOPS
    };
    let is = |other: u8| matches!(other, b'\n' | b'\r') || other == byte;
    match first(text, from, marks, is) {
        Some(at) if text[at] == byte => (line_end(text, at + 1), Some(at)),
        end => (end, None),
    }
}

/// What the inline pass reads beyond CommonMark, so the bytes it stops at.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Marks {
    CommonMark,
    /// GitHub's extensions: a strikethrough's `~`, and a `:` and a `w` that may start a bare
    /// address.
    Github,
    /// GitHub's extensions and a formula's `$`.
    Math,
    /// And a value's `{`, inside a component.
    Widgets,
}

/// The bytes the inline pass stops at: those that can mean something there.
const fn stops(marks: &[u8]) -> [bool; 256] {
    let mut table = [false; 256];
    let mut at = 0;
    while at < marks.len() {
        table[marks[at] as usize] = true;
        at += 1;
    }
    table
}

const PLAIN: [bool; 256] = stops(b"\n\\`*_[]!<&");
const GITHUB: [bool; 256] = stops(b"\n\\`*_[]!<&~:w");
const MATH: [bool; 256] = stops(b"\n\\`*_[]!<&~:w$");
const WIDGETS: [bool; 256] = stops(b"\n\\`*_[]!<&~:w${");

/// Whether what stands after a stop lets it mean anything there: a `w` starts `www.`, a colon ends a
/// scheme before `//`, a `!` opens an image before its `[`. Every other stop is asked by its reader.
#[inline(always)]
fn means(text: &[u8], stop: usize) -> bool {
    let wants = match text[stop] {
        b'w' => b'w',
        b':' => b'/',
        b'!' => b'[',
        _ => return true,
    };
    text.get(stop + 1) == Some(&wants)
}

/// Where the inline pass stops next, from `from` on: at a byte that can mean something.
pub(crate) fn stop(text: &[u8], from: usize, marks: Marks) -> Option<usize> {
    let (table, gfm) = match marks {
        Marks::CommonMark => (&PLAIN, false),
        Marks::Github => (&GITHUB, true),
        Marks::Math => (&MATH, true),
        Marks::Widgets => (&WIDGETS, true),
    };
    let stops = |place: usize| table[usize::from(text[place])] && means(text, place);
    let mut place = from;
    // Sixteen bytes compared with every stop at once, with no branch among them, which the compiler
    // turns into a few comparisons of the whole sixteen; a byte that may be a stop leaves a one in
    // its place. A `$` is taken for one with the `&` it differs from by a bit, whatever is read. A
    // value's `{` is not among the compared: the text inside a component is read a byte at a time.
    let may = |byte: u8| {
        let plain = (byte < 0x0e)
            | (byte.wrapping_sub(0x5b) < 6)
            | (byte == b'!')
            | ((byte | 0x02) == b'&')
            | (byte == b'*')
            | (byte == b'<');
        plain | (gfm & ((byte == b':') | (byte == b'w') | (byte == b'~')))
    };
    if marks != Marks::Widgets {
        while let Some(chunk) = text.get(place..).and_then(<[u8]>::first_chunk::<16>) {
            let mut found = u128::from_le_bytes(chunk.map(|byte| u8::from(may(byte))));
            while found != 0 {
                let here = place + at(found.trailing_zeros() / 8);
                if stops(here) {
                    return Some(here);
                }
                found &= found - 1;
            }
            place += 16;
        }
    }
    (place..text.len()).find(|place| stops(*place))
}

#[cfg(test)]
#[path = "scan_tests.rs"]
mod tests;
