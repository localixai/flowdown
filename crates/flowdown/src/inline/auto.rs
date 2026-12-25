//! What reads as a link or as HTML with no brackets: `<https://…>`, `<a@b.c>`, a tag, and as
//! GitHub does a bare `https://…` or `www.…`.

use super::Inline;
use crate::scan::{char_at, is_blank, is_wide_mark};
use crate::tag;
use crate::tree::{Kind, Span};

/// `<scheme:…>` at `at`: where it ends.
fn uri(text: &[u8], at: usize) -> Option<usize> {
    if !text.get(at + 1)?.is_ascii_alphabetic() {
        return None;
    }
    let mut end = at + 2;
    while text
        .get(end)
        .is_some_and(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'+' | b'-'))
    {
        end += 1;
    }
    if !(3..=33).contains(&(end - at)) || text.get(end) != Some(&b':') {
        return None;
    }
    loop {
        end += 1;
        match *text.get(end)? {
            b'>' => return Some(end + 1),
            b'<' | 0..=b' ' => return None,
            _ => {}
        }
    }
}

/// `<name@host>` at `at`: where it ends.
fn email(text: &[u8], at: usize) -> Option<usize> {
    let mut end = at + 1;
    while text
        .get(end)
        .is_some_and(|byte| byte.is_ascii_alphanumeric() || b".!#$%&'*+/=?^_`{|}~-".contains(byte))
    {
        end += 1;
    }
    if end == at + 1 || text.get(end) != Some(&b'@') {
        return None;
    }
    loop {
        let label = end + 1;
        end = label;
        while text
            .get(end)
            .is_some_and(|byte| byte.is_ascii_alphanumeric() || *byte == b'-')
        {
            end += 1;
        }
        let edges = text.get(label)?.is_ascii_alphanumeric() && text[end - 1] != b'-';
        if !edges || end - label > 63 {
            return None;
        }
        match *text.get(end)? {
            b'.' => {}
            b'>' => return Some(end + 1),
            _ => return None,
        }
    }
}

/// How many more `)` than `(` `bytes` holds.
fn brackets(bytes: &[u8]) -> isize {
    bytes.iter().fold(0, |sum, byte| match byte {
        b')' => sum + 1,
        b'(' => sum - 1,
        _ => sum,
    })
}

impl Inline<'_, '_, '_> {
    /// A link whose text is its address: `text` is shown, `dest` where it leads.
    fn link(&mut self, dest: Span, text: Span, end: usize) {
        self.flush(self.pos);
        let node = self.push(Kind::Link, Span::default());
        self.doc.raw_mut(node).extra = dest;
        self.doc.push(node, Kind::Text, text);
        self.moved(end);
    }

    pub(super) fn angle(&mut self) {
        let at = self.pos;
        if self.component() {
            return;
        }
        if let Some(end) = uri(self.bytes, at) {
            let span = self.span(at + 1, end - 1);
            self.link(span, span, end);
        } else if let Some(end) = email(self.bytes, at) {
            let address = self.text.get(at + 1..end - 1).unwrap_or_default();
            let dest = self.written(|out| {
                out.push_str("mailto:");
                out.push_str(address);
            });
            self.link(dest, self.span(at + 1, end - 1), end);
        } else if let Some(end) = tag::html(self.bytes, at) {
            self.flush(at);
            let span = self.span(at, end);
            self.push(Kind::Html, span);
            self.moved(end);
        } else {
            self.pos += 1;
        }
    }

    /// Where the address that starts at `at` ends: at a blank or a `<`, or at a wide mark
    /// when it is ASCII so far, its trailing punctuation left out. A `)` is left out while the
    /// address closes more brackets than it opens. The brackets are counted once, when a `)` first
    /// ends it, and the count kept as the end moves back: a long run of them stays linear, and an
    /// address with none is never counted.
    fn address(&self, at: usize, prefix: usize) -> usize {
        let run = |from: usize, own: fn(&u8) -> bool| {
            let own = |byte: &&u8| own(byte) && !is_blank(**byte) && **byte != b'<';
            from + self.bytes[from..].iter().take_while(own).count()
        };
        let mut end = run(at + prefix, u8::is_ascii);
        if !char_at(self.bytes, end).is_some_and(is_wide_mark) {
            end = run(end, |_| true);
        }
        // How many more `)` than `(` the address holds, once a `)` asks.
        let mut unopened: Option<isize> = None;
        loop {
            let last = self.bytes[end - 1];
            let link = &self.bytes[at..end];
            // A `;` is let go as cmark-gfm lets it go: with the reference it ends, or alone.
            let trails = match last {
                b'?' | b'!' | b'.' | b',' | b':' | b'*' | b'_' | b'~' | b'\'' | b'"' | b';' => true,
                b')' => *unopened.get_or_insert_with(|| brackets(link)) > 0,
                _ => false,
            };
            // What reads as a character reference at the end (`&hl;`) is not the address's.
            let reference = last == b';'
                && link
                    .iter()
                    .rposition(|byte| !byte.is_ascii_alphanumeric() && *byte != b';')
                    .is_some_and(|amp| link[amp] == b'&' && amp + 2 < link.len());
            if reference {
                let cut = link.iter().rposition(|byte| *byte == b'&').unwrap_or(0);
                if let Some(unopened) = unopened.as_mut() {
                    *unopened -= brackets(&link[cut..]);
                }
                end = at + cut;
                continue;
            }
            if !trails || end <= at + prefix {
                return end;
            }
            if let (b')', Some(unopened)) = (last, unopened.as_mut()) {
                *unopened -= 1;
            }
            end -= 1;
        }
    }

    /// A bare address, as GitHub links one, outside any link's own text: `http://`, `https://` or
    /// `ftp://` after anything but a letter or a `<`, or `www.` after a break in the text. The scan
    /// stops at the colon of a scheme (its letters are behind it) and at a `w`.
    pub(super) fn bare(&mut self) {
        let here = self.pos;
        let rest = &self.bytes[here..];
        let before = &self.bytes[self.from.min(here)..here];
        let scheme = [b"https".as_slice(), b"http", b"ftp"]
            .into_iter()
            .find(|scheme| rest.starts_with(b"://") && before.ends_with(scheme))
            .map_or(0, <[u8]>::len);
        let at = here - scheme;
        let last = at.checked_sub(1).map_or(b' ', |last| self.bytes[last]);
        let (prefix, starts) = if scheme > 0 {
            let angle = last == b'<' || self.bytes[..at].ends_with(b"&lt;");
            (scheme + 3, !last.is_ascii_alphabetic() && !angle)
        } else {
            let starts = is_blank(last) || b"*_~(".contains(&last);
            (4, starts && rest.starts_with(b"www."))
        };
        let end = if starts && !self.stacks.brackets.links() {
            self.address(at, prefix)
        } else {
            at
        };
        if end <= at + prefix {
            self.pos += 1;
            return;
        }
        self.flush(at);
        self.moved(at);
        let text = self.span(at, end);
        let dest = if scheme == 0 {
            let address = self.text.get(at..end).unwrap_or_default();
            self.written(|out| {
                out.push_str("http://");
                out.push_str(address);
            })
        } else {
            text
        };
        self.link(dest, text, end);
    }
}
