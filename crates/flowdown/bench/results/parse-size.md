# The whole text, read once

Apple M5, Darwin 25.6.0, rustc 1.100.0 (0ef1bc386 2026-11-09)

## Over the whole corpus

| Parser | Gives | Throughput | flowdown is faster by | Allocations | Allocated |
| --- | --- | ---: | ---: | ---: | ---: |
| `flowdown` | a tree | 198 MB/s | 1.0x | 88 | 4.4 MB |
| `flowdown, walked` | a tree, every node visited | 168 MB/s | 1.2x | 88 | 4.4 MB |
| `pulldown-cmark` | events, dropped | 186 MB/s | 1.1x | 262 | 5.2 MB |
| `pulldown-cmark, kept` | events in a `Vec` | 173 MB/s | 1.1x | 339 | 13 MB |
| `comrak` | a tree | 55 MB/s | 3.6x | 217,548 | 54 MB |

## Text by text: the time of one read

| Text | Size | `flowdown` | `flowdown, walked` | `pulldown-cmark` | `pulldown-cmark, kept` | `comrak` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| reply, 1 KB | 2.0 KB | 6.79 µs | 7.84 µs | 6.64 µs | 7.00 µs | 21 µs |
| reply, 8 KB | 8.5 KB | 57 µs | 69 µs | 61 µs | 64 µs | 181 µs |
| reply, 64 KB | 64 KB | 363 µs | 441 µs | 392 µs | 408 µs | 1.35 ms |
| reply, 512 KB | 512 KB | 3.12 ms | 3.65 ms | 3.29 ms | 3.58 ms | 11 ms |
| github, 64 KB | 64 KB | 342 µs | 414 µs | 370 µs | 389 µs | 1.20 ms |
| crdt.md | 76 KB | 117 µs | 134 µs | 124 µs | 127 µs | 505 µs |
| spec.txt | 200 KB | 566 µs | 650 µs | 624 µs | 646 µs | 2.44 ms |

## Text by text: allocations of one read (exact)

| Text | `flowdown` | `flowdown, walked` | `pulldown-cmark` | `pulldown-cmark, kept` | `comrak` |
| --- | ---: | ---: | ---: | ---: | ---: |
| reply, 1 KB | 9 / 16 KB | 9 / 16 KB | 9 / 23 KB | 15 / 33 KB | 311 / 48 KB |
| reply, 8 KB | 11 / 60 KB | 11 / 60 KB | 17 / 116 KB | 26 / 196 KB | 2,382 / 641 KB |
| reply, 64 KB | 17 / 373 KB | 17 / 373 KB | 31 / 429 KB | 43 / 1.0 MB | 16,793 / 4.8 MB |
| reply, 512 KB | 25 / 3.0 MB | 25 / 3.0 MB | 87 / 3.3 MB | 102 / 8.3 MB | 132,283 / 38 MB |
| github, 64 KB | 13 / 367 KB | 13 / 367 KB | 33 / 430 KB | 45 / 1.0 MB | 15,977 / 3.1 MB |
| crdt.md | 5 / 114 KB | 5 / 114 KB | 15 / 249 KB | 25 / 409 KB | 7,283 / 1.6 MB |
| spec.txt | 8 / 488 KB | 8 / 488 KB | 70 / 660 KB | 83 / 1.9 MB | 42,519 / 5.9 MB |

The texts:

- **reply, 1 KB**: a short answer.
- **reply, 8 KB**: an answer with its forms.
- **reply, 64 KB**: a long report.
- **reply, 512 KB**: far past what a model writes.
- **github, 64 KB**: the same, GitHub's Markdown only.
- **crdt.md**: pulldown-cmark's own benchmark text.
- **spec.txt**: the CommonMark specification.
