import { Live } from '@/features/stream';
import { LANDING, onSite } from '@/shared/config';
import './Press.css';

/** A reply the reader works: its few lines of text beside the working thing. */
export function Press() {
  const { title, lede, link, reply } = LANDING.press;
  return (
    <section className="press wrap" aria-labelledby="press-title">
      <header className="section-head">
        <h2 id="press-title">{title}</h2>
        <p>
          {lede} <a href={onSite(link.href)}>{link.label}</a>
        </p>
      </header>
      <Live {...reply} />
    </section>
  );
}
