'use client';

import styles from './page.module.scss';

import { useEffect, useRef } from 'react';

/** The demo film. Plays without sound while it is on screen, unless the visitor paused it or prefers less motion. */
export function Demo() {
  const film = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = film.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let visible = false;
    let stopped = false;
    const paused = () => {
      if (visible) stopped = true;
    };
    const played = () => {
      stopped = false;
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) video.pause();
        else if (!stopped) video.play().catch(() => {});
      },
      { threshold: 0.4 }
    );
    video.addEventListener('pause', paused);
    video.addEventListener('play', played);
    watcher.observe(video);
    return () => {
      watcher.disconnect();
      video.removeEventListener('pause', paused);
      video.removeEventListener('play', played);
    };
  }, []);

  return (
    <video
      ref={film}
      className={styles.film}
      src="/images/application/meowtop/demo.mp4"
      poster="/images/application/meowtop/demo.webp"
      width={1920}
      height={1080}
      aria-label="Meowtop demo: the cat scratches a window, jumps on it, gets petted, is picked up, hunts the pointer and naps"
      controls
      loop
      muted
      playsInline
      preload="none"
    />
  );
}
