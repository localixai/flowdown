use super::{Value, equal, same};

#[test]
fn a_list_is_equal_to_itself_alone() {
    let list = Value::list(vec![Value::Number(1.0)]);
    assert!(same(&list, &list.clone()));
    assert!(!same(&list, &Value::list(vec![Value::Number(1.0)])));
    assert!(equal(&Value::Number(f64::NAN), &Value::Number(f64::NAN)));
    assert!(!same(&Value::Number(f64::NAN), &Value::Number(f64::NAN)));
}

#[test]
fn a_record_keeps_javascripts_key_order() {
    let record = Value::record(
        [("b", 1.0), ("2", 2.0), ("a", 3.0), ("1", 4.0)]
            .map(|(k, v)| (k.to_owned(), Value::Number(v))),
    );
    assert_eq!(record.json(), r#"{"1":4,"2":2,"b":1,"a":3}"#);
}

#[test]
fn values_are_numbers_as_javascript_reads_them() {
    assert_eq!(Value::list(vec![Value::Number(5.0)]).number(), 5.0);
    assert!(
        Value::list(vec![Value::Number(1.0), Value::Number(2.0)])
            .number()
            .is_nan()
    );
    assert_eq!(Value::list(vec![]).number(), 0.0);
    assert!(!Value::Text(String::new()).truthy());
}
