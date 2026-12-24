/** A link by its words. `href` is a route of this site (`/docs`) or an address. */
export type NavLink = { label: string; href: string };

/** What the whole site knows about itself: content/site.ts. */
export type SiteConfig = {
  /** The product's name: the titles' suffix, what a screen reader is told a link goes to. */
  name: string;
  /** The landing's <title> and its link preview's. */
  title: string;
  /** One or two sentences: the meta description, the link preview. */
  description: string;
  /** Where the site is published, with no trailing slash: canonical URLs, the sitemap. */
  url: string;
  /** The product's repository. */
  github: string;
  /** The repository this site's sources are in, when it is not the product's: where "Edit this
   *  page" goes, and where a docs link to a repository file points. */
  source?: string;
  /** The install command, one tab per way in (a tab row shows only with several). */
  install: (readonly [label: string, command: string])[];
  /** The 1200×630 card every link preview shows, under public/. */
  image: { path: string; alt: string; width?: number; height?: number };
  /** The bar over every page: optional parent / product breadcrumb, links on the right, and action. */
  bar: { brand?: { parent?: NavLink; label: string }; links: NavLink[]; action?: NavLink };
  /** Under every page: one line, links, and an optional ecosystem strip. */
  footer: { note: string; links: NavLink[]; ecosystem?: { label?: string; links: NavLink[] } };
  sitemaps?: string[];
  indexnow?: string;
  /** Who makes the product, and the page of everything they make: signed first in the footer,
   *  before its line, and the way there from every page. */
  maker?: NavLink;
  /** Where a visitor can pay toward the work, a tip page: a cup in the bar, beside its links, and
   *  the last of the footer's links. `label` is what the footer reads and what a screen reader is
   *  told of the cup. */
  support?: NavLink;
  /** Usage statistics: Google Analytics 4, loaded only after a visitor's yes on a small card
   *  (site/README.md, "Usage statistics"). `ga4` is the web stream's measurement id (`G-…`),
   *  `notice` the card's one sentence, `privacy` the page that says what is collected. Without it
   *  the site has no card, no footer link and no tag. */
  analytics?: { ga4: string; notice: string; privacy?: string };
  /** schema.org data for the landing. */
  jsonLd?: Record<string, unknown>;
  /** The opening of llms.txt, as markdown; the docs' list follows it. */
  llms: string;
};

/** The docs' one table of contents: content/docs/nav.ts. A page is its file's name under
 *  docs/ without `.md`, reached at /docs/<name>; its title is its first heading and its
 *  description its first paragraph. */
export type DocsConfig = {
  /** The index at /docs. */
  index: { title: string; description: string };
  groups: { title: string; blurb: string; pages: string[] }[];
  /** Markdown under docs/ that is no page, and why: any other file there must be in a
   *  group, so a new doc is never left off the site unnoticed. */
  unlisted: Record<string, string>;
};

/** A reply shown as it arrives: the text a model writes beside what a person sees of it. */
export type LiveReply = {
  /** The reply, as markdown. */
  text: string;
  /** What a screen reader is told it shows. */
  label: string;
  /** Drawn as a terminal draws it too, behind a tab. */
  terminal?: boolean;
  /** Generative Markdown: the components in it work, and what they send is written under it. */
  widgets?: boolean;
};

/** The landing: content/landing.ts, in the order it is read. */
export type LandingContent = {
  /** The first screen: the line, what it is, how to have it, and a reply drawn as it streams. */
  show: { title: string; lede: string; under: string; reply: LiveReply };
  /** What one does with it, each by its code. */
  verbs: { label: string; items: { title: string; runs: string; text: string; link: NavLink }[] };
  /** A reply the reader works. */
  press: { title: string; lede: string; link: NavLink; reply: LiveReply };
  /** One measured task, a bar a library. `seconds` is the bar; `said` replaces the figure for one
   *  that did not finish, whose bar is drawn open at the end. */
  speed: { title: string; lede: string; items: { name: string; seconds: number; said?: string }[]; note: string; link: NavLink };
  /** The rest, a name and a line each, to the page that tells it. */
  rest: { title: string; items: { name: string; text: string; href: string }[] };
};
