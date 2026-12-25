---
'@localix-ai/flowdown': patch
---

A reply that holds tables or code costs Chromium about a quarter less on every frame while it grows,
and about a third less when the code is highlighted. Each such block is a stacking context now
(`isolation: isolate`), so the browser takes its picture from the last frame as a whole instead of
going through its cells and words again. It looks the same; `isolation: auto` on `pre` and `.fd-table`
gives the old way back.
