# Bundle size

What a page downloads for each library, without React. `bun run size` in bench/ writes this file; [src/size.ts](../src/size.ts) says how it is measured.

| | At once (gzip) | On demand (gzip) | Minified, all |
| --- | --- | --- | --- |
| flowdown | 42.4 KB (budget 88 KB) | 77.4 KB | 299 KB |
| flowdown + highlight | 53.8 KB | 77.4 KB | 332 KB |
| @localix-ai/flowdown/stream | 9.3 KB | — | 22 KB |
| react-markdown + remark-gfm | 50.0 KB | — | 167 KB |
| streamdown | 155.5 KB | 0.4 KB | 522 KB |
| markdown-to-jsx | 31.0 KB | — | 85 KB |
| markstream-react | 211.5 KB | 8.3 KB | 668 KB |
| marked-react | 26.9 KB | — | 70 KB |
