/** The kit's specimens. They are the template's, not a site's content: a site's copy never
 *  changes what the kit shows, only its theme does. */
export const ONE_WAY: [string, string][] = [['npm', 'npm create example@latest']];
export const THREE_WAYS: [string, string][] = [
  ['curl', 'curl -fsSL https://example.com/install | sh'],
  ['brew', 'brew install example'],
  ['npm', 'npm install -g example'],
];

/** The usage statistics card's words while the site has set none of its own. */
export const CONSENT = {
  notice: 'We count visits with Google Analytics, only with your yes, to see which pages help.',
  privacy: '#consent-card',
};

export const PROSE = `## A second-level heading

A paragraph of a docs page, with **strong words**, a [link](#prose), and \`inline code\` such as
\`--dry-run\`. It keeps to a measure a line is easy to follow in.

### A third-level heading

- A list item.
- Another, with \`code\`.

1. A numbered step.
2. The next one.

\`\`\`sh
# a code block, with its language and a Copy
npm run build -- --mode production
\`\`\`

\`\`\`ts title="content/site.ts"
// any common language is highlighted at build time
const site: SiteConfig = { name: 'flowdown', url: 'https://example.com' };
\`\`\`

> [!NOTE]
> A callout, written as GitHub writes it.

| Option | Default | What it does |
| --- | --- | --- |
| \`--port\` | \`5173\` | Where the dev server listens. |
| \`--open\` | off | Opens the browser once it is up. |
`;
