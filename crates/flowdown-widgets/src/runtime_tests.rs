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

/// A reply a model wrote with its values as assignments (`<let rate = income > 0 ? … : 0 />`),
/// not the taught `<let rate={…} />`: read as an open tag, the first `let` took the rest of the
/// card, which drew only its title and caption. Each is a value now, and the card holds every
/// control after it.
const BUDGET: &str = r##"<card>
<title size=xl>Monthly budget planner</title>
<caption>Move the sliders.</caption>

<state income=4000 housing=1400 food=600 transport=300 utilities=250 leisure=300 />

<let expenses = housing + food + transport + utilities + leisure />
<let savings = income - expenses />
<let rate = income > 0 ? savings / income * 100 : 0 />
<let cats = [{ name: "Housing", value: housing }, { name: "Food", value: food }] />

<slider bind="income" min=1000 max=12000 step=50 label="Monthly household income" />
<slider bind="housing" min=0 max=4000 step=25 label="Housing (rent or mortgage)" />

<row>
<metric label="Total expenses" value={expenses} unit="per month" />
<metric label="Savings rate" value={rate.toFixed(1)} unit="%" />
</row>

{#if savings < 0}
> [!WARNING] Expenses exceed income
{:else}
> [!TIP] You are at {rate.toFixed(1)}%.
{/if}

<chart type=bar x="name" y="value" data={cats} />

<button variant=solid onpress={send("Here is our plan", { income, savings })}>Send me this plan</button>
</card>
"##;

#[test]
fn a_card_of_assigned_values_holds_its_controls_and_computes_them() {
    let catalog = Catalog::new(Sections::all());
    let doc = flowdown::parse_widgets(BUDGET, &catalog.widgets());
    let Some(card) = doc.blocks().next() else {
        panic!("a card")
    };
    let mut reply = Reply::new();
    let mut held = vec![];
    for node in card.children() {
        reply.declare(node, &Locals::default());
        held.push(node.name());
    }
    let expected = [
        "title", "caption", "state", "let", "let", "let", "let", "slider", "slider", "row", "if",
        "chart", "button",
    ];
    assert_eq!(held, expected);
    let here = Locals::default();
    assert_eq!(reply.show("expenses", &here), "2850");
    assert_eq!(reply.show("rate.toFixed(1)", &here), "28.7");
    assert_eq!(reply.show("cats[1].value", &here), "600");
    reply.set("income", Value::Number(2000.0));
    assert_eq!(reply.show("savings < 0", &here), "true");
}

#[test]
fn a_list_pushed_into_itself_stops_growing() {
    let mut reply = Reply::new();
    reply.set("l", Value::list(vec![]));
    for _ in 0..40 {
        let Some(Value::Action(action)) = reply.value("push(l, l)", &Locals::default()) else {
            break;
        };
        let _ = reply.press(&action);
    }
    let held = reply.get("l").as_list().map_or(0, <[Value]>::len);
    assert!((1..20).contains(&held), "{held} items");
    assert!(reply.get("l").json().len() < 1_000_000);
}
