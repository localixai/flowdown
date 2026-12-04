//! The text of components and of blocks of logic: how far a component reaches (its tags of its
//! own name counted, quotes and expressions skipped, a fenced code block it holds read as code),
//! where its opening tag ends, and the lines that open, part and close a block of logic.

use crate::scan::is_space;

/// The deepest a component holds components of its own name: past it, the tags are text.
const DEEPEST: u8 = 32;

/// flowdown's primitives that hold nothing: each ends where its tag ends, `/>` or not, so one a
/// model leaves unclosed never takes the text after it.
const EMPTY: &str = "state let divider metric progress chart slider input switch textarea";

/// How far a component has been read, line by line.
#[derive(Clone, Copy, Default)]
pub(crate) struct Scan<'n> {
    name: &'n str,
    /// How many of its tags are open.
    pub(crate) depth: u8,
    /// 0 outside a tag, 1 in an opening tag, 2 in a closing one.
    tag: u8,
    braces: u32,
    quote: u8,
    /// The last byte of the tag read so far that is no blank: `/` before `>` closes it.
    last: u8,
    /// The fence of a code block it holds, while in it, and its length.
    fence: u8,
    fence_len: usize,
    /// Whether it holds nothing (`EMPTY`): it ends where its tag ends.
    pub(crate) empty: bool,
}

/// Whether `text` holds `name` at `at`, a tag's name ending after it.
fn named(text: &[u8], at: usize, name: &str) -> bool {
    let ends =
        |byte: Option<&u8>| byte.is_none_or(|b| b.is_ascii_whitespace() || b"/>".contains(b));
    text.get(at..)
        .is_some_and(|rest| rest.starts_with(name.as_bytes()))
        && ends(text.get(at + name.len()))
}

impl<'n> Scan<'n> {
    pub(crate) fn new(name: &'n str) -> Self {
        Self {
            name,
            empty: EMPTY.split(' ').any(|empty| empty == name),
            ..Self::default()
        }
    }

    /// Whether `line` is code of a fenced block the component holds, its fences included: a
    /// `<card>` in a code block opens no card. A tag still being written is no code.
    pub(crate) fn in_fence(&mut self, line: &[u8]) -> bool {
        if self.tag != 0 {
            return false;
        }
        let text = line.trim_ascii_start();
        let mark = text
            .first()
            .copied()
            .filter(|mark| matches!(mark, b'`' | b'~'));
        let run = mark.map_or(0, |mark| text.iter().take_while(|b| **b == mark).count());
        let rest = text.get(run..).unwrap_or_default();
        if self.fence != 0 {
            if mark == Some(self.fence) && run >= self.fence_len && rest.trim_ascii().is_empty() {
                self.fence = 0;
            }
            return true;
        }
        let Some(mark) = mark.filter(|_| run >= 3) else {
            return false;
        };
        if mark == b'`' && rest.contains(&b'`') {
            return false;
        }
        (self.fence, self.fence_len) = (mark, run);
        true
    }

    /// One line of a component read: where its outermost tag closed on it (after the `>`).
    pub(crate) fn line(&mut self, line: &[u8]) -> Option<usize> {
        let mut at = 0;
        while let Some(&byte) = line.get(at) {
            at += 1;
            if self.tag == 0 {
                if byte == b'<' && named(line, at, self.name) {
                    // `<let name = expression />` ends at its `/>`, or with its line before that.
                    let assigned = self.empty && self.name == "let";
                    if let Some((end, _)) = assigned.then(|| assignment(line, at - 1)).flatten() {
                        return Some(end);
                    }
                    (self.tag, self.last) = (1, 0);
                    at += self.name.len();
                } else if byte == b'<'
                    && line.get(at) == Some(&b'/')
                    && named(line, at + 1, self.name)
                {
                    self.tag = 2;
                    at += self.name.len() + 1;
                }
                continue;
            }
            if self.quote != 0 {
                if byte == self.quote {
                    self.quote = 0;
                }
                continue;
            }
            match byte {
                b'"' | b'\'' if self.braces == 0 => self.quote = byte,
                b'{' => self.braces = self.braces.saturating_add(1),
                b'}' => self.braces = self.braces.saturating_sub(1),
                b'>' if self.braces == 0 => {
                    if self.tag == 2 {
                        self.depth = self.depth.saturating_sub(1);
                    } else if self.last != b'/' {
                        self.depth = (self.depth + 1).min(DEEPEST);
                    }
                    self.tag = 0;
                    if self.depth == 0 {
                        return Some(at);
                    }
                    continue;
                }
                _ => {}
            }
            if !matches!(byte, b' ' | b'\t') {
                self.last = byte;
            }
        }
        // What holds nothing, its tag written without `/>`, ends with the line its tag ends on.
        (self.empty && self.tag == 0 && self.depth > 0).then_some(line.len())
    }
}

/// A tag read as an assignment: where it ends and, once its `/>` came, its name and expression.
pub(crate) type Assignment<'t> = (usize, Option<(&'t [u8], &'t [u8])>);

/// `<let name = expression />` at `from`: a `let`, whose value is an expression by nature, written
/// as a model writes an assignment; any `<let name = …` but the taught `<let name={…}`. Its
/// expression is the text after the `=` up to the first `/>` outside quotes on the tag's line, one
/// pair of braces around the whole taken off. Where the tag ends (after the `/>`, or the line's end
/// while that has not come) and, once the `/>` came, the name and the expression.
pub(crate) fn assignment(text: &[u8], from: usize) -> Option<Assignment<'_>> {
    let blanks = |at: usize| at + text.iter().skip(at).take_while(|b| is_space(**b)).count();
    let (tag, first) = (blanks(from), blanks(blanks(from) + 4));
    let word = |b: &&u8| b.is_ascii_alphanumeric() || b"_$".contains(*b);
    let last = first + text.get(first..)?.iter().take_while(word).count();
    let (equals, value) = (blanks(last), blanks(blanks(last) + 1));
    // A name: after a blank, of word characters, not starting with a digit.
    let named = last > first && first > tag + 4 && !text.get(first).is_some_and(u8::is_ascii_digit);
    // Not the taught `name={…}`, read as any tag is.
    let taught = value == last + 1 && text.get(value) == Some(&b'{');
    text.get(tag..tag + 4).filter(|word| *word == b"<let")?;
    text.get(equals).filter(|byte| **byte == b'=')?;
    (named && !taught).then_some(())?;
    let line = text.iter().skip(value).position(|b| *b == b'\n');
    let (stop, mut at) = (line.map_or(text.len(), |n| value + n), value);
    while let Some(&byte) = text.get(at).filter(|_| at < stop) {
        if b"\"'`".contains(&byte) {
            let close = text.get(at + 1..stop)?.iter().position(|b| *b == byte);
            at = close.map_or(stop, |close| at + close + 1);
        } else if byte == b'/' && text.get(at + 1) == Some(&b'>') {
            let expr = text.get(value..at)?.trim_ascii();
            let braced =
                expr.first() == Some(&b'{') && closing_brace(expr, 0) == Some(expr.len() - 1);
            let inner = expr.get(1..expr.len().max(1) - 1).filter(|_| braced);
            let expr = inner.map_or(expr, <[u8]>::trim_ascii);
            return Some((at + 2, Some((text.get(first..last)?, expr))));
        }
        at += 1;
    }
    Some((stop, None))
}

/// The name a text opens a component of `names` with, when it starts with one's tag.
pub(crate) fn opener<'w>(text: &[u8], names: &[&'w str]) -> Option<&'w str> {
    let name = text.strip_prefix(b"<")?;
    let len = name
        .iter()
        .take_while(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || **b == b'-')
        .count();
    let name = name
        .get(..len)
        .filter(|name| name.first().is_some_and(u8::is_ascii_lowercase))?;
    let found = names.iter().find(|known| known.as_bytes() == name)?;
    named(text, 1, found).then_some(*found)
}

/// Where the opening tag in `text` ends (after its `>`), and whether it closes itself (`/>`);
/// `None` while its `>` has not come. Quotes and braces are skipped: `value={a > b}` ends nothing.
pub(crate) fn opening_tag(text: &[u8]) -> Option<(usize, bool)> {
    let mut at = text.iter().position(|b| *b == b'<')? + 1;
    let mut last = 0;
    while let Some(&byte) = text.get(at) {
        match byte {
            b'"' | b'\'' => at += 1 + text.get(at + 1..)?.iter().position(|b| *b == byte)?,
            b'{' => at = closing_brace(text, at)?,
            b'>' => return Some((at + 1, last == b'/')),
            _ => {}
        }
        if !byte.is_ascii_whitespace() {
            last = byte;
        }
        at += 1;
    }
    None
}

/// Where the `{` at `open` closes, strings skipped.
pub(crate) fn closing_brace(text: &[u8], open: usize) -> Option<usize> {
    let mut depth = 0_u32;
    let mut at = open;
    while let Some(&byte) = text.get(at) {
        match byte {
            b'"' | b'\'' | b'`' => at += 1 + text.get(at + 1..)?.iter().position(|b| *b == byte)?,
            b'{' => depth += 1,
            b'}' => {
                depth = depth.saturating_sub(1);
                if depth == 0 {
                    return Some(at);
                }
            }
            _ => {}
        }
        at += 1;
    }
    None
}

/// A line that opens a block of logic, `{#each …}` or `{#if …}` alone on it with its braces
/// closing at its end: where its kind's word is, and its head.
pub(crate) fn logic_open(line: &[u8]) -> Option<((usize, usize), (usize, usize))> {
    let lead = line.len() - line.trim_ascii_start().len();
    let text = line.trim_ascii();
    let word = if text.starts_with(b"{#each") { 4 } else { 2 };
    let marked = text.starts_with(b"{#each") || text.starts_with(b"{#if");
    let spaced = text.get(2 + word).is_some_and(u8::is_ascii_whitespace);
    if !marked || !spaced || closing_brace(text, 0)? + 1 != text.len() {
        return None;
    }
    let head = text.get(2 + word..text.len() - 1)?;
    let start = lead + 2 + word + (head.len() - head.trim_ascii_start().len());
    let end = start + head.trim_ascii().len();
    Some(((lead + 2, lead + 2 + word), (start, end)))
}

/// How a line moves the depth of blocks of logic, and whether it is an `{:else}`.
pub(crate) fn logic_line(line: &[u8]) -> (i32, bool) {
    let text = line.trim_ascii();
    if logic_open(text).is_some() {
        (1, false)
    } else if text == b"{/each}" || text == b"{/if}" {
        (-1, false)
    } else {
        (0, text == b"{:else}")
    }
}

/// The lines of `text` with their common indentation taken off: models indent what a tag holds.
pub(crate) fn dedent(text: &str) -> std::borrow::Cow<'_, str> {
    let indent = |line: &str| {
        line.bytes()
            .take_while(|b| matches!(b, b' ' | b'\t'))
            .count()
    };
    let lines = text.split('\n').filter(|line| !line.trim().is_empty());
    let common = lines.map(indent).min().unwrap_or(0);
    if common == 0 {
        return text.into();
    }
    let mut out = String::with_capacity(text.len());
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            out.push('\n');
        }
        out.push_str(line.get(common..).unwrap_or_default());
    }
    out.into()
}
