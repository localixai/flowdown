use super::{Effect, Locals, Logic, Reply, binding, each_head};
use crate::catalog::{Catalog, Sections};
use crate::value::Value;

fn declared(text: &str) -> Reply {
    let catalog = Catalog::new(Sections::all());
    let doc = flowdown::parse_widgets(text, &catalog.widgets());
    let mut reply = Reply::new();
    for block in doc.blocks() {
        reply.declare(block, &Locals::default());
    }
    reply
}

#[test]
fn a_state_keeps_its_first_value_and_a_let_follows_it() {
    let mut reply = declared("<state n=5 word=lg />\n\n<let twice={n * 2} />\n\n<state n=9 />\n");
    let here = Locals::default();
    assert_eq!(reply.show("twice", &here), "10");
    assert_eq!(reply.show("word", &here), "lg");
    reply.set("n", Value::Number(7.0));
    assert_eq!(reply.show("twice", &here), "14");
}

#[test]
fn a_press_applies_each_step_and_hands_over_what_it_sends() {
    let mut reply = declared("<state n={1} on={false} />\n");
    let action = reply.value(
        "seq(set(n, n + 1), toggle(on), send(\"go\", { n }))",
        &Locals::default(),
    );
    let Some(Value::Action(action)) = action else {
        panic!("an action")
    };
    let effects = reply.press(&action);
    assert_eq!(reply.show("n", &Locals::default()), "2");
    assert!(reply.get("on").truthy());
    assert!(matches!(&effects[..], [Effect::Send { text, data: Some(_) }] if text == "go"));
}

#[test]
fn a_loop_draws_a_thousand_items_at_most() {
    let catalog = Catalog::new(Sections::all());
    let doc = flowdown::parse_widgets("{#each range(5000) as n}\nx\n{/each}\n", &catalog.widgets());
    let mut reply = Reply::new();
    let Some(block) = doc.blocks().next() else {
        panic!("a block")
    };
    let Logic::Each { items, .. } = reply.logic(block, &Locals::default()) else {
        panic!("each")
    };
    assert_eq!(items.len(), 1000);
}

#[test]
fn heads_and_bindings_are_read_as_written() {
    assert_eq!(
        each_head("items as item, i"),
        Some(("items", "item", Some("i")))
    );
    assert_eq!(each_head("a as b as c"), Some(("a as b", "c", None)));
    assert_eq!(each_head("items"), None);
    assert_eq!(binding(&Value::Text("pods".into())), Some("pods"));
    assert_eq!(binding(&Value::Text("a.b".into())), None);
}
