// The site's content, typed: what content/ says, for every layer to read.
import docs from '@content/docs/nav';
import landing from '@content/landing';
import site from '@content/site';

export type { DocsConfig, LandingContent, LiveReply, NavLink, SiteConfig } from './types';

export const SITE = site;
export const LANDING = landing;
export const DOCS_NAV = docs;
/** Where the docs live on the site. */
export const DOCS = '/docs';
export const BASE = new URL(SITE.url).pathname.replace(/\/+$/, '');
export function onSite(href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  if (BASE && (href === BASE || href.startsWith(`${BASE}/`))) return href;
  return `${BASE}${href}`;
}
