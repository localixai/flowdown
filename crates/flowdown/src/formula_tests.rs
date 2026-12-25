use super::looks;
use crate::testing::html;
use crate::{Dialect, parse, parse_as};

/// The npm package tells the same texts apart (`src/core/math-brackets.test.ts`).
#[test]
fn what_brackets_hold_is_a_formula_by_its_look() {
    for tex in [
        "x",
        "2n",
        "a, b",
        "f(x)",
        "x = y",
        r"\alpha",
        r"95\%",
        "kx + b",
        r"\int f dx dy",
        r"n \text{ is even or odd}",
    ] {
        assert!(looks(tex, false, false), "{tex:?}");
    }
    for tex in [
        "",
        " ",
        "optional",
        "see below",
        "rate = price times quantity",
        r"note\_that",
        r"\*",
        "`x`",
    ] {
        assert!(!looks(tex, false, false), "{tex:?}");
    }
    assert!(looks("x^2", true, false));
    for tex in ["1", "x", "link"] {
        assert!(!looks(tex, true, false), "{tex:?}");
    }
}

#[test]
fn latex_brackets_are_escapes_where_formulas_are_not_read() {
    for dialect in [Dialect::CommonMark, Dialect::Github] {
        assert_eq!(
            html(&parse_as("\\(x\\)\n\n\\[ x^2 \\]", dialect)),
            "<p>(x)</p>\n<p>[ x^2 ]</p>\n"
        );
    }
}

#[test]
fn a_formula_ends_with_its_line_whatever_the_line_ends_with() {
    assert_eq!(
        html(&parse("a\r\n\\[\r\nx\r\n= y\r\n\\]\r\nb")),
        "<p>a</p>\n<div class=\"math\">x\n= y</div>\n<p>b</p>\n"
    );
    assert_eq!(html(&parse("\\[ x^2")), "<p>[ x^2</p>\n");
}

#[test]
fn brackets_that_close_nothing_are_read_in_time() {
    let cases = [
        "\\(a ".repeat(60_000),
        "\\[\n".repeat(60_000),
        "\\[\nx\n".repeat(60_000),
        format!("{}x\n\\]", "\\[ a = b\n".repeat(60_000)),
        format!("\\[\n{}\n\\]", "x\n".repeat(60_000)),
        format!("\\({}", "{".repeat(200_000)),
    ];
    let started = std::time::Instant::now();
    for case in &cases {
        assert!(parse(case).blocks().next().is_some());
    }
    assert!(started.elapsed().as_secs() < 10, "{:?}", started.elapsed());
}
