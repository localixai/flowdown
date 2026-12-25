// A page's description, for its meta tag, the docs' cards and llms.txt.

/** The longest description a search result shows whole, about. */
export const MOST = 160;

/** A file's text without its front matter, and the front matter's `description` ('' with none):
 *  its lines joined, still markdown. */
export function frontMatter(file: string): { description: string; text: string } {
  const front = /^---\n([\s\S]*?)\n---\n+/.exec(file);
  const field = /^description:(?: *>-)?(.*(?:\n[ \t]+.*)*)/m.exec(front?.[1] ?? '')?.[1] ?? '';
  return { description: field.replace(/\s+/g, ' ').trim(), text: file.slice(front?.[0].length ?? 0) };
}

/**
 * A page's description from its first paragraph, no longer than `most`: the whole sentences that fit, or, when the first alone is longer, its
 * words up to the limit and an ellipsis.
 */
export function cut(text: string, most = MOST): string {
  if (text.length <= most) return text;
  let end = -1;
  for (const m of text.matchAll(/[.!?](?=\s)/g)) {
    if (m.index >= most) break;
    end = m.index + 1;
  }
  if (end >= 60) return text.slice(0, end);
  const head = text.slice(0, most - 1);
  return `${head.slice(0, head.lastIndexOf(' ')).replace(/[,:;.]$/, '')}…`;
}
