# Parser speed

The parser alone, with no React and no DOM: how long each one takes to read a whole text once.
`bun run parse` in bench/ writes this file; [src/parse.ts](../src/parse.ts) says how it is
measured and [src/parsers.ts](../src/parsers.ts) how each parser is set up. The streaming
benchmark, React and the DOM included, is [latest.md](latest.md).

- **date:** 2026-12-26T00:36:42.326Z
- **commit:** 16451a1 (with uncommitted changes)
- **cpu:** Apple M5, 10 cores, darwin 25.6.0
- **runtimes:** bun 1.4.5 (JavaScriptCore), node 25.6.1 (V8)
- **runs:** 3, one process per parser and run; the median of the runs' median parse

## Throughput

Every text of the corpus read once, its bytes over its time, in MB (2²⁰ bytes) a second. Higher is
better.

### bun 1.4.5 (JavaScriptCore)

| Parser | Output | Throughput | flowdown is faster by |
| --- | --- | ---: | ---: |
| `flowdown` | tree | 219 MB/s | 1.0× |
| `flowdown → HTML` | html | 141 MB/s | 1.6× |

### node 25.6.1 (V8)

| Parser | Output | Throughput | flowdown is faster by |
| --- | --- | ---: | ---: |
| `flowdown` | tree | 253 MB/s | 1.0× |
| `flowdown → HTML` | html | 167 MB/s | 1.5× |

## Each text

The median time of one whole parse.

### bun 1.4.5

| Text | Size | `flowdown` | `flowdown → HTML` |
| --- | ---: | ---: | ---: |
| chat-5k | 5 KB | 0.02 ms | 0.03 ms |
| answer-20k | 20 KB | 0.07 ms | 0.11 ms |
| forms-20k | 20 KB | 0.13 ms | 0.17 ms |
| math-20k | 20 KB | 0.09 ms | 0.14 ms |
| code-50k | 48 KB | 0.02 ms | 0.03 ms |
| table-20k | 17 KB | 0.09 ms | 0.16 ms |
| long-100k | 98 KB | 0.42 ms | 0.65 ms |
| crlf-20k | 20 KB | 0.08 ms | 0.11 ms |
| footnotes-20k | 21 KB | 0.09 ms | 0.12 ms |
| answer-10k | 10 KB | 0.04 ms | 0.06 ms |
| answer-40k | 39 KB | 0.13 ms | 0.20 ms |
| commonmark-spec | 200 KB | 1.12 ms | 1.81 ms |

### node 25.6.1

| Text | Size | `flowdown` | `flowdown → HTML` |
| --- | ---: | ---: | ---: |
| chat-5k | 5 KB | 0.02 ms | 0.02 ms |
| answer-20k | 20 KB | 0.06 ms | 0.08 ms |
| forms-20k | 20 KB | 0.11 ms | 0.14 ms |
| math-20k | 20 KB | 0.08 ms | 0.10 ms |
| code-50k | 48 KB | 0.02 ms | 0.02 ms |
| table-20k | 17 KB | 0.08 ms | 0.12 ms |
| long-100k | 98 KB | 0.32 ms | 0.43 ms |
| crlf-20k | 20 KB | 0.06 ms | 0.08 ms |
| footnotes-20k | 21 KB | 0.07 ms | 0.09 ms |
| answer-10k | 10 KB | 0.03 ms | 0.04 ms |
| answer-40k | 39 KB | 0.11 ms | 0.14 ms |
| commonmark-spec | 200 KB | 1.05 ms | 1.75 ms |

## The parsers

| Parser | Version | Output | What it reads, set up as here |
| --- | --- | --- | --- |
| `flowdown` | 0.13.1 | tree | CommonMark, tables, task lists, strikethrough, bare links, footnotes |
| `flowdown → HTML` | 0.13.1 | html | CommonMark, tables, task lists, strikethrough, bare links, footnotes |

Raw HTML is passed through by all of them; none sanitizes. `flowdown` is the engine
`<Markdown>` runs, called directly: it is not a public entry of the package.
`mdast-util-from-markdown` is remark's parser, the one react-markdown and Streamdown run.
The two trees differ in one way that costs time: mdast gives every node its position in the
source, inline ones too, where flowdown's tree gives positions to blocks only.

## What each one read

Headings, code blocks, tables, rows, list items, strong, emphasis, strikethrough, footnote
references and checkboxes in each output, counted on the tree or the HTML, against
flowdown's tree. Only the differences are listed. In HTML a footnote's definition is a list
item, one more than a tree counts, and micromark heads the footnotes with a heading of its own;
marked reads no footnotes.

| Text | Parser | Counted vs flowdown |
| --- | --- | --- |
| footnotes-20k | `flowdown → HTML` | listItems 76 vs 75 |
