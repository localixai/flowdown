/** Moving pictures of the docs that the site plays as a video: the animation the repository shows on
 *  GitHub, by its path there, and the same take as an mp4. Its still, the last frame, is beside it. */
const FILMS: Record<string, string> = {
  'docs/assets/readme/tour.gif': 'docs/assets/site/landing-tour.mp4',
};

/** The still and the video the site shows for the animation at `path`; undefined for any other picture. */
export function film(path: string): { still: string; video: string } | undefined {
  const video = FILMS[path];
  return video === undefined ? undefined : { still: video.replace(/\.mp4$/, STILL), video };
}

/** The video whose still is at `src`, an address on the site; undefined for a picture that has none. */
export const videoOf = (src: string): string | undefined => (src.endsWith(STILL) ? `${src.slice(0, -STILL.length)}.mp4` : undefined);

const STILL = '-still.png';
