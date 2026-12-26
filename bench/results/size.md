# Bundle size

What a page downloads for each library, without React. `bun run size` in bench/ writes this file; [src/size.ts](../src/size.ts) says how it is measured.

| | At once (gzip) | On demand (gzip) | Minified, all |
| --- | --- | --- | --- |
| flowdown | 43.8 KB (budget 88 KB) | 77.4 KB | 303 KB |
| flowdown + highlight | 55.2 KB | 77.4 KB | 336 KB |
| @localix-ai/flowdown/stream | 9.5 KB | — | 22 KB |
| react-markdown + remark-gfm | 50.0 KB | — | 167 KB |
| streamdown | 155.5 KB | 0.4 KB | 522 KB |
| markdown-to-jsx | 31.0 KB | — | 85 KB |
| markstream-react | 211.5 KB | 8.3 KB | 668 KB |
| marked-react | 26.9 KB | — | 70 KB |
