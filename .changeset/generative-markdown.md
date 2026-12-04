---
'@localix-ai/flowdown': minor
---

Generative Markdown: replies that colour words (`[words]{.blue}`), lay out components (`<card>`,
`<grid>`, `<metric />`, `<chart />`, `<slider />`, `<form>` and the page's own), keep state
(`<state>`, `<let>`, `{value}`), repeat and choose (`{#each}`, `{#if}`) and react to the reader
(`set`, `toggle`, `push`, `seq`, `send`, `app.*`), in one stream of text. New entries:
`@localix-ai/flowdown/widgets` (the extension, `widgetPrompt` with sections, the host's event and
policy types), `@localix-ai/flowdown/widgets/react` (`WidgetsProvider`, `widgetsComponents`),
`@localix-ai/flowdown/widgets/tui` (`createWidgetTerminal`) and `widgets.css`. The reader's actions
reach the host as typed events carrying the reply's id, through a policy that allows, denies or
asks. `composePrompt` (`@localix-ai/flowdown/prompt`) joins the dialect's prompt, the widgets' and
the host's own into one, saying no line twice. The terminal target draws components through a
`components` option. A reply streaming never shows a half-written tag, marker or colour.
