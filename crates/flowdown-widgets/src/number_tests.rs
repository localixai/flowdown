use super::{js, parse_js, to_fixed, to_precision};

#[test]
fn numbers_are_written_as_javascript_writes_them() {
    assert_eq!(js(0.1 + 0.2), "0.30000000000000004");
    assert_eq!(js(1e21), "1e+21");
    assert_eq!(js(1e20), "100000000000000000000");
    assert_eq!(js(1e-7), "1e-7");
    assert_eq!(js(0.000_001), "0.000001");
    assert_eq!(js(-0.0), "0");
    assert_eq!(js(1.5e-10), "1.5e-10");
}

#[test]
fn to_fixed_rounds_half_up_on_the_exact_value() {
    assert_eq!(to_fixed(2.5, 0), "3");
    assert_eq!(to_fixed(-2.5, 0), "-3");
    assert_eq!(to_fixed(1.005, 2), "1.00");
    assert_eq!(to_fixed(999.996, 2), "1000.00");
    assert_eq!(to_fixed(-0.0001, 2), "-0.00");
    assert_eq!(to_fixed(1e21, 2), "1e+21");
}

#[test]
fn to_precision_keeps_twelve_digits() {
    assert_eq!(js(to_precision(1.0 / 3.0, 12)), "0.333333333333");
    assert_eq!(js(to_precision(0.1 + 0.2, 12)), "0.3");
    assert_eq!(js(to_precision(999_999_999_999.5, 12)), "1000000000000");
}

#[test]
fn text_is_read_as_number_reads_it() {
    assert_eq!(parse_js("  12 "), 12.0);
    assert_eq!(parse_js("0x1A"), 26.0);
    assert_eq!(parse_js(""), 0.0);
    assert_eq!(parse_js("-Infinity"), f64::NEG_INFINITY);
    assert!(parse_js("infinity").is_nan());
    assert!(parse_js("-0x1").is_nan());
    assert!(parse_js("1e").is_nan());
}
