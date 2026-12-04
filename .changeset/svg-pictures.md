---
'@localix-ai/flowdown': minor
---

A model can draw a small schematic in its reply as a ```` ```svg ```` fence. `<Markdown pictures>` draws it as an image, kept to shapes, text and paint with no script, link or outside load, a small one beside the text after it; the new entry `@localix-ai/flowdown/pictures` that draws it is fetched with a document's first picture, and is passed as `pictures` to `renderToHtml`, `mount` and `defineMarkdownElement`. While the fence is written it holds a box of its size. Teach it with `answerFormatPrompt({ pictures: true })`; off by default, the fence stays code.
