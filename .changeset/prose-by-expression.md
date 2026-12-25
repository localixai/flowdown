---
'@localix-ai/flowdown': patch
---

Replies stream and parse in less time, drawn the same.

- In React a token of a reply costs about two thirds of what it did, and in a list or a table that
  grows about half: the blocks, groups and items that stand are handed to React as the very same
  elements, and whether a reply holds HTML, a formula or a picture is asked of its new blocks alone.
- On a page with no framework a reply streams in about half the time: the page is patched from the
  first block that changed, and the parts of a long list or quote that stand are not compared again.
- A list and a quote are read a part at a time from the third part on, not from the seventeenth, and
  in a terminal the items that stand keep their rows: a long list streams there in a fifth of the time.
- What completes a reply's unfinished end finds its last line once, not ten times a token, and does
  not go up a table to its header for every token of a row.
- The parser searches prose for its next mark by an expression rather than a character at a time, and
  takes a paragraph as one cut of the document.

The entries that draw a reply are up to 1.4 KB larger.
