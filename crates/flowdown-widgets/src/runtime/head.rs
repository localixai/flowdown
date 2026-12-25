//! The names a reply writes outside its expressions: the variable a field is bound to
//! (`bind="pods"`) and the head of a `{#each}` (`list as item, i`).

use crate::value::Value;

/// A name a bound field may set: a variable's, never a path or an expression.
#[must_use]
pub fn binding(value: &Value) -> Option<&str> {
    let name = value.as_text()?;
    let mut chars = name.chars();
    let first = chars.next()?;
    let starts = first.is_ascii_alphabetic() || first == '_' || first == '$';
    let rest = chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$');
    (starts && rest).then_some(name)
}

/// `list as item, i` read: the list's source, the item's name and the place's.
pub(super) fn each_head(head: &str) -> Option<(&str, &str, Option<&str>)> {
    let name = |s: &str| {
        let mut chars = s.chars();
        chars
            .next()
            .is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$')
            && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
    };
    let spaced = crate::text::is_space;
    let mut from = 0;
    while let Some(at) = head
        .get(from..)
        .and_then(|rest| rest.find("as"))
        .map(|i| i + from)
    {
        from = at + 2;
        let before = head.get(..at).unwrap_or("");
        let after = head.get(at + 2..).unwrap_or("");
        let list = before.trim_end_matches(spaced);
        if list.len() == before.len() || !after.starts_with(spaced) {
            continue;
        }
        let tail = after.trim_matches(spaced);
        let (item, index) = match tail.split_once(',') {
            Some((item, index)) => (item.trim_matches(spaced), Some(index.trim_matches(spaced))),
            None => (tail, None),
        };
        if name(item) && index.is_none_or(name) {
            return Some((list, item, index));
        }
    }
    None
}
