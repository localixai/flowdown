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
        reply.begin();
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

/// `tags` declared, then `source` computed, shown, written as JSON and dropped, on a thread with a
/// quarter of the stack a thread has by default: what a reply may recurse has to fit there.
#[expect(
    clippy::unwrap_used,
    reason = "a thread that did not start or panicked fails the test"
)]
fn on_a_small_stack(tags: &str, source: &str) -> String {
    let (tags, source) = (tags.to_owned(), source.to_owned());
    std::thread::Builder::new()
        .stack_size(512 * 1024)
        .spawn(move || {
            let catalog = Catalog::new(Sections::all());
            let doc = flowdown::parse_widgets(&tags, &catalog.widgets());
            let mut reply = Reply::new();
            let here = Locals::default();
            for block in doc.blocks() {
                reply.declare(block, &here);
            }
            let value = reply.value(&source, &here);
            let _ = value.as_ref().map(Value::json);
            value.map(|v| v.shown()).unwrap_or_default()
        })
        .unwrap()
        .join()
        .unwrap()
}

#[test]
fn a_function_that_calls_itself_ends_in_a_blank() {
    let deep = format!("{}f(){}", "(".repeat(50), ")".repeat(50));
    let nested = format!("{}f(){}", "[1].map(v => ".repeat(20), ")".repeat(20));
    let written = format!("{}f(){}", "`${".repeat(20), "}`".repeat(20));
    let around = |open: &str, shut: &str| {
        let open = open.repeat(20);
        format!("v => {open}f(1){}", shut.repeat(20))
    };
    for body in [
        "() => f()",
        "n => n * f(n - 1)",
        "() => [f()]",
        "() => ({ a: f() })",
        "() => [1].map(f)",
        "() => [1].reduce(f, 0)",
        "() => seq(f())",
        "() => Math.max(f())",
        "() => g()",
        &format!("() => {deep}"),
        &format!("() => {nested}"),
        &format!("() => {written}"),
        &around("seq(", ")"),
        &around("send(", ")"),
        &around("send(\"\", ", ")"),
        &around("set(n, ", ")"),
        &around("app.f(", ")"),
        &around("Math.max(", ")"),
        &around("max(", ")"),
        &around("\"a\".replace(\"a\", ", ")"),
        &around("[1].concat(", ")"),
        &around("(v => v)(", ")"),
        &around("[1].map(v => ", ")"),
        &around("[1].filter(v => ", ")"),
        &around("[1].reduce((a, v) => ", ")"),
        &around("[...", "]"),
        &around("({ a: ", " })"),
        &around("({ ...", " })"),
        &around("[0][", "]"),
        &around("1 + ", ""),
        &around("1 && ", ""),
        &around("null ?? ", ""),
        &around("1 ? ", " : 0"),
        &around("-", ""),
        &around("(() => ", ")()"),
    ] {
        let tags = format!("<let f={{{body}}} />\n\n<let g={{() => f()}} />\n");
        assert_eq!(on_a_small_stack(&tags, "f(1)"), "", "{body}");
    }
    let factorial = "<let f={n => n < 2 ? 1 : n * f(n - 1)} />\n";
    assert_eq!(on_a_small_stack(factorial, "f(10)"), "3628800");
}

#[test]
fn a_long_chain_of_names_or_operators_ends() {
    let lets = |body: &dyn Fn(usize) -> String| -> String {
        (1..4000)
            .map(|i| format!("<let a{i}={{{}}} />\n\n", body(i)))
            .collect::<Vec<_>>()
            .concat()
    };
    let chain = lets(&|i| format!("a{}", i - 1));
    assert_eq!(on_a_small_stack(&chain, "a3999"), "");
    let calls = lets(&|i| format!("() => a{}()", i - 1));
    assert_eq!(on_a_small_stack(&calls, "a3999()"), "");
    // Each name read twice by the next: two to the power of forty steps, were each given fuel anew.
    let doubled = (1..=40)
        .map(|i| format!("<let a{i}={{a{0} + a{0}}} />\n\n", i - 1))
        .collect::<Vec<_>>()
        .concat();
    let started = std::time::Instant::now();
    on_a_small_stack(&format!("<state a0={{1}} />\n\n{doubled}"), "a40");
    assert!(started.elapsed().as_secs() < 5, "{:?}", started.elapsed());
    for source in [
        format!("1{}", "+1".repeat(1999)),
        format!("f{}", "()".repeat(1999)),
        format!("f{}", "[0]".repeat(1300)),
        format!("{}1{}", "(".repeat(63), ")".repeat(63)),
        format!("{}{}", "[".repeat(64), "]".repeat(64)),
    ] {
        on_a_small_stack("<let f={() => f} />\n", &source);
    }
}

#[test]
fn a_value_nests_and_holds_no_more_than_its_limits() {
    for step in [
        "[a]",
        "({ a })",
        "() => a",
        "set(n, a)",
        "push(n, a)",
        "send(\"\", { a })",
        "app.f(a)",
        "seq(a, set(n, 1))",
        "[a, a]",
        "[].concat([[a]])",
        "[1].map(v => a)",
    ] {
        let step = if step.starts_with("() =>") {
            format!("({step})")
        } else {
            step.to_owned()
        };
        let source = format!(
            "range(4).reduce((b, i) => range(9000).reduce((a, x) => {step}, b), set(n, 1))"
        );
        assert_eq!(on_a_small_stack("", &source), "", "{step}");
    }
}

/// What `source` comes to, a new reply's; it must end in a moment.
fn soon(source: &str) -> Option<Value> {
    let started = std::time::Instant::now();
    let value = Reply::new().value(source, &Locals::default());
    let took = started.elapsed();
    assert!(took.as_secs() < 5, "{source} took {took:?}");
    value
}

#[test]
fn what_an_expression_goes_through_and_copies_is_paid_for() {
    for source in [
        "range(1e17, 1e17 + 100)",
        "[\"\".padStart(100000, \"1\")].map(s => range(9999).map(i => +s).length)",
        "[[\"\".padStart(100000, \"1\")]].map(l => range(9999).map(i => sum(l)).length)",
        // A text is copied where it is read: these held a gigabyte, and ten.
        "[\"\".padStart(100000, \"1\")].map(s => range(9999).map(i => [s, s, s, s, s, s, s, s, s, s]).length)",
        "[\"\".padStart(100000, \"1\")].map(s => range(9999).map(i => () => i).length)",
        "[[\"\".padStart(100000, \"1\")]].map(l => range(9999).map(i => l.slice(0)).length)",
    ] {
        assert!(soon(source).is_none(), "{source}");
    }
    // A list is read as a number without being written out.
    let wide = vec!["l"; 19].join(", ");
    let list =
        format!("[range(10000)].map(l => [{wide}]).map(l => range(9999).map(i => +l).length)");
    assert_eq!(soon(&list).map(|v| v.shown()).as_deref(), Some("9999"));
}

#[test]
fn what_a_frame_draws_is_paid_for_in_all() {
    let catalog = Catalog::new(Sections::all());
    let doubled: String = (1..=40)
        .map(|i| format!("<let a{i}={{a{0} + a{0}}} />\n\n", i - 1))
        .collect::<Vec<_>>()
        .concat();
    let text = format!("<state a0={{1}} />\n\n{doubled}");
    let doc = flowdown::parse_widgets(&text, &catalog.widgets());
    let mut reply = Reply::new();
    let here = Locals::default();
    let started = std::time::Instant::now();
    for _ in 0..2 {
        reply.begin();
        for block in doc.blocks() {
            reply.declare(block, &here);
        }
        // The frame's fuel is whole again.
        assert_eq!(reply.show("a10", &here), "1024");
        for _ in 0..1000 {
            assert_eq!(reply.show("a40", &here), "");
        }
        assert_eq!(reply.show("a0", &here), "", "nothing is left of the frame");
    }
    assert!(started.elapsed().as_secs() < 10, "{:?}", started.elapsed());
}
