---
title: Security
description:
  What flowdown does with untrusted text by default — raw HTML, links, images, code, formulas,
  diagrams and pictures — and where to tighten it.
---

# Security

A model's reply is untrusted text: it repeats what it read on a web page, in a file or in another
user's message. flowdown renders it without running anything it contains. This page lists
exactly what the defaults let through, so you can decide what to tighten.

## Raw HTML

| `html`                         | What happens to `<b>`, `<details>`, `<img onerror=…>`                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `true` (the default)           | The HTML reader is fetched the first time a document holds HTML. Until it arrives, the tags are left out. Then they are parsed and sanitized. |
| `html` from `@localix-ai/flowdown/html` | Parsed and sanitized in the first render (for a server or a hydrating page).                                               |
| `false`                        | Every tag is dropped. The text between the tags stays.                                                                     |

HTML is never shown unsanitized: while the reader loads, tags are skipped, not printed or
inserted.

The sanitizer is the package's own. It keeps an allow-list: GitHub's schema, the rules github.com
applies to a README, extended for what flowdown itself draws. An element, attribute or URL
protocol that is not on the list does not reach the page:

- **Removed:** `<script>`, `<style>`, `<iframe>`, `<form>` and every other element the schema does
  not list; every `on…` attribute; `style`; any URL in `href` or `src` whose protocol is not allowed.
- **Allowed on top of GitHub's list:** `div`, `span`, `mark`, `u`, `picture`, `source`, `aside`, `figure`,
  `figcaption`, `footer`, and the dialect's `answer-tabs` and `answer-tab`.
- **Attributes allowed on top of GitHub's list:** `align`, `width` and `height` everywhere; a class
  only when it starts with `fd-`; `data-callout`, `data-callout-title`, `data-verdict`,
  `data-label` and `data-title`; `target` and `rel` on links; `srcset`, `media` and `type` on `<source>`; the task
  list classes on lists.
- **Prefixed:** an `id` or `name` in the reply becomes `user-content-…`, so a reply cannot replace
  an element of your page that `document.getElementById` or a form looks up.

HTML never becomes a string that the browser parses: each allowed tag is made a React element
with its allowed attributes, so there is no markup for a reply to break out of. Formulas are
written after the sanitizer, so their MathML is not stripped and nothing in a reply can disguise
itself as a formula's.

Elements nest at most 100 deep. A tag past that is dropped and the text in it stays, so a reply of
thousands of open tags cannot overflow the stack.

Turn HTML off where replies have no reason to contain it:

```tsx
<Markdown html={false}>{text}</Markdown>
```

## Links and images

Every link and image URL goes through `urlTransform`, each address of a `<source srcset>` included
(with the key `src`; one refused drops the whole list). The default, `defaultUrlTransform`, is the check
react-markdown made familiar: relative URLs, fragments and the protocols `http`, `https`, `mailto`, `irc`, `ircs` and `xmpp` are kept; any
other URL (`javascript:`, `data:`, `vbscript:`, but also `tel:`) is refused. A refused URL is
dropped, not left empty: the link keeps its text and has no `href`, the image has no `src`, and an
element an extension or raw HTML wrote loses that attribute. An empty `href` would link to the page
itself, and an empty `src` makes the browser fetch the page again.

Pass your own to allow more, or less:

```tsx
// Relative URLs, and absolute ones whose protocol is listed here.
const allowed = /^(https?|mailto|tel):/i
const hasProtocol = /^[a-z][a-z\d+.-]*:/i

const urlTransform = (url: string) => (!hasProtocol.test(url) || allowed.test(url) ? url : '')

;<Markdown urlTransform={urlTransform}>{text}</Markdown>
```

Your function refuses a URL by returning `''`, `null` or `undefined`. `urlTransform={null}` does not
turn the check off: the default is used. To accept
every URL, pass `(url) => url`, and do not do that for untrusted text.

Two things the defaults do not do:

- **Links open in the same tab**, with no `rel`. A page that opens them elsewhere overrides `a`; see
  [Components](components.md).
- **Images load from any `http` or `https` address.** A reply can show a remote image, and loading
  it tells that server the reader's address. Pass a `urlTransform` that proxies images or allows only
  your own hosts, or override `img`, and `source` with it: raw HTML can hold a `<picture>`, whose
  `<source srcset>` the browser loads in place of the `img`. Or set a Content Security Policy (`img-src`).

## Code

Code is text. Fenced and inline code are printed as escaped text, and a highlighter's output is the
one place HTML from code reaches the page: the bundled `@localix-ai/flowdown/highlight` escapes the code
first. A [highlighter of your own](highlighting.md#your-own-highlighter) must do the same.

The copy button writes to the clipboard only when the reader presses it.

## Formulas

A formula is MathML written by `@localix-ai/math`, which has no command that makes a link, an image
or a class: `\href`, `\url`, `\includegraphics` and `\htmlClass` are shown as written. Every
character of a reply is escaped; a colour (`\color`) is a name or a hex colour, anything else
dropped; the only styles it writes are a cell's alignment, that colour, `\boxed`'s border and a
negative space, and `test/security.ts` holds every formula to exactly those.

## Diagrams

The built-in diagrams (`mermaid`) are SVG written by `@localix-ai/diagram`: every label is text, its
characters escaped, and the SVG holds no script, no event handler, no link, no `<style>` and no
`<foreignObject>`; `click` lines and `href`s in a diagram are read as nothing. Its tests feed it
markup and handlers in labels and check none comes out. Mermaid itself, when you pass its loader
instead, runs with `securityLevel: 'strict'`: HTML in labels is encoded as text, and `click`
handlers are off. That mode does not stop a request: Mermaid's code loads the picture of an image
shape (`A@{ img: "https://…" }`) while it draws, so a reply can make the page call an address it
names. If that matters, limit `img-src` with a Content Security Policy, or keep the built-in
diagrams, which load nothing.

## Pictures

With `pictures`, a ` ```svg ` fence is a picture a model wrote by hand. Its SVG never reaches the
page as markup. flowdown reads it with its own parser and writes it out again, keeping only:

- **Elements:** `svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`,
  `text`, `tspan`, `title`, `desc`, `defs`, `linearGradient`, `radialGradient`, `stop`,
  `clipPath`, `mask`, and `use` when it points inside the picture. Any other element (`script`,
  `foreignObject`, `style`, `a`, `image`, `animate`, `set`) is dropped with all it holds.
- **Attributes:** geometry and paint (`d`, `x`, `fill`, `stroke-width`, `transform`, `viewBox`,
  `font-size`, `stop-color`, `id` and the like). Every `on…` handler, `style`, `class` and any
  attribute not on the list is dropped.
- **References:** an `href` only to `#an-id` of the picture; a `url()` only as `url(#an-id)`; a
  value with a backslash, which CSS could read as an escaped `url(`, is dropped.
- **Copies:** a `<use>`, a `mask` and a `clip-path` each draw another element again, and one inside
  another multiplies until the browser cannot draw them. Multiplied out, a picture may ask for 100
  such drawings; one that asks for more, or whose element draws itself, shows as code.

A DOCTYPE, an entity declaration, a CDATA section, markup that is not well-formed and a fence over
16 KB are not pictures: they show as code. Only XML's own references are read (`&amp;`, `&#176;`);
any other name stays text. The result is drawn as an `<img>` from a `data:` URL,
which runs no script and loads nothing from outside even if something were left. That image is
written by flowdown, not by the reply: `urlTransform` still refuses `data:` in a reply's own
images. `src/pictures/svg.test.ts` holds each of these.

## What it does not replace

flowdown keeps a reply from running code in your page. It does not decide what a reply may say
or link to. For a page that shows replies to other people:

- send a **Content Security Policy** that forbids inline script and limits `img-src`;
- keep **auth tokens out of URLs** a reply could link to or repeat;
- treat a link in a reply as a link from a stranger: the URL check stops `javascript:`, not
  phishing.
