use super::{len16, order, pad_start, slice, split};

#[test]
fn text_is_counted_in_utf16_units() {
    assert_eq!(len16("a😀b"), 4);
    assert_eq!(slice("a😀b", 1.0, Some(3.0)), "😀");
    assert_eq!(slice("Hello", -3.0, None), "llo");
    assert_eq!(split("ab", ""), ["a", "b"]);
}

#[test]
fn texts_compare_by_units_and_pad_as_javascript_does() {
    assert!(order("\u{ff61}", "😀").is_gt());
    assert_eq!(pad_start("5", 6, "ab"), "ababa5");
    assert_eq!(pad_start("abc", 2, "x"), "abc");
}
