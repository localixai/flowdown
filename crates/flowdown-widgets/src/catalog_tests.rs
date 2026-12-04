use super::{Catalog, Section, Sections};

#[test]
fn a_section_brings_its_tags_alone() {
    let figures = Catalog::new(Sections::of(&[Section::Figures]));
    assert_eq!(figures.widgets().blocks, ["metric", "progress", "chart"]);
    assert!(figures.widgets().inlines.is_empty());
    assert!(!figures.widgets().colors);
    let all = Catalog::new(Sections::all());
    assert_eq!(all.widgets().inlines, ["badge"]);
    assert_eq!(Section::from_name("forms"), Some(Section::Forms));
    assert!(
        Catalog::new(Sections::none())
            .prompt()
            .contains("Tables, steps, tabs")
    );
}
