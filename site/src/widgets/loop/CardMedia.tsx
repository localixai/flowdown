import { Clip } from '@/features/clip';
import { Film } from '@/features/film';
import { Stream } from '@/features/stream';
import { onSite, type Media } from '@/shared/config';
import { Panel } from '@/shared/ui';

/** What a card shows beside its words: a drawn terminal, a picture, a clip, a recording, or a
 *  reply streamed live.
 *  `title` is the card's, for a terminal that names nothing itself. */
export function CardMedia({ media, title }: { media: Media; title: string }) {
  switch (media.kind) {
    case 'terminal':
      return <Panel blocks={media.blocks} label={media.label ?? `${title}: what the terminal shows`} />;
    case 'image':
      return (
        // The picture itself is the link to it whole: a screenshot is read at its own size.
        <a className="loop-shot" href={onSite(media.src)} aria-label={`${media.alt} (open the picture)`}>
          <img src={onSite(media.src)} alt={media.alt} width={media.width} height={media.height} loading="lazy" decoding="async" />
        </a>
      );
    case 'video':
      return <Clip className="loop-shot" src={onSite(media.src)} poster={media.poster ? onSite(media.poster) : undefined} width={media.width} height={media.height} label={media.label} controls />;
    case 'film':
      return <Film src={onSite(media.src)} label={media.label} />;
    case 'reply':
      return <Stream text={media.text} label={media.label} target={media.target ?? 'page'} rich={media.rich ?? false} />;
  }
}
