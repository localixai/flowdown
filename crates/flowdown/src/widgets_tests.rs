//! A component's attributes as written, and what a parse of its own keeps once moved into the
//! document: a link's title, a table's alignments, a component inside a list item.

use crate::{Attribute, Kind, Widgets, parse_widgets};

const CATALOG: Widgets<'static> = Widgets {
    blocks: &["card"],
    inlines: &["badge"],
    colors: true,
};

#[test]
fn attributes_are_read_as_written() {
    let doc = parse_widgets("<card a=1 b='x y' c={f({ k: \"}\" })} d />\n", &CATALOG);
    let card = doc.blocks().next().unwrap();
    let read: Vec<_> = card.attributes().collect();
    assert_eq!(
        read,
        [
            ("a", Attribute::Word("1")),
            ("b", Attribute::Text("x y")),
            ("c", Attribute::Expr("f({ k: \"}\" })")),
            ("d", Attribute::Flag),
        ]
    );
}

#[test]
fn a_key_written_twice_is_its_first_and_a_dollar_is_as_written() {
    let doc = parse_widgets("<card a=1 label=\"a \\$5\" a=2 />\n", &CATALOG);
    let card = doc.blocks().next().unwrap();
    let read: Vec<_> = card.attributes().collect();
    assert_eq!(
        read,
        [
            ("a", Attribute::Word("1")),
            ("label", Attribute::Text("a \\$5")),
        ]
    );
}

#[test]
fn what_a_component_holds_keeps_its_titles_and_alignments() {
    let text = "- <card>\n  [l](u \"t\")\n\n  | a |\n  |--:|\n  | b |\n  </card>\n";
    let doc = parse_widgets(text, &CATALOG);
    let card = doc
        .blocks()
        .next()
        .unwrap()
        .first()
        .unwrap()
        .first()
        .unwrap();
    assert_eq!(card.kind(), Kind::Component);
    let link = card.first().unwrap().first().unwrap();
    assert_eq!((link.dest(), link.title()), ("u", "t"));
    let table = card.first().unwrap().next().unwrap();
    assert_eq!(table.aligns(), [crate::Align::Right]);
}

#[test]
fn a_let_written_as_an_assignment_is_read_as_its_expression() {
    let catalog = Widgets {
        blocks: &["let", "metric", "card"],
        ..CATALOG
    };
    let text = "<let rate = a > 0 ? \"/>\" : {b} />\n<let x= {c} />\n<metric value={x}>\nAfter.\n";
    let doc = parse_widgets(text, &catalog);
    let read: Vec<_> = (doc.blocks())
        .map(|block| {
            (
                block.kind(),
                block.name(),
                block.attributes().collect::<Vec<_>>(),
            )
        })
        .collect();
    let expr = |key, expr| vec![(key, Attribute::Expr(expr))];
    assert_eq!(
        read,
        [
            (Kind::Component, "let", expr("rate", "a > 0 ? \"/>\" : {b}")),
            (Kind::Component, "let", expr("x", "c")),
            (Kind::Component, "metric", expr("value", "x")),
            (Kind::Paragraph, "", vec![]),
        ]
    );
}
