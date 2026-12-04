//! The lines that teach a model Generative Markdown, word for word the npm package's
//! `widgetPrompt` (the wording models followed best in the experiment of 2026-12-03: tags over
//! directives, every rule a line), composed after the dialect's own as `composePrompt` composes
//! them: a line said before is not said again. `tests/vectors.rs` holds both to the package's.

use crate::catalog::{Section, Sections};

/// The line both this prompt and the dialect's open with: composed, they say it once.
const BASE: &str = "Replies render as GitHub Markdown.";

/// The palette's hues, for the colours' line.
const PALETTE: &str = "red, orange, yellow, green, teal, blue, purple, pink, gray";

/// A section's lines; `has` says which others were chosen beside it.
fn lines(section: Section, sections: Sections) -> Vec<String> {
    match section {
        Section::Colors => vec![format!(
            "- Colour a few words with `[words]{{.blue}}` ({PALETTE}; add `.mark` for a highlight). One meaning, one colour, said once. Never decorate."
        )],
        Section::Layout => vec!["- Layout: `<card>` (`size=sm` for a tool like a calculator; a card inside a card is a screen), `<row>`, `<col>`, `<grid columns=2>` with `<grid-item span=2>`, `<divider />`. Text: `<title size=xl align=end>`, `<caption>`, `<badge color=green>new</badge>`.".into()],
        Section::Figures => vec!["- Figures: `<metric label=\"…\" value={…} unit=\"…\" />`, `<progress value={…} max={…} />`, `<chart type=line x=\"key\" y=\"key\" data={[…]} />` (never draw a chart by hand).".into()],
        Section::Input => vec!["- Input: `<slider bind=\"name\" min=… max=… step=… label=\"…\" />`, `<input bind=\"name\" label=\"…\" placeholder=\"…\" />`, `<textarea bind=\"name\" rows=3 placeholder=\"…\" />`, `<switch bind=\"name\" label=\"…\" />`, `<button onpress={…}>Label</button>` (`variant=solid|soft|ghost`, `size=lg` for keypad keys), `<pressable onpress={…}>…</pressable>` (an area pressed as a whole: a card that turns over).".into()],
        Section::Forms => {
            let known = if sections.has(Section::State) {
                "Put what you already know about the reader into `<state>` so the fields arrive filled; leave"
            } else {
                "Leave"
            };
            vec![format!(
                "- A questionnaire: `<form onsubmit={{send(\"My answers\", {{ name, langs }})}}>` with its fields (`<input bind=\"name\" label=\"…\" />`, `<textarea bind=\"note\" rows=3 />`), then `<button submit>Send</button>` and `</form>`; one of several: `<radio-group bind=\"name\">` with `<radio value=\"…\">…</radio>`; several: `<checkbox bind=\"list\" value=\"…\">…</checkbox>`. {known} the rest empty with a `placeholder`."
            )]
        }
        Section::State => vec![
            "- State: `<state name={value} other={value} />` declares variables before they are used; `<let name={expression} />` computes a value from them, and may be a function: `<let press={v => …} />`. Inside a component, `{expression}` shows a value.".into(),
            "- Expressions are JavaScript expressions only: arithmetic, comparisons, `?:`, `??`, template strings, `.toFixed(2)`, `.map(x => …)`, `.filter`, `.includes`, `String()`, `Number()`, `range(a, b, step)`, `round`, `min`, `max`, `sum`. No statements and no assignment.".into(),
        ],
        Section::Logic => vec!["- Repetition and choice: `{#each list as item, i}…{/each}`, `{#if test}…{:else}…{/if}`, each marker alone on its line.".into()],
        Section::Actions => vec!["- Actions in `onpress`: `set(name, value)`, `toggle(name)`, `push(name, value)`, `seq(a, b, …)` (all read the values from before the press), `send(\"text\")` sends the reader's message to you and `send(\"text\", { name, age })` adds those values as data. Lists and records grow by spread: `set(known, [...known, i])`.".into()],
        Section::Practice => vec!["- Practice from data (cards, quizzes, steps): keep the items in one list and the position in a number; show `cards[i]` and move with `set(i, (i + 1) % cards.length)`. Offer next steps as buttons that `send(\"…\")`.".into()],
    }
}

/// The components' section alone, as `widgetPrompt({}, { sections })` writes it.
fn widget_prompt(sections: Sections) -> String {
    let mut rules: Vec<String> = sections.iter().flat_map(|s| lines(s, sections)).collect();
    rules.push("- Tables, steps, tabs, callouts and code stay Markdown.".into());
    let intro = format!(
        "{BASE}\nWhere a reply is better shown than told, use the components below: lowercase tags with Markdown inside them. Only these names exist; any other tag prints as text. Write them unindented."
    );
    ["# Components".to_owned(), intro, rules.join("\n")].join("\n\n")
}

/// The dialect's prompt and the components' of `sections`, composed.
pub(crate) fn prompt(sections: Sections) -> String {
    compose(&[flowdown::prompt(), &widget_prompt(sections)])
}

/// Parts joined in order with a blank line between, a line said in an earlier part left out of a
/// later one, as `composePrompt` joins them.
fn compose(parts: &[&str]) -> String {
    let mut said: Vec<&str> = vec![];
    let mut out: Vec<String> = vec![];
    for part in parts {
        let part = part.trim();
        if part.is_empty() {
            continue;
        }
        let lines: Vec<&str> = part.split('\n').collect();
        let kept: Vec<&str> = lines
            .iter()
            .copied()
            .filter(|line| line.trim().is_empty() || !said.contains(line))
            .collect();
        said.extend(lines);
        let mut joined = kept.join("\n");
        while joined.contains("\n\n\n") {
            joined = joined.replace("\n\n\n", "\n\n");
        }
        out.push(joined.trim().to_owned());
    }
    out.join("\n\n")
}
