| Stream | Size | Reads | `flowdown` | `pulldown-cmark` | `pulldown-cmark, kept` | `comrak` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| reply, 2 KB | 2.3 KB | 73 | 147 µs | 222 µs | 264 µs | 857 µs |
| reply, 8 KB | 8.1 KB | 259 | 1.44 ms | 2.26 ms | 2.62 ms | 9.27 ms |
| reply, 32 KB | 34 KB | 1088 | 31 ms | 48 ms | 53 ms | 193 ms |
| reply, 128 KB | 128 KB | 4098 | 453 ms | 692 ms | 766 ms | 2.86 s |

The slowest single read of each stream:

| Stream | `flowdown` | `pulldown-cmark` | `pulldown-cmark, kept` | `comrak` |
| --- | ---: | ---: | ---: | ---: |
| reply, 2 KB | 4.08 µs | 6.54 µs | 7.92 µs | 26 µs |
| reply, 8 KB | 13 µs | 20 µs | 22 µs | 78 µs |
| reply, 32 KB | 56 µs | 86 µs | 95 µs | 368 µs |
| reply, 128 KB | 241 µs | 365 µs | 408 µs | 1.55 ms |
