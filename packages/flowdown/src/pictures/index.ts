/**
 * `@localix-ai/flowdown/pictures`: a ```svg fence drawn as a picture, a small schematic a model
 * wrote by hand. The SVG is read here and kept to what draws (`svg.ts`), then shown as an image.
 *
 * `<Markdown pictures>` fetches this entry by itself the first time a document holds a ```svg
 * fence; pass it directly where the picture must be in the first render, as on a server, and to
 * the targets with no framework:
 *
 *     import { pictures } from '@localix-ai/flowdown/pictures'
 *     renderToHtml(reply, { pictures })
 */
import type { Pictures } from '../render/view'
import { picture } from './figure'
import { readPicture } from './svg'

export type { Pictures } from '../render/view'
export {
  PICTURE_MAX_SOURCE,
  readPicture,
  type PartialPicture,
  type Picture,
  type PictureReading,
} from './svg'

/** The pictures a page draws: give it as `pictures` to `<Markdown>` or any other web target. */
export const pictures: Pictures = {
  draw(f, source) {
    const reading = readPicture(source)
    return reading === null ? undefined : picture(f, reading)
  },
}
