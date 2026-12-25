import type { Highlighter } from '@localix-ai/flowdown';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LiveReply } from '@/shared/config';
import { Page, WorkedPage } from './Page';
import { TerminalReply } from './TerminalReply';
import { useStream } from './use-stream';
import './Live.css';

type View = 'page' | 'terminal' | 'text';
const NAMES: Record<View, string> = { page: 'Page', terminal: 'Terminal', text: 'Markdown' };

/** The highlighter, loaded after the page: until then code is drawn plain. */
function useHighlighter() {
  const [highlight, setHighlight] = useState<Highlighter | null>(null);
  useEffect(() => {
    let alive = true;
    void import('@localix-ai/flowdown/highlight').then((module) => {
      if (alive) setHighlight(() => module.highlight);
    });
    return () => {
      alive = false;
    };
  }, []);
  return highlight;
}

/**
 * A reply streamed into the page, twice at once: the text as a model writes it, and what flowdown
 * draws of it, on a page or in a terminal. It is the product itself, not a recording. Where there
 * is no room for two, the text is one more tab.
 */
export function Live({ text, label, terminal = false, widgets = false }: LiveReply) {
  const stream = useStream(text);
  const highlight = useHighlighter();
  const source = useRef<HTMLPreElement>(null);
  const [view, setView] = useState<View>('page');
  const [sent, setSent] = useState('');
  const arrived = text.slice(0, stream.shown);
  const reply = { text: arrived, streaming: stream.streaming, highlight };
  const views: View[] = terminal ? ['page', 'terminal', 'text'] : ['page', 'text'];

  // The text keeps its end in sight while it is written.
  useLayoutEffect(() => {
    const node = source.current;
    if (node && stream.streaming) node.scrollTop = node.scrollHeight;
  }, [stream.shown, stream.streaming]);

  return (
    <figure className="live" data-view={view} data-terminal={terminal || undefined} data-widgets={widgets || undefined}>
      <div className="live-bar">
        <span className="live-name">What the model writes</span>
        {!terminal && <span className="live-name">{NAMES.page}</span>}
        <div className="live-views" role="group" aria-label="Show the reply as">
          {views.map((name) => (
            <button key={name} type="button" data-name={name} aria-pressed={view === name} onClick={() => setView(name)}>
              {NAMES[name]}
            </button>
          ))}
        </div>
      </div>
      <div className="live-panes">
        <pre ref={source} className="live-text" tabIndex={0} role="region" aria-label="The reply as the model writes it">
          {arrived}
          {stream.streaming && <span className="live-caret" />}
        </pre>
        <div {...stream.frame} className="live-drawn" role="region" aria-label={label}>
          {view === 'terminal' ? <TerminalReply {...reply} /> : widgets ? <WorkedPage {...reply} onSend={setSent} /> : <Page {...reply} />}
        </div>
      </div>
      <figcaption>
        {/* Only what the reader's press sent is read aloud: the count changes on every frame. */}
        <span>
          <span aria-live="polite">{sent && `Your app receives: “${sent}”`}</span>
          {!sent && stream.progress}
        </span>
        <button type="button" onClick={stream.toggle}>
          {stream.action}
        </button>
      </figcaption>
    </figure>
  );
}
