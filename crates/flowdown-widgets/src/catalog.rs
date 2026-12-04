//! The parts of Generative Markdown a host chooses to read and teach (`Section`), and the tags
//! each brings: a primitive is read only with a section that teaches it, as the npm package's
//! `widgets({ sections })` reads it, so a model is told of exactly what will be drawn.

use flowdown::Widgets;

/// A part of Generative Markdown, in the order the prompt teaches them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Section {
    /// `[words]{.blue}`.
    Colors,
    /// `<card>`, `<row>`, `<grid>`, `<title>`, `<badge>`…
    Layout,
    /// `<metric>`, `<progress>`, `<chart>`.
    Figures,
    /// `<slider>`, `<input>`, `<switch>`, `<button>`…
    Input,
    /// `<form>`, `<radio-group>`, `<checkbox>`…
    Forms,
    /// `<state>`, `<let>` and `{values}`.
    State,
    /// `{#each}` and `{#if}`.
    Logic,
    /// What `onpress` may do: `set`, `toggle`, `push`, `seq`, `send`.
    Actions,
    /// Practice from data: cards, quizzes, steps.
    Practice,
}

impl Section {
    /// Every section, in the prompt's order.
    pub const ALL: [Self; 9] = [
        Self::Colors,
        Self::Layout,
        Self::Figures,
        Self::Input,
        Self::Forms,
        Self::State,
        Self::Logic,
        Self::Actions,
        Self::Practice,
    ];

    /// Its name, as the npm package names it: `colors`, `layout`…
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Colors => "colors",
            Self::Layout => "layout",
            Self::Figures => "figures",
            Self::Input => "input",
            Self::Forms => "forms",
            Self::State => "state",
            Self::Logic => "logic",
            Self::Actions => "actions",
            Self::Practice => "practice",
        }
    }

    /// The section named `name`.
    #[must_use]
    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|s| s.name() == name)
    }

    /// The primitives it brings.
    const fn primitives(self) -> &'static [&'static str] {
        match self {
            Self::Layout => &[
                "card",
                "row",
                "col",
                "grid",
                "grid-item",
                "divider",
                "title",
                "caption",
                "badge",
            ],
            Self::Figures => &["metric", "progress", "chart"],
            Self::Input => &[
                "slider",
                "input",
                "textarea",
                "switch",
                "button",
                "pressable",
            ],
            Self::Forms => &[
                "form",
                "input",
                "textarea",
                "button",
                "radio-group",
                "radio",
                "checkbox",
            ],
            Self::State => &["state", "let"],
            Self::Colors | Self::Logic | Self::Actions | Self::Practice => &[],
        }
    }

    const fn bit(self) -> u16 {
        1 << (self as u16)
    }
}

/// Every primitive in the npm package's order, and whether it stands inside a line.
const PRIMITIVES: [(&str, bool); 24] = [
    ("state", false),
    ("let", false),
    ("card", false),
    ("row", false),
    ("col", false),
    ("grid", false),
    ("grid-item", false),
    ("divider", false),
    ("title", false),
    ("caption", false),
    ("badge", true),
    ("metric", false),
    ("progress", false),
    ("chart", false),
    ("slider", false),
    ("input", false),
    ("switch", false),
    ("button", false),
    ("pressable", false),
    ("form", false),
    ("textarea", false),
    ("radio-group", false),
    ("radio", false),
    ("checkbox", false),
];

/// A choice of sections.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Sections(u16);

impl Sections {
    /// Every section.
    #[must_use]
    pub const fn all() -> Self {
        Self(0x1ff)
    }

    /// No section: the dialect alone.
    #[must_use]
    pub const fn none() -> Self {
        Self(0)
    }

    /// The sections given.
    #[must_use]
    pub fn of(sections: &[Section]) -> Self {
        Self(sections.iter().fold(0, |bits, s| bits | s.bit()))
    }

    /// Whether `section` is chosen.
    #[must_use]
    pub const fn has(self, section: Section) -> bool {
        self.0 & section.bit() != 0
    }

    /// The chosen sections, in the prompt's order.
    pub fn iter(self) -> impl Iterator<Item = Section> {
        Section::ALL.into_iter().filter(move |s| self.has(*s))
    }
}

/// What a reply is read with for a choice of sections: the tags of the primitives they bring.
#[derive(Clone, Debug)]
pub struct Catalog {
    sections: Sections,
    blocks: Vec<&'static str>,
    inlines: Vec<&'static str>,
}

impl Catalog {
    /// The catalog of `sections`.
    #[must_use]
    pub fn new(sections: Sections) -> Self {
        let chosen = |name: &str| sections.iter().any(|s| s.primitives().contains(&name));
        let mut blocks = vec![];
        let mut inlines = vec![];
        for (name, inline) in PRIMITIVES {
            if chosen(name) {
                if inline {
                    inlines.push(name)
                } else {
                    blocks.push(name)
                }
            }
        }
        Self {
            sections,
            blocks,
            inlines,
        }
    }

    /// The sections it was made of.
    #[must_use]
    pub const fn sections(&self) -> Sections {
        self.sections
    }

    /// What `flowdown::parse_widgets` reads a reply with.
    #[must_use]
    pub fn widgets(&self) -> Widgets<'_> {
        Widgets {
            blocks: &self.blocks,
            inlines: &self.inlines,
            colors: self.sections.has(Section::Colors),
        }
    }

    /// The system prompt's section on the answer's forms, the dialect's and these components'
    /// together, each line once.
    #[must_use]
    pub fn prompt(&self) -> String {
        crate::prompt::prompt(self.sections)
    }
}

#[cfg(test)]
#[path = "catalog_tests.rs"]
mod tests;
