import { LANDING, onSite } from '@/shared/config';
import './Speed.css';

/** One measured task, a bar a library, the longest filling the row. A library that did not finish
 *  has a bar open at its end: its length is where it was stopped, not a result. */
export function Speed() {
  const { title, lede, items, note, link } = LANDING.speed;
  const longest = Math.max(...items.map((item) => item.seconds));
  return (
    <section className="speed wrap" aria-labelledby="speed-title">
      <header className="section-head">
        <h2 id="speed-title">{title}</h2>
        <p>{lede}</p>
      </header>
      <ul>
        {items.map(({ name, seconds, said }, at) => (
          <li key={name} className={at === 0 ? 'speed-ours' : undefined}>
            <span className="speed-name">{name}</span>
            <span className="speed-said">{said ?? `${seconds} s`}</span>
            <span className={said ? 'speed-bar speed-open' : 'speed-bar'} style={{ inlineSize: `${(seconds / longest) * 100}%` }} aria-hidden="true" />
          </li>
        ))}
      </ul>
      <p className="speed-note">
        {note} <a href={onSite(link.href)}>{link.label}</a>
      </p>
    </section>
  );
}
