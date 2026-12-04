/**
 * The figure a picture is shown in: an `<img>` of the SVG `svg.ts` read and rewrote, which the
 * stylesheet (`picture.css`) places beside the text that follows it when it is small, or above it
 * when not.
 */
import type { Factory } from '../render/factory'
import type { PartialPicture, Picture } from './svg'

/** At most this wide (CSS pixels), a picture stands beside the text after it: a third of a column. */
const SIDE_MAX = 240

const DATA = 'data:image/svg+xml;charset=utf-8,'

/**
 * The figure for a picture: the image once its SVG is whole, and while the fence is still being
 * written a quiet box of its size, an empty image, so the text around it does not move when the
 * picture arrives and no half-written SVG shows.
 */
export function picture<E, C>(f: Factory<E, C>, reading: Picture | PartialPicture): E {
  const { width, height } = reading
  const svg = reading.done
    ? reading.svg
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>`
  const title = reading.done ? reading.title : ''
  return f.element(
    'figure',
    {
      className: 'fd-picture',
      'data-place': width <= SIDE_MAX ? 'side' : 'block',
      'data-state': reading.done ? undefined : 'drawing',
    },
    [
      // The caption names the picture; the image itself says nothing more.
      f.element(
        'img',
        {
          className: 'fd-picture-image',
          src: DATA + encodeURIComponent(svg),
          alt: '',
          width,
          height,
        },
        [],
      ),
      ...(title
        ? [f.element('figcaption', { className: 'fd-picture-caption' }, [f.text(title)])]
        : []),
    ],
  )
}
