//! A JSON reader for the tests alone, as the crate takes no dependency: `vectors.json` as values.

/// A JSON value, an object's fields in their order.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Json {
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<Json>),
    Obj(Vec<(String, Json)>),
}

impl Json {
    /// The field `key` of an object.
    #[expect(clippy::wildcard_enum_match_arm, reason = "only an object has fields")]
    pub(crate) fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Obj(fields) => fields.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }
}

/// `text` read whole.
pub(crate) fn parse(text: &str) -> Json {
    let chars: Vec<char> = text.chars().collect();
    let mut at = 0;
    let value = read(&chars, &mut at);
    skip(&chars, &mut at);
    assert_eq!(at, chars.len(), "JSON ends where it should");
    value
}

fn skip(c: &[char], at: &mut usize) {
    while c.get(*at).is_some_and(|c| c.is_whitespace()) {
        *at += 1;
    }
}

#[expect(
    clippy::unwrap_used,
    reason = "the file is the package's own output: a number that does not read fails the test"
)]
fn read(c: &[char], at: &mut usize) -> Json {
    skip(c, at);
    match c[*at] {
        'n' => {
            *at += 4;
            Json::Null
        }
        't' => {
            *at += 4;
            Json::Bool(true)
        }
        'f' => {
            *at += 5;
            Json::Bool(false)
        }
        '"' => Json::Str(string(c, at)),
        '[' => {
            *at += 1;
            let mut items = vec![];
            loop {
                skip(c, at);
                if c[*at] == ']' {
                    *at += 1;
                    return Json::Arr(items);
                }
                items.push(read(c, at));
                skip(c, at);
                if c[*at] == ',' {
                    *at += 1;
                }
            }
        }
        '{' => {
            *at += 1;
            let mut fields = vec![];
            loop {
                skip(c, at);
                if c[*at] == '}' {
                    *at += 1;
                    return Json::Obj(fields);
                }
                let key = string(c, at);
                skip(c, at);
                assert_eq!(c[*at], ':');
                *at += 1;
                fields.push((key, read(c, at)));
                skip(c, at);
                if c[*at] == ',' {
                    *at += 1;
                }
            }
        }
        _ => {
            let start = *at;
            while c.get(*at).is_some_and(|c| "+-.eE0123456789".contains(*c)) {
                *at += 1;
            }
            Json::Num(c[start..*at].iter().collect::<String>().parse().unwrap())
        }
    }
}

#[expect(
    clippy::unwrap_used,
    reason = "the file is the package's own output: an escape that does not read fails the test"
)]
fn string(c: &[char], at: &mut usize) -> String {
    assert_eq!(c[*at], '"');
    *at += 1;
    let mut out = String::new();
    let mut pending: Option<u32> = None;
    loop {
        let ch = c[*at];
        *at += 1;
        match ch {
            '"' => return out,
            '\\' => {
                let e = c[*at];
                *at += 1;
                let simple = match e {
                    'n' => Some('\n'),
                    't' => Some('\t'),
                    'r' => Some('\r'),
                    'b' => Some('\u{8}'),
                    'f' => Some('\u{c}'),
                    '/' => Some('/'),
                    '\\' => Some('\\'),
                    '"' => Some('"'),
                    _ => None,
                };
                if let Some(s) = simple {
                    out.push(s);
                    continue;
                }
                let hex: String = c[*at..*at + 4].iter().collect();
                *at += 4;
                let unit = u32::from_str_radix(&hex, 16).unwrap();
                match (pending.take(), unit) {
                    (Some(high), 0xdc00..=0xdfff) => {
                        out.push(
                            char::from_u32(0x10000 + ((high - 0xd800) << 10) + (unit - 0xdc00))
                                .unwrap(),
                        );
                    }
                    (_, 0xd800..=0xdbff) => pending = Some(unit),
                    (_, u) => out.push(char::from_u32(u).unwrap_or('\u{fffd}')),
                }
            }
            ch => out.push(ch),
        }
    }
}
