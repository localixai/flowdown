| Text | Size | `flowdown` | at four times | grows | `pulldown-cmark` | at four times | grows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `[` again and again | 4.9 KB | 97 µs | 273 µs | 2.8x | 67 µs | 271 µs | 4.0x |
| `*a ` again and again | 15 KB | 114 µs | 452 µs | 4.0x | 143 µs | 588 µs | 4.1x |
| `**a` again and again | 15 KB | 111 µs | 438 µs | 4.0x | 160 µs | 1.17 ms | 7.3x |
| `_a_ *b* ` again and again | 39 KB | 435 µs | 2.35 ms | 5.4x | 569 µs | 3.14 ms | 5.5x |
| stars, a word, stars | 9.8 KB | 28 µs | 109 µs | 3.9x | 87 µs | 367 µs | 4.2x |
| brackets, a word, brackets | 9.8 KB | 80 µs | 303 µs | 3.8x | 152 µs | 617 µs | 4.1x |
| `[a](` again and again | 20 KB | 404 µs | 1.60 ms | 4.0x | 622 µs | 3.02 ms | 4.9x |
| `![[]()` again and again | 29 KB | 193 µs | 777 µs | 4.0x | 261 µs | 1.60 ms | 6.1x |
| `` `a `` again and again | 9.8 KB | 26 µs | 101 µs | 3.9x | 92 µs | 388 µs | 4.2x |
| backtick runs, each one longer | 4.9 KB | 4.27 µs | 14 µs | 3.4x | 9.15 µs | 21 µs | 2.3x |
| `<` again and again | 4.9 KB | 40 µs | 155 µs | 3.9x | 66 µs | 255 µs | 3.9x |
| `<!--` again and again | 20 KB | 0.81 µs | 3.15 µs | 3.9x | 0.80 µs | 2.97 µs | 3.7x |
| `&` again and again | 4.9 KB | 20 µs | 68 µs | 3.4x | 12 µs | 47 µs | 4.0x |
| backslashes | 4.9 KB | 16 µs | 54 µs | 3.5x | 21 µs | 81 µs | 3.8x |
| quotes inside quotes | 1.0 KB | 6.26 µs | 25 µs | 4.1x | 9.29 µs | 37 µs | 4.0x |
| lists inside lists | 1.0 KB | 0.57 µs | 2.08 µs | 3.6x | 1.08 µs | 4.08 µs | 3.8x |
| a table with cells missing | 1.7 KB | 16 µs | 60 µs | 3.7x | 871 µs | 5.49 ms | 6.3x |
| a definition, then its links | 1.2 KB | 15 µs | 58 µs | 3.9x | 23 µs | 68 µs | 3.0x |
| bare links | 54 KB | 16 µs | 65 µs | 4.0x | 13 µs | 53 µs | 4.0x |
| an address, then `)` again and again | 4.9 KB | 9.52 µs | 38 µs | 4.0x | 1.31 µs | 4.86 µs | 3.7x |
