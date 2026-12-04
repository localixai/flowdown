---
'@localix-ai/flowdown': patch
---

Generative Markdown: a component that holds nothing (`<state>`, `<let>`, `<metric>`, `<slider>`, `<chart>` and the others the catalog marks `empty`) ends with its tag even when a model leaves out the `/>`, so one malformed tag no longer takes the rest of the reply. `<let rate = income > 0 ? savings / income * 100 : 0 />`, an assignment as a model may write it, reads as `<let rate={…} />`: the expression is the text up to the `/>` on its line.
