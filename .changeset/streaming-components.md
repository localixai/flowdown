---
'@localix-ai/flowdown': patch
---

A long component streams like a long quote: one that holds a whole reply (a `<card>` with many
blocks inside) is read in pieces of 8 of its blocks, and the terminal keeps the rows of the parts
that did not change, so a token redraws the last part, not the card. The document no longer reads
the HTML a block leaves open from its first line again for every piece on every token, which made
a long card cubic to stream, and `<col>` holds what it holds up to its `</col>`. A row of columns
draws each column once: a `<row>` nested deep was drawn twice for each level. A run of dollars
with no closer of its length is text, all of it (`$$x$`), as in the Rust crate; a tag's dollars
are left as written, not escaped as prices.
