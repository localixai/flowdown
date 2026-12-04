//! Exam (protected): the crate reads Generative Markdown as the npm package does. Every widget
//! case of `spec/forms/spec.txt` (`example widgets`) is read with `parse_widgets` and printed as
//! the file prints it (`packages/flowdown/test/exam/print.ts` prints the package's tree alike),
//! and any text stays a document read in time that grows with it.
//!
//! Each check writes `ok <name>` or `fail <name>` to the file `FLOWDOWN_EXAM_REPORT` names, when
//! it is set, so a score counts every case on its own.

use std::fmt::Write as _;
use std::io::Write as _;
use std::time::{Duration, Instant};

use flowdown::{Attribute, Document, Kind, Node, Widgets, parse_widgets};

const SPEC: &str = include_str!("../../../spec/forms/spec.txt");

const FENCE: &str = "````````````````````````````````";

/// flowdown's primitives that open a block, and the page's own `case`.
const BLOCKS: &[&str] = &[
    "state",
    "let",
    "card",
    "row",
    "col",
    "grid",
    "grid-item",
    "divider",
    "title",
    "caption",
    "metric",
    "progress",
    "chart",
    "slider",
    "input",
    "switch",
    "button",
    "pressable",
    "form",
    "textarea",
    "radio-group",
    "radio",
    "checkbox",
    "case",
];

/// The components inside a line: flowdown's `badge` and the page's own `word`.
const INLINES: &[&str] = &["badge", "word"];

const CATALOG: Widgets<'static> = Widgets {
    blocks: BLOCKS,
    inlines: INLINES,
    colors: true,
};

/// Writes one result to the report, when a score asked for one.
fn record(name: &str, ok: bool) {
    let Some(path) = std::env::var_os("FLOWDOWN_EXAM_REPORT") else {
        return;
    };
    let line = format!("{} {name}\n", if ok { "ok" } else { "fail" });
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
    {
        let _ = file.write_all(line.as_bytes());
    }
}

/// The widget cases: their number in the file, and the text with what it prints.
fn cases() -> Vec<(usize, String, String)> {
    let mut found = Vec::new();
    let mut number = 0;
    let mut lines = SPEC.split_inclusive('\n');
    while let Some(line) = lines.next() {
        let Some(tag) = line.trim_end().strip_prefix(FENCE) else {
            continue;
        };
        let Some(tag) = tag.strip_prefix(" example") else {
            continue;
        };
        number += 1;
        let (mut markdown, mut printed) = (String::new(), String::new());
        for line in lines.by_ref().take_while(|line| line.trim_end() != ".") {
            markdown.push_str(&line.replace('\u{2192}', "\t"));
        }
        for line in lines.by_ref().take_while(|line| line.trim_end() != FENCE) {
            printed.push_str(&line.replace('\u{2192}', "\t"));
        }
        if tag.trim() == "widgets" {
            found.push((number, markdown, printed));
        }
    }
    found
}

/// `text` quoted as JSON quotes it.
fn quoted(text: &str, out: &mut String) {
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            c if u32::from(c) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", u32::from(c));
            }
            c => out.push(c),
        }
    }
    out.push('"');
}

fn component(node: Node<'_>, out: &mut String) {
    let _ = write!(out, "component {}", node.name());
    for (key, value) in node.attributes() {
        out.push(' ');
        match value {
            Attribute::Text(text) => {
                out.push_str(key);
                out.push('=');
                quoted(text, out);
            }
            Attribute::Word(word) => {
                let _ = write!(out, "{key}={word}");
            }
            Attribute::Expr(expr) => {
                let _ = write!(out, "{key}={{{expr}}}");
            }
            Attribute::Flag => out.push_str(key),
        }
    }
}

/// The node's own line, or `None` for text, which is joined with the text beside it.
#[expect(
    clippy::wildcard_enum_match_arm,
    reason = "the outline names the kinds the widget cases hold; any other prints its debug name"
)]
fn head(node: Node<'_>, out: &mut String) {
    match node.kind() {
        Kind::Paragraph => out.push_str("paragraph"),
        Kind::Heading(level) => {
            let _ = write!(out, "heading {level}");
        }
        Kind::List { ordered, .. } => out.push_str(if ordered { "list ordered" } else { "list" }),
        Kind::Item(_) => out.push_str("item"),
        Kind::Quote => out.push_str("quote"),
        Kind::CodeBlock => out.push_str("code block"),
        Kind::HtmlBlock | Kind::Html => {
            out.push_str("html ");
            quoted(node.text().trim_end(), out);
        }
        Kind::Rule => out.push_str("rule"),
        Kind::HardBreak => out.push_str("break"),
        Kind::Strong => out.push_str("strong"),
        Kind::Emphasis => out.push_str("emphasis"),
        Kind::Code => {
            out.push_str("code ");
            quoted(node.text(), out);
        }
        Kind::Link => {
            out.push_str("link ");
            quoted(node.dest(), out);
        }
        Kind::Component => component(node, out),
        Kind::Logic => {
            let _ = write!(out, "{} {}", node.name(), node.text());
        }
        Kind::Value => {
            let _ = write!(out, "value {{{}}}", node.text());
        }
        Kind::Color { mark } => {
            let hue = node.name();
            if hue.is_empty() {
                out.push_str("mark");
            } else {
                let _ = write!(out, "color {hue}{}", if mark { " mark" } else { "" });
            }
        }
        _ => {
            let _ = write!(out, "{:?}", node.kind());
        }
    }
}

fn line(depth: usize, text: &str, out: &mut String) {
    for _ in 0..depth {
        out.push_str("  ");
    }
    out.push_str(text);
    out.push('\n');
}

fn walk<'d>(nodes: impl Iterator<Item = Node<'d>>, depth: usize, out: &mut String) {
    let mut text: Option<String> = None;
    let flush = |text: &mut Option<String>, out: &mut String| {
        if let Some(run) = text.take() {
            let mut shown = String::from("text ");
            quoted(&run, &mut shown);
            line(depth, &shown, out);
        }
    };
    for node in nodes {
        if node.kind() == Kind::Text {
            text.get_or_insert_with(String::new).push_str(node.text());
            continue;
        }
        if node.kind() == Kind::SoftBreak {
            text.get_or_insert_with(String::new).push('\n');
            continue;
        }
        flush(&mut text, out);
        let mut own = String::new();
        head(node, &mut own);
        line(depth, &own, out);
        if node.kind() == Kind::Logic {
            let mut branches = node.children();
            let then = branches.next();
            let other = branches.next();
            line(depth + 1, "then", out);
            if let Some(then) = then {
                walk(then.children(), depth + 2, out);
            }
            if let Some(other) = other.filter(|other| other.children().next().is_some()) {
                line(depth + 1, "else", out);
                walk(other.children(), depth + 2, out);
            }
            continue;
        }
        if !matches!(
            node.kind(),
            Kind::CodeBlock | Kind::Code | Kind::Html | Kind::HtmlBlock
        ) {
            walk(node.children(), depth + 1, out);
        }
    }
    flush(&mut text, out);
}

fn outline(doc: &Document<'_>) -> String {
    let mut out = String::new();
    walk(doc.blocks(), 0, &mut out);
    if out.is_empty() {
        out.push_str("(empty)\n");
    }
    out
}

#[test]
fn spec_cases_read_as_the_file_prints_them() {
    let cases = cases();
    assert!(cases.len() >= 38, "found {} widget cases", cases.len());
    let mut failed = Vec::new();
    for (number, markdown, printed) in &cases {
        let read = outline(&parse_widgets(markdown, &CATALOG));
        let ok = &read == printed;
        record(&format!("spec #{number}"), ok);
        if !ok {
            failed.push(format!(
                "#{number}\n{markdown}--- expected\n{printed}--- read\n{read}"
            ));
        }
    }
    assert!(failed.is_empty(), "{}", failed.join("\n"));
}

/// Checks `body` and records it under `name`: the test then asserts what it returned.
fn check(
    name: &str,
    body: impl FnOnce() -> Result<(), String> + std::panic::UnwindSafe,
) -> Result<(), String> {
    let result = std::panic::catch_unwind(body).unwrap_or_else(|_| Err("panicked".to_owned()));
    record(name, result.is_ok());
    result.map_err(|why| format!("{name}: {why}"))
}

/// A small generator of its own, seeded: the same texts on every run.
struct Seeded(u64);

impl Seeded {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn pick<'a>(&mut self, from: &[&'a str]) -> &'a str {
        let at = usize::try_from(self.next() % (from.len() as u64)).unwrap_or(0);
        from[at]
    }
}

const PIECES: &[&str] = &[
    "<card>",
    "</card>",
    "<card title=\"a\" ",
    "<slider bind=\"x\" min=1 />",
    "<button onpress={set(n, n + 1)}>",
    "</button>",
    "<row>",
    "</row>",
    "<badge>",
    "</badge>",
    "{#each xs as x, i}",
    "{#if a > b}",
    "{:else}",
    "{/each}",
    "{/if}",
    "{x.y}",
    "{",
    "}",
    "[word]{.blue}",
    "[w]{.",
    "]{",
    "\n",
    "\n\n",
    "    ",
    "text ",
    "**b** ",
    "```\n",
    "<div>",
    "\"",
    "'",
    "=",
    "\u{3c4}\u{3bf}\u{3bd}",
    "\u{1f600}",
    "> ",
    "- ",
];

#[test]
fn any_text_is_a_document() {
    let result = check("any text is a document", || {
        let mut seed = Seeded(0x9e37_79b9_7f4a_7c15);
        let started = Instant::now();
        for _ in 0..3000 {
            let mut text = String::new();
            for _ in 0..(seed.next() % 60) {
                text.push_str(seed.pick(PIECES));
            }
            let doc = parse_widgets(&text, &CATALOG);
            let _ = outline(&doc);
            // Every prefix on a character's boundary, as a stream cuts it.
            for (at, _) in text.char_indices().step_by(7) {
                let _ = outline(&parse_widgets(text.get(..at).unwrap_or(""), &CATALOG));
            }
        }
        if started.elapsed() > Duration::from_secs(60) {
            return Err(format!("took {:?}", started.elapsed()));
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
}

/// How long reading `text` takes, the median of five.
fn timed(text: &str) -> Duration {
    let mut times: Vec<Duration> = (0..5)
        .map(|_| {
            let started = Instant::now();
            let doc = parse_widgets(text, &CATALOG);
            assert!(doc.blocks().next().is_some());
            started.elapsed()
        })
        .collect();
    times.sort();
    times[2]
}

#[test]
fn deep_nesting_is_bounded() {
    let result = check("deep nesting is bounded", || {
        for text in [
            "<card>\n".repeat(20_000),
            "{#if a}\n".repeat(20_000),
            "<row><card>".repeat(10_000),
            format!("{}x{}", "<badge>".repeat(10_000), "</badge>".repeat(10_000)),
        ] {
            let started = Instant::now();
            let _ = outline(&parse_widgets(&text, &CATALOG));
            if started.elapsed() > Duration::from_secs(10) {
                return Err(format!("{} bytes took {:?}", text.len(), started.elapsed()));
            }
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
}

const UNIT: &str = "## Lesson\n\nThe article [ton]{.blue} and [o]{.green .mark}.\n\n<state flow={10} />\n<card title=\"Water\">\n<slider bind=\"flow\" min=2 max=20 />\n<metric label=\"Cost\" value={flow * 2} />\n{#each [1, 2, 3] as x, i}\n- Item {x}\n{/each}\n{#if flow > 5}\nToo much.\n{:else}\nFine.\n{/if}\n<row><button onpress={set(flow, flow + 1)}>More</button><button>Less</button></row>\n</card>\n\nA paragraph with <badge color=green>A2</badge> and **bold**.\n\n";

#[test]
fn time_grows_with_the_text() {
    let result = check("time grows with the text", || {
        let small = UNIT.repeat(50_000 / UNIT.len());
        let large = UNIT.repeat(200_000 / UNIT.len());
        let (a, b) = (timed(&small), timed(&large));
        let ratio = b.as_secs_f64() / a.as_secs_f64().max(1e-6);
        if ratio > 6.0 {
            return Err(format!(
                "4x the text took {ratio:.1}x the time ({a:?} -> {b:?})"
            ));
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
}

#[test]
fn colours_are_read_only_when_asked() {
    let result = check("colours are read only when asked", || {
        let off = Widgets {
            blocks: BLOCKS,
            inlines: INLINES,
            colors: false,
        };
        let read = outline(&parse_widgets("A [word]{.blue} here.\n", &off));
        if read == "paragraph\n  text \"A [word]{.blue} here.\"\n" {
            Ok(())
        } else {
            Err(read)
        }
    });
    assert!(result.is_ok(), "{result:?}");
}

#[test]
fn only_the_names_given_are_components() {
    let result = check("only the names given are components", || {
        let few = Widgets {
            blocks: &["card"],
            inlines: &[],
            colors: true,
        };
        let read = outline(&parse_widgets(
            "<card>\nIn.\n</card>\n\n<slider bind=\"x\" />\n\nA <badge>b</badge>.\n",
            &few,
        ));
        let expected = "component card\n  paragraph\n    text \"In.\"\nhtml \"<slider bind=\\\"x\\\" />\"\nparagraph\n  text \"A \"\n  html \"<badge>\"\n  text \"b\"\n  html \"</badge>\"\n  text \".\"\n";
        if read == expected { Ok(()) } else { Err(read) }
    });
    assert!(result.is_ok(), "{result:?}");
}

#[test]
fn a_reply_without_widgets_reads_as_parse_does() {
    let result = check("a reply without widgets reads as parse does", || {
        let text = "# Title\n\nSome **text** with <span>html</span> and {braces}.\n\n- a\n- b\n\n<div>\nblock\n</div>\n";
        let plain = outline(&flowdown::parse(text));
        let widgets = outline(&parse_widgets(text, &CATALOG));
        if plain == widgets {
            Ok(())
        } else {
            Err(format!("parse:\n{plain}parse_widgets:\n{widgets}"))
        }
    });
    assert!(result.is_ok(), "{result:?}");
}
