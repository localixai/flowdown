//! No text a model writes makes the runtime panic or run without end: expressions made of random
//! tokens, and replies made of random components and blocks of logic, computed and pressed, from
//! a fixed seed so a failure is found again.

use flowdown_widgets::{Catalog, Locals, Logic, Reply, Sections, Value};

/// A small generator with a fixed seed: the same soup every run.
struct Seed(u64);

impl Seed {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }

    fn pick<'a>(&mut self, from: &[&'a str]) -> &'a str {
        let at = usize::try_from(self.next() % from.len() as u64).unwrap_or(0);
        from[at]
    }
}

const TOKENS: [&str; 48] = [
    "n", "list", "s", "rec", "1", "0", "-1", "1e400", "0.5", "\"a\"", "`x${", "}`", "(", ")", "[",
    "]", "{", "}", ",", ".", "?.", "...", "+", "-", "*", "/", "%", "===", "!=", "<", "&&", "||",
    "??", "?", ":", "=>", "v", "map", "filter", "range", "join", "toFixed", "length", "set",
    "send", "app", "Math", "\\",
];

#[test]
fn no_expression_panics_or_runs_without_end() {
    let mut reply = Reply::new();
    reply.set("n", Value::Number(12.0));
    reply.set("s", Value::Text("text".into()));
    reply.set(
        "list",
        Value::list((0..50).map(|i| Value::Number(f64::from(i))).collect()),
    );
    reply.set("rec", Value::record([("a".to_owned(), Value::Number(1.0))]));
    let mut seed = Seed(0x9e37_79b9_7f4a_7c15);
    let started = std::time::Instant::now();
    for _ in 0..20_000 {
        let length = 1 + seed.next() % 24;
        let source: Vec<&str> = (0..length).map(|_| seed.pick(&TOKENS)).collect();
        let source = source.join(" ");
        let shown = reply.show(&source, &Locals::default());
        assert!(
            shown.len() <= 400_000,
            "{source:?} showed {} bytes",
            shown.len()
        );
    }
    assert!(
        started.elapsed().as_secs() < 60,
        "the soup took {:?}",
        started.elapsed()
    );
}

const PARTS: [&str; 14] = [
    "<state n={1} list={range(3)} on={false} />\n\n",
    "<let twice={n * 2} />\n\n",
    "<card>\n<title>{twice}</title>\n</card>\n\n",
    "{#each list as v, i}\n<metric value={v * i} />\n{/each}\n\n",
    "{#if on}\nyes\n{:else}\nno {n}\n{/if}\n\n",
    "<button onpress={seq(set(n, n + 1), toggle(on), push(list, n))}>Go</button>\n\n",
    "<slider bind=\"n\" min=0 max={list.length} />\n\n",
    "{#each range(5000) as x}\n{x}\n{/each}\n\n",
    "<let loop={loop + 1} />\n\n",
    "{#each nope as x\n\n",
    "<button onpress={send(`n is ${n}`, { n, list })}>Send</button>\n\n",
    "[red]{.red} and {n + }\n\n",
    "<form onsubmit={send(\"a\")}>\n<input bind=\"name\" />\n",
    "</card>\n{/if}\n",
];

/// Every node of a reply walked as a host walks it: declared, computed and pressed.
#[expect(
    clippy::wildcard_enum_match_arm,
    reason = "only the kinds that hold logic are walked differently; any other is walked through"
)]
fn walk(node: flowdown::Node<'_>, reply: &mut Reply, locals: &Locals, depth: usize) {
    if depth > 40 {
        return;
    }
    match node.kind() {
        flowdown::Kind::Component => {
            reply.declare(node, locals);
            let _ = reply.attribute(node, "value", locals);
            if let Some(action) = reply.action(node, "onpress", locals) {
                let _ = reply.press(&action);
            }
        }
        flowdown::Kind::Value => {
            let _ = reply.show(node.text(), locals);
        }
        flowdown::Kind::Logic => {
            if let Logic::Each { items, item, .. } = reply.logic(node, locals) {
                for value in items.into_iter().take(3) {
                    let inner = locals.with(&item, value);
                    for child in node.children() {
                        walk(child, reply, &inner, depth + 1);
                    }
                }
                return;
            }
        }
        _ => {}
    }
    for child in node.children() {
        walk(child, reply, locals, depth + 1);
    }
}

#[test]
fn no_reply_panics_when_walked_and_pressed() {
    let catalog = Catalog::new(Sections::all());
    let mut seed = Seed(0x2545_f491_4f6c_dd1d);
    for _ in 0..500 {
        let count = 1 + seed.next() % 10;
        let text: String = (0..count).map(|_| seed.pick(&PARTS)).collect();
        let doc = flowdown::parse_widgets(&text, &catalog.widgets());
        let mut reply = Reply::new();
        for _ in 0..2 {
            reply.begin();
            walk(doc.root(), &mut reply, &Locals::default(), 0);
        }
    }
}
