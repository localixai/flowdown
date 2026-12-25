---
title: Prompting
description:
  Teach a model the dialect with one function — what the prompt says, what it costs, where to put
  it, and how to keep it in step with the renderer.
---

# Prompting

A model writes the forms it was told about and no others. `@localix-ai/flowdown/prompt` holds the
instructions that teach it the dialect, ready to place in a system prompt:

```ts
import { answerFormatPrompt } from '@localix-ai/flowdown/prompt'

const system = ['You are a helpful assistant.', answerFormatPrompt()].join('\n\n')
```

The entry is plain text with no React and no DOM, so it runs on a server, in an edge function or in
a build script.

## What it costs

| Call                                            | Characters | Tokens, about |
| ----------------------------------------------- | ---------- | ------------- |
| `answerFormatPrompt()`                          | 2,020      | 500           |
| `answerFormatPrompt({ math: true, diagrams: true })` | 2,498 | 620           |

Tokens are estimated at four characters each; the exact count depends on the model's tokenizer.

The text is the same on every call with the same options. Place it in the stable part of the system
prompt, before anything that changes per request, and it stays inside a cached prompt prefix.

## What it says

The default prompt, in full:

```markdown
# Answer formatting
- Shape every reply with the forms in "Answer formatting": the reader sees them drawn, and a plain list or table where a form fits is a formatting defect.
Replies render as GitHub Markdown.
The forms below come on top of it; the user's style preferences override them.
Match the content to the first form that fits; a table or list is the fallback. Write a marker as its own quote line, the content unquoted after it.
- Lead with the answer. Short replies use prose; long ones use `##` per thread, short paragraphs and selective bold.
- Options compared (X vs Y, which to use) or variants (per OS, language): a tab per option, `#### Label`; a compared option holds its sides. After them a `---`, then one line on when to pick which:
  > [!TABS]
  #### PostgreSQL
  > [!PROS]
  - concurrent writes

  > [!CONS]
  - needs a server

  ---
- One option weighed (should I, is it worth it): its sides, then the verdict:
  > [!PROS] For it
  - typed APIs

  > [!CONS] Against it
  - a build step
- Stages in order (a plan, recovery, schedule, by day, a procedure): steps, never a numbered list:
  > [!STEPS]
  1. **First 24 hours**
     *Day 1*
     Rest and keep warm.
- Headline figures (speedups, sizes, key numbers): stats:
  > [!STATS]
  - **3×** faster installs
  - **−40%** memory
- Exact values across options (specs, prices, limits): a table.
- A risk or key aside: one or two callouts, quotes starting `> [!KIND]` ([!NOTE] [!TIP] [!IMPORTANT] [!WARNING] [!CAUTION]); text after the marker titles it.
- Long secondary material (a full log, raw output, a derivation): folded, its content quoted:
  > [!DETAILS] Full log
  > The long part, quoted.
- Pages the reply draws on: sources, last:
  > [!SOURCES]
  - [Page title](https://example.com/page)
- A directory layout: a ```tree fence of `├──`/`└──` lines. Things to do: `- [ ] item`.
- Code for a file names it: ```ts title="src/app.ts". A change to code: a ```diff fence.
- Quote attribution: `> — Author`. Image caption: `![alt](url "Caption")`.
```

Why it is written this way:

- **A decision list, not a catalogue.** Each line names the content first ("options compared",
  "stages in order") and the form second, and the first match wins. A list of the forms with what
  each looks like made "compare X and Y" match only the table, and every comparison came back as a
  table.
- **An example under each rule.** A model that was only told about a form kept writing the numbered
  list it writes by habit. A short example, two spaces in, is copied.
- **The user's style wins.** A user who asks for plain text, or for no tables, gets it.

Each example is rendered by the package's tests and must come out as its form, with no marker left
as text. A change to the dialect that would leave the prompt teaching a broken form fails there.

## Options

```ts
answerFormatPrompt({
  header: '## Formatting', // the section's heading line; '# Answer formatting' by default
  math: true, // mention $…$ math
  diagrams: true, // teach ```mermaid diagrams and the kinds that draw well
  pictures: true, // teach a small ```svg schematic, for a page with <Markdown pictures>
})
```

> [!IMPORTANT] Turn features on in both places
> `math`, `diagrams` and `pictures` are off in the prompt for the same reason they are off in `<Markdown>`. A
> model told about diagrams the page does not draw shows the reader Mermaid source; a page that
> draws diagrams the model was not told about never receives one. Pass the same choice to both:
>
> ```ts
> const features = { math: true, diagrams: true }
> const system = answerFormatPrompt(features)
> // and on the page:
> // <Markdown math={features.math ? loadMath : null} mermaid={features.diagrams ? loadMermaid : null}>
> ```

## In a system prompt with its own rules

Many system prompts open with a short list of rules and put longer sections below. A form described
only in a section further down reads as an optional reference: a model still answered "plan it by day"
with a numbered list. `answerFormsPrinciple()` is the first line of the section on its own, to place
among your leading rules as well:

```ts
import { answerFormatPrompt, answerFormsPrinciple } from '@localix-ai/flowdown/prompt'

const system = [
  'You are a helpful assistant.',
  ['Rules:', '- Be concise.', answerFormsPrinciple()].join('\n'),
  // … your other sections
  answerFormatPrompt(),
].join('\n\n')
```

Pass the same `header` to both if you change it: the principle names the section by its heading.

## With other sections

`composePrompt(...parts)` joins sections into one, in order: this one, the widgets' prompt
([Generative Markdown](widgets.md)), any of your own. A part left out (`false`, `null`,
`undefined`, `''`) is skipped, so the list can follow a reader's settings, and a line one part
already said is not said again: composed, the dialect's prompt and the widgets' say "GitHub
Markdown" once.

```ts
import { answerFormatPrompt, composePrompt } from '@localix-ai/flowdown/prompt'
import { widgets } from '@localix-ai/flowdown/widgets'

const extension = widgets({ sections: ['colors', 'layout', 'figures'] })

const system = composePrompt(
  'You are a helpful assistant.',
  answerFormatPrompt(),
  settings.widgets && extension.prompt(),
)
```

## Building your own prompt

`ANSWER_FORM_EXAMPLES` holds the examples the prompt shows (`comparison`, `verdict`, `steps`, `stats`,
`details`, `sources`), each as an array of lines, and `ANSWER_FORMAT_HEADER` the default heading. Use them to
write instructions in your own words while showing the model forms the renderer is known to draw.

The full syntax a model can use is on [Syntax](syntax.md).
