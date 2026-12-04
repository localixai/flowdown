use crate::runtime::{Locals, Reply};

fn show(source: &str) -> String {
    Reply::new().show(source, &Locals::default())
}

#[test]
fn expressions_compute_as_javascript_does() {
    assert_eq!(show("(1.4 * 12).toFixed(1)"), "16.8");
    assert_eq!(
        show("[3, 1, 2].filter(v => v > 1).map(v => v * 10)"),
        "30, 20"
    );
    assert_eq!(show("`${1 + 1} of ${[1, 2, 3].length}`"), "2 of 3");
    assert_eq!(show("\"1\" == 1"), "false");
    assert_eq!(show("null ?? 0 || \"x\""), "x");
}

#[test]
fn no_expression_runs_without_end() {
    assert_eq!(show("range(10000).map(v => range(100).length)"), "");
    assert_eq!(show("range(0, 20000)"), "");
}
