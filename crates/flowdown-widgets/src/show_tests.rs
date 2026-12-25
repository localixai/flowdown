use super::{MAX_TEXT, written};
use crate::value::Value;

#[test]
fn a_value_reads_as_a_page_shows_it() {
    let list = Value::list(vec![
        Value::Number(0.1 + 0.2),
        Value::Null,
        Value::Text("x".into()),
    ]);
    assert_eq!(written(&list, MAX_TEXT).0, "0.3, , x");
    let record = Value::record([("q".to_owned(), Value::Text("a\"b\n".into()))]);
    assert_eq!(written(&record, MAX_TEXT).0, r#"{"q":"a\"b\n"}"#);
}

#[test]
fn a_long_value_is_cut_at_the_limit() {
    let long = Value::list(vec![Value::Text("abcdef".into()); 3]);
    assert_eq!(written(&long, 10), ("abcdef, ab".to_owned(), false, 3));
}
