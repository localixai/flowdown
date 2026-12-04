import { useEffect, useRef, useState } from 'react';
import './Clip.css';

export interface ClipProps {
  src: string;
  label: string;
  width: number;
  height: number;
  /** The still drawn before it plays, and in its place with motion turned down. */
  poster?: string | undefined;
  /** A class of the place it stands in, for its frame. */
  className?: string;
  /** The player's controls, always; without, they show only with motion turned down. */
  controls?: boolean;
}

/** A silent clip that loops while it is seen and stops when it is not. With reduced motion it
 *  never starts by itself: its poster stands, with the controls to play it by hand. */
export function Clip({ src, label, width, height, poster, className, controls = false }: ClipProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const clip = video.current;
    if (!clip) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setStill(true);
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void clip.play().catch(() => setStill(true));
        else clip.pause();
      },
      { threshold: 0.4 },
    );
    seen.observe(clip);
    return () => seen.disconnect();
  }, []);
  return (
    <video
      ref={video}
      className={className ? `clip ${className}` : 'clip'}
      src={src}
      poster={poster}
      width={width}
      height={height}
      aria-label={label}
      muted
      loop
      playsInline
      controls={controls || still}
      preload="metadata"
    />
  );
}
