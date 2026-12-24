import { type Highlighter, Markdown } from '@localix-ai/flowdown';
import { type WidgetEvent, widgets } from '@localix-ai/flowdown/widgets';
import { WidgetsProvider, widgetsComponents } from '@localix-ai/flowdown/widgets/react';

/** Made once: a new extension on every render would read every block again. */
const EXTENSIONS = [widgets()];
/** What a component may do here: send. Nothing else reaches the page. */
const POLICY = { decide: (event: WidgetEvent) => (event.type === 'send' ? 'allow' : 'deny') } as const;

type Props = { text: string; streaming: boolean; highlight: Highlighter | null };

/** A reply on a page, by `<Markdown>`. */
export function Page({ text, streaming, highlight }: Props) {
  return (
    <Markdown streaming={streaming} highlight={highlight} className="stream-reply">
      {text}
    </Markdown>
  );
}

/** The same with Generative Markdown: its components work, and what they send is handed over. */
export function WorkedPage({ text, streaming, highlight, onSend }: Props & { onSend: (text: string) => void }) {
  return (
    <WidgetsProvider reply="live" policy={POLICY} onEvent={(event) => event.type === 'send' && onSend(event.text)}>
      <Markdown streaming={streaming} highlight={highlight} extensions={EXTENSIONS} components={widgetsComponents} className="stream-reply">
        {text}
      </Markdown>
    </WidgetsProvider>
  );
}
