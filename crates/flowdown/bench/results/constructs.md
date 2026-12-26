| Construct | What is repeated | `flowdown` | `pulldown-cmark` | `pulldown-cmark, kept` | `comrak` |
| --- | --- | ---: | ---: | ---: | ---: |
| words | plain prose | 0.45 | 0.70 | 0.84 | 3.93 |
| paragraphs | a line, a blank line | 0.65 | 1.21 | 1.37 | 5.85 |
| strong | `**word**` | 3.33 | 4.57 | 5.14 | 16.16 |
| emphasis | `*word*` | 3.66 | 4.66 | 5.30 | 17.85 |
| strike | `~~word~~` | 3.34 | 4.58 | 5.07 | 14.53 |
| code | `` `word` `` | 1.38 | 3.20 | 3.61 | 8.78 |
| links | `[word](address)` | 1.76 | 2.69 | 2.98 | 7.22 |
| references | `&amp;` | 1.19 | 4.38 | 4.85 | 24.15 |
| snake_case | an underscore inside a word | 1.15 | 1.41 | 1.57 | 18.27 |
| bare links | `https://…` (only `flowdown` and `comrak` link them) | 0.90 | 0.65 | 0.76 | 11.78 |
| bullets | `- item` | 1.56 | 2.20 | 2.45 | 7.72 |
| ordered | `1. item` | 1.54 | 2.19 | 2.48 | 8.41 |
| tasks | `- [x] item` | 1.55 | 2.16 | 2.47 | 15.62 |
| quote | `> text` | 0.66 | 0.78 | 0.94 | 4.13 |
| headings | `## text` | 1.84 | 2.85 | 3.28 | 14.38 |
| fences | a fenced block of 4 lines | 0.57 | 0.85 | 0.94 | 6.13 |
| table | 400 rows of 3 cells | 1.62 | 2.78 | 3.46 | 17.79 |
| callouts | `> [!NOTE]` and its text | 1.63 | 1.95 | 2.24 | 8.14 |
| steps | `> [!STEPS]` and three steps | 4.93 | 6.99 | 7.89 | 25.03 |

Nanoseconds a byte of text; lower is faster.
