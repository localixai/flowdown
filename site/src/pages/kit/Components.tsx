import type { ReactNode } from 'react';
import { renderMarkdown } from '@/entities/doc';
import { consentMarkup } from '@/features/consent';
import { InstallCommand } from '@/features/install-command';
import { Live } from '@/features/stream';
import { SITE } from '@/shared/config';
import { rich } from '@/shared/lib/rich';
import { Action, Check, Coffee, Copy, GitHubIcon } from '@/shared/ui';
import { CONSENT, ONE_WAY, PROSE, THREE_WAYS } from './samples';

/** A component shown as it is: its name, where it lives, when to use it, and the thing itself. */
function Specimen({ id, title, from, children, note }: { id: string; title: string; from: string; note: string; children: ReactNode }) {
  return (
    <section className="kit-spec" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      <p className="kit-meta">
        <code>{from}</code>
      </p>
      <p className="kit-note">{rich(note)}</p>
      <div className="kit-stage">{children}</div>
    </section>
  );
}

const STREAM_SAMPLE = '## A reply\n\n> [!NOTE]\n> Streamed and drawn by **flowdown**.\n\n> [!STEPS]\n1. **Install**\n   `npm install @localix-ai/flowdown`\n2. **Render**\n   Pass `streaming` while the text arrives.\n';

/** The install command, alive: the page's script mounts the component over this markup. */
function Install({ tabs }: { tabs: [string, string][] }) {
  return (
    <div data-island="install" data-tabs={JSON.stringify(tabs)}>
      <InstallCommand tabs={tabs} />
    </div>
  );
}

/** Every component of the landing and the docs, drawn by the code the pages use. */
export function Components() {
  return (
    <section className="kit-section" aria-labelledby="components">
      <h2 id="components">Components</h2>

      <Specimen id="headline" title="Headline" from="shared/styles" note="A section of the landing opens with what it says, as large as a headline, and a line beside it.">
        <header className="section-head">
          <h2>What the section says</h2>
          <p>
            One or two sentences that explain it, and <a href="#headline">a link</a>.
          </p>
        </header>
      </Specimen>

      <Specimen id="install" title="Install command" from="features/install-command" note="The page's one action: a command and its Copy. With several ways in it gets tabs (one tab stop; the arrows, Home and End move between them).">
        <Install tabs={ONE_WAY} />
        <Install tabs={THREE_WAYS} />
      </Specimen>

      <Specimen id="stream" title="Streaming reply" from="features/stream" note="A reply streamed into a frame, its text beside what flowdown draws of it. Written whole into the HTML, played once it is seen, and left whole under reduced motion.">
        <div data-island="stream" data-text={STREAM_SAMPLE}>
          <Live text={STREAM_SAMPLE} label="A sample reply, streaming" terminal />
        </div>
      </Specimen>

      <Specimen id="links" title="Actions and icons" from="shared/ui" note="A link that is the thing to do next is an action: a pill, filled for the one to take first, and one filled action to a view. A link in the bar or the footer is a colour step instead. Icons take the text's colour.">
        <p className="kit-actions">
          <Action href="#links" filled>
            The first action
          </Action>
          <Action href="#links">Another</Action>
        </p>
        <p className="kit-icons">
          <GitHubIcon size={20} />
          <Copy />
          <Check />
          <Coffee size={18} />
        </p>
      </Specimen>

      <Specimen id="docs-cards" title="Docs cards and labels" from="pages/docs" note="The docs index: a label, a group, and its pages as cards whose text is cut at three lines.">
        <p className="docs-label">A label</p>
        <ul className="docs-cards">
          {['A page', 'Another page', 'A third'].map((title) => (
            <li key={title}>
              <a href="#docs-cards">
                <span className="docs-card-title">{title}</span>
                <span className="docs-card-text">Its first paragraph, shortened to a sentence or two, says what the page covers.</span>
              </a>
            </li>
          ))}
        </ul>
        <footer className="docs-foot">
          <a className="docs-turn" href="#docs-cards">
            <span aria-hidden="true">←</span>
            <span className="docs-turn-title">The page before</span>
          </a>
          <a className="docs-edit" href="#docs-cards">
            Edit on GitHub
          </a>
          <a className="docs-turn docs-turn-next" href="#docs-cards">
            <span className="docs-turn-title">The page after</span>
            <span aria-hidden="true">→</span>
          </a>
        </footer>
      </Specimen>

      <Specimen
        id="consent-card"
        title="Usage statistics card"
        from="features/consent"
        note="Shown only with `analytics` in `content/site.ts`, to a visitor who has not answered, over the page's lower corner. Its two answers are one variant: no is as easy as yes. The footer's Cookie settings opens it again."
      >
        <div dangerouslySetInnerHTML={{ __html: consentMarkup(SITE.analytics ?? CONSENT, true) }} />
      </Specimen>

      <Specimen id="prose" title="Prose" from="entities/doc" note="A docs page's text, written in markdown: headings with anchors, lists, code blocks with a Copy, tables that scroll inside their frame on a phone.">
        <div dangerouslySetInnerHTML={{ __html: renderMarkdown(PROSE) }} />
      </Specimen>
    </section>
  );
}
