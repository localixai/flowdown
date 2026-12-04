use super::parse;

#[test]
fn an_expression_is_read_or_refused() {
    assert!(parse("a ? b : c ?? d").is_ok());
    assert!(parse("list.map((v, i) => ({ v, i }))").is_ok());
    assert!(parse("`a ${`b ${c}`}`").is_ok());
    assert!(parse("1 +").is_err());
    assert!(parse("n = 2").is_err());
    assert!(parse(&format!("{}1{}", "(".repeat(70), ")".repeat(70))).is_err());
    assert!(parse(&"x".repeat(4001)).is_err());
}
