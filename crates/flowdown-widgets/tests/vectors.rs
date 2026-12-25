//! The crate held to the npm package: every case of `vectors.json` (written by `bun run
//! widgets-vectors` in packages/flowdown) computed again here, and each must come out the same:
//! an expression's value and how a page shows it, or that it fails; a reply declared, read and
//! pressed; the tags and the prompt of a choice of sections.

#[path = "vectors/json.rs"]
mod json;

use flowdown_widgets::{Catalog, Effect, Locals, Logic, Reply, Section, Sections, Value};
use json::Json;

#[expect(clippy::expect_used, reason = "a missing vectors file fails the test")]
fn vectors() -> Json {
    let text = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/vectors.json"))
        .expect("tests/vectors.json: run `bun run widgets-vectors` in packages/flowdown");
    json::parse(&text)
}

/// A value as `vectors.json` encodes it.
#[expect(
    clippy::panic,
    reason = "a value the package cannot have written fails the test"
)]
fn decode(e: &Json) -> Value {
    match e {
        Json::Null => Value::Null,
        Json::Bool(b) => Value::Bool(*b),
        Json::Str(s) => Value::Text(s.clone()),
        Json::Arr(items) => Value::list(items.iter().map(decode).collect()),
        Json::Obj(fields) => match fields.first() {
            Some((k, Json::Str(n))) if k == "n" => Value::Number(number(n)),
            Some((k, Json::Arr(entries))) if k == "rec" => {
                Value::record(entries.iter().map(|pair| {
                    let Json::Arr(pair) = pair else {
                        panic!("an entry is a pair")
                    };
                    let Json::Str(key) = &pair[0] else {
                        panic!("a key is a text")
                    };
                    (key.clone(), decode(&pair[1]))
                }))
            }
            _ => panic!("a scope holds data only: {e:?}"),
        },
        Json::Num(_) => panic!("numbers are encoded as their text"),
    }
}

#[expect(
    clippy::unwrap_used,
    reason = "a number the package cannot have written fails the test"
)]
fn number(text: &str) -> f64 {
    match text {
        "NaN" => f64::NAN,
        "Infinity" => f64::INFINITY,
        "-Infinity" => f64::NEG_INFINITY,
        "-0" => -0.0,
        n => n.parse().unwrap(),
    }
}

/// Whether `value` is what `e` encodes.
fn matches(value: &Value, e: &Json) -> bool {
    match (value, e) {
        (Value::Null, Json::Null) => true,
        (Value::Bool(a), Json::Bool(b)) => a == b,
        (Value::Text(a), Json::Str(b)) => a == b,
        (Value::Number(a), Json::Obj(f)) if f.first().is_some_and(|(k, _)| k == "n") => {
            let Json::Str(n) = &f[0].1 else { return false };
            let b = number(n);
            (a.is_nan() && b.is_nan()) || (a == &b && a.is_sign_negative() == b.is_sign_negative())
        }
        (Value::List(a), Json::Arr(b)) => {
            a.len() == b.len() && a.iter().zip(b).all(|(x, y)| matches(x, y))
        }
        (Value::Record(a), Json::Obj(f)) if f.first().is_some_and(|(k, _)| k == "rec") => {
            let Json::Arr(entries) = &f[0].1 else {
                return false;
            };
            a.len() == entries.len()
                && a.iter().zip(entries).all(|((k, v), pair)| {
                    let Json::Arr(pair) = pair else { return false };
                    pair[0] == Json::Str(k.to_owned()) && matches(v, &pair[1])
                })
        }
        (Value::Function(_), Json::Obj(f)) => f.first().is_some_and(|(k, _)| k == "fn"),
        (Value::Action(_), Json::Obj(f)) => f.first().is_some_and(|(k, _)| k == "action"),
        _ => false,
    }
}

fn locals(step: &Json) -> Locals {
    let mut out = Locals::default();
    if let Some(Json::Obj(fields)) = step.get("locals") {
        for (name, value) in fields {
            out = out.with(name, decode(value));
        }
    }
    out
}

#[test]
fn every_expression_comes_to_what_the_package_computes() {
    let vectors = vectors();
    let mut reply = Reply::new();
    let Some(Json::Obj(scope)) = vectors.get("scope") else {
        panic!("a scope")
    };
    for (name, value) in scope {
        reply.set(name, decode(value));
    }
    let mut wrong = vec![];
    let Some(Json::Arr(cases)) = vectors.get("expressions") else {
        panic!("expressions")
    };
    for case in cases {
        let Some(Json::Str(source)) = case.get("source") else {
            panic!("a source")
        };
        reply.begin();
        let got = reply.value(source, &Locals::default());
        let right = match (
            &got,
            case.get("error"),
            case.get("value"),
            case.get("shown"),
        ) {
            (None, Some(_), _, _) => true,
            (Some(v), None, Some(e), Some(Json::Str(shown))) => {
                matches(v, e) && &v.shown() == shown
            }
            _ => false,
        };
        if !right {
            let shown = case
                .get("shown")
                .map_or_else(|| "(fails)".into(), |s| format!("{s:?}"));
            wrong.push(format!(
                "{source:?}: got {:?}, want {shown}",
                got.map(|v| v.shown())
            ));
        }
    }
    assert!(
        wrong.is_empty(),
        "{} of {} differ:\n{}",
        wrong.len(),
        cases.len(),
        wrong.join("\n")
    );
}

/// The first block of `text` read with every section: the component or block of logic a step names.
#[expect(clippy::expect_used, reason = "every case is a document with a block")]
fn first_block<'a>(doc: &'a flowdown::Document<'a>) -> flowdown::Node<'a> {
    doc.blocks().next().expect("a block")
}

fn reply_step(reply: &mut Reply, catalog: &Catalog, step: &Json, outcome: &Json) -> Option<String> {
    let here = locals(step);
    if let Some(Json::Str(source)) = step.get("show") {
        let want = outcome.get("show")?;
        let got = reply.show(source, &here);
        return (Json::Str(got.clone()) != *want)
            .then(|| format!("show {source:?}: got {got:?}, want {want:?}"));
    }
    if let (Some(Json::Str(kind)), Some(Json::Str(head))) = (step.get("logic"), step.get("head")) {
        let text = format!("{{#{kind} {head}}}\nx\n{{/{kind}}}\n");
        let doc = flowdown::parse_widgets(&text, &catalog.widgets());
        let got = reply.logic(first_block(&doc), &here);
        let right = match (&got, outcome.get("if"), outcome.get("each")) {
            (Logic::If(on), Some(Json::Bool(want)), _) => on == want,
            (Logic::Each { items, item, index }, _, Some(Json::Arr(want))) => {
                items.len() == want.len()
                    && items.iter().zip(want).all(|(a, b)| matches(a, b))
                    && outcome.get("item") == Some(&Json::Str(item.clone()))
                    && outcome.get("index") == Some(&index.clone().map_or(Json::Null, Json::Str))
            }
            _ => false,
        };
        return (!right).then(|| format!("logic {kind} {head:?}: got {got:?}"));
    }
    if let Some(Json::Str(tag)) = step.get("attribute") {
        let doc = flowdown::parse_widgets(tag, &catalog.widgets());
        let node = first_block(&doc);
        let Some(Json::Arr(want)) = outcome.get("attributes") else {
            return Some("attributes".into());
        };
        let keys: Vec<&str> = node.attributes().map(|(k, _)| k).collect();
        let right = keys.len() == want.len()
            && keys.iter().zip(want).all(|(key, pair)| {
                let Json::Arr(pair) = pair else { return false };
                let got = reply.attribute(node, key, &here).unwrap_or(Value::Null);
                pair[0] == Json::Str((*key).to_owned()) && matches(&got, &pair[1])
            });
        return (!right).then(|| format!("attributes of {tag}"));
    }
    let Some(Json::Str(tag)) = step.get("press") else {
        return Some("a step".into());
    };
    let doc = flowdown::parse_widgets(tag, &catalog.widgets());
    let action = reply.action(first_block(&doc), "onpress", &here);
    let pressed = action.is_some();
    let effects = action.map(|a| reply.press(&a)).unwrap_or_default();
    let Some(Json::Arr(values)) = outcome.get("values") else {
        return Some("values".into());
    };
    let Some(Json::Arr(want_effects)) = outcome.get("effects") else {
        return Some("effects".into());
    };
    let values_right = reply.values().len() == values.len()
        && reply.values().iter().zip(values).all(|((k, v), pair)| {
            let Json::Arr(pair) = pair else { return false };
            pair[0] == Json::Str(k.clone()) && matches(v, &pair[1])
        });
    let effects_right = effects.len() == want_effects.len()
        && effects
            .iter()
            .zip(want_effects)
            .all(|(effect, want)| match effect {
                Effect::Send { text, data } => {
                    want.get("send") == Some(&Json::Str(text.clone()))
                        && match (data, want.get("data")) {
                            (None, Some(Json::Null)) => true,
                            (Some(d), Some(w)) => matches(d, w),
                            _ => false,
                        }
                }
                Effect::App { name, args } => {
                    let Some(Json::Arr(w)) = want.get("args") else {
                        return false;
                    };
                    want.get("app") == Some(&Json::Str(name.clone()))
                        && args.len() == w.len()
                        && args.iter().zip(w).all(|(a, b)| matches(a, b))
                }
            });
    let right =
        Some(&Json::Bool(pressed)) == outcome.get("pressed") && values_right && effects_right;
    (!right).then(|| {
        format!(
            "press {tag}: pressed {pressed}, values {:?}, effects {effects:?}",
            reply.values()
        )
    })
}

#[test]
fn every_reply_is_declared_read_and_pressed_as_the_package_does() {
    let vectors = vectors();
    let catalog = Catalog::new(Sections::all());
    let Some(Json::Arr(replies)) = vectors.get("replies") else {
        panic!("replies")
    };
    let mut wrong = vec![];
    for case in replies {
        let mut reply = Reply::new();
        let Some(Json::Arr(tags)) = case.get("declare") else {
            panic!("declare")
        };
        for tag in tags {
            let Json::Str(tag) = tag else { panic!("a tag") };
            let doc = flowdown::parse_widgets(tag, &catalog.widgets());
            reply.declare(first_block(&doc), &Locals::default());
        }
        let (Some(Json::Arr(steps)), Some(Json::Arr(outcomes))) =
            (case.get("steps"), case.get("outcomes"))
        else {
            panic!("steps")
        };
        for (step, outcome) in steps.iter().zip(outcomes) {
            wrong.extend(reply_step(&mut reply, &catalog, step, outcome));
        }
    }
    assert!(
        wrong.is_empty(),
        "{} steps differ:\n{}",
        wrong.len(),
        wrong.join("\n")
    );
}

#[test]
#[expect(
    clippy::wildcard_enum_match_arm,
    reason = "a case holds names or nothing; anything else fails the test"
)]
fn every_choice_of_sections_reads_and_teaches_what_the_package_does() {
    let vectors = vectors();
    let Some(Json::Arr(cases)) = vectors.get("sections") else {
        panic!("sections")
    };
    for case in cases {
        let sections = match case.get("sections") {
            Some(Json::Arr(names)) => Sections::of(
                &names
                    .iter()
                    .map(|n| match n {
                        Json::Str(n) => Section::from_name(n).expect("a section"),
                        _ => panic!("a name"),
                    })
                    .collect::<Vec<_>>(),
            ),
            _ => Sections::all(),
        };
        let catalog = Catalog::new(sections);
        let widgets = catalog.widgets();
        let sorted = |names: &[&str]| {
            let mut out: Vec<Json> = names.iter().map(|n| Json::Str((*n).to_owned())).collect();
            out.sort_by_key(|j| format!("{j:?}"));
            Json::Arr(out)
        };
        let mut want_blocks = case.get("blocks").cloned().unwrap();
        if let Json::Arr(b) = &mut want_blocks {
            b.sort_by_key(|j| format!("{j:?}"));
        }
        assert_eq!(
            sorted(widgets.blocks),
            want_blocks,
            "blocks of {:?}",
            case.get("sections")
        );
        assert_eq!(Some(&sorted(widgets.inlines)), case.get("inlines"));
        assert_eq!(Some(&Json::Bool(widgets.colors)), case.get("colors"));
        let Some(Json::Str(prompt)) = case.get("prompt") else {
            panic!("a prompt")
        };
        assert_eq!(
            &catalog.prompt(),
            prompt,
            "the prompt of {:?}",
            case.get("sections")
        );
    }
}
