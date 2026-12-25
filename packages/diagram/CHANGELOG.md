# @localix-ai/diagram

## 0.1.1

- `toSVG(source, { colour })`: what each colour of the drawing is written as, so a page can choose it,
  `colour: (name, value) => `var(--brand-${name}, ${value})``. Without it nothing changes.
- The package ships without source maps: 1.03 → 0.34 MB unpacked.
- An emoji composed of several characters (a skin tone, a joined family, a keycap) takes two columns
  and is never cut between two rows; text after a combining mark on a page starts in its place.
- **A gantt chart's `dateFormat` cannot hold the page.** One that names a token twice (`xxxxxxxxxx`)
  took tens of seconds on one date. A format names each token once, a timestamp (`x`, `X`) stands
  alone, and it is at most 40 characters, a date 64; any other is read as no format, and its dates
  as ISO.

## 0.1.0

- **First version.** Every kind of Mermaid diagram, read and laid out once, drawn as SVG for a page
  (`toSVG`) and as rows for a terminal (`drawDiagram`, also `@localix-ai/diagram/terminal`). The
  terminal drawing came from `@localix-ai/flowdown/tui/diagram`, which now draws with this package.
