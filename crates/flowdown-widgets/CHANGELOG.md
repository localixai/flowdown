# Changelog

The Rust crate `flowdown-widgets`, released with `flowdown` by a tag `rust-v<version>`. The format
is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the crate follows
[Semantic Versioning](https://semver.org/).

## 0.3.0

### Added

- The runtime of Generative Markdown for Rust hosts: `Catalog` (the tags a choice of `Section`s
  reads and the prompt that teaches them), `Reply` (a reply's `<state>` and `<let>`, its values,
  blocks of logic and actions, and what a press asks of the host), `Value`, and expressions
  computed as the npm package computes them, held to its cases in `tests/vectors.json`.
