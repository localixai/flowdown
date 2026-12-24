import { InstallCommand } from '@/features/install-command';
import { Live } from '@/features/stream';
import { LANDING, SITE } from '@/shared/config';
import './Show.css';

/** The first screen: the line, what it is and how to have it, then the thing itself at work. */
export function Show() {
  const { title, lede, under, reply } = LANDING.show;
  return (
    <section className="show wrap">
      <h1>{title}</h1>
      <div className="show-row">
        <p className="show-lede">{lede}</p>
        <div className="show-have">
          <InstallCommand tabs={SITE.install} />
          <p>{under}</p>
        </div>
      </div>
      <Live {...reply} />
    </section>
  );
}
