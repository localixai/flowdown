# One block that grows

flowdown 0.13.1, Apple M5, darwin, bun 1.4.5, 2026-12-26. From
[`src/growth.ts`](../src/growth.ts): each shape streamed at two sizes four times apart, 20
characters an update; the exponent is 1 when an update costs the end of the block, 2 when it
reads the whole block again.

| Shape | Target | Characters | Whole stream | Exponent |
| --- | --- | ---: | ---: | ---: |
| code | tui | 11503 → 46603 | 3.1 → 17.8 ms | 1.26 |
| code | tui + highlight | 11503 → 46603 | 6.7 → 30.7 ms | 1.1 |
| code | dom | 11503 → 46603 | 2.7 → 9.2 ms | 0.88 |
| code | dom + highlight | 11503 → 46603 | 16.5 → 66.2 ms | 1 |
| table | tui | 4235 → 16912 | 4.8 → 18.6 ms | 0.98 |
| table | dom | 4235 → 16912 | 2.4 → 13 ms | 1.23 |
| list | tui | 5629 → 22689 | 5.1 → 25.3 ms | 1.16 |
| list | dom | 5629 → 22689 | 3.8 → 20.7 ms | 1.22 |
| quote | tui | 3311 → 13271 | 3.7 → 24.8 ms | 1.38 |
| quote | dom | 3311 → 13271 | 2.1 → 11.6 ms | 1.23 |
| paragraph | tui | 4739 → 18959 | 4.4 → 38 ms | 1.56 |
| paragraph | dom | 4739 → 18959 | 1.5 → 10.7 ms | 1.43 |
