'use client';

import { useEffect } from 'react';

/** Lets the parts of each section rise into place once. Without this script they are simply there. */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const parts = Array.from(document.querySelectorAll<HTMLElement>('[data-rise]'));
    const watcher = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach(({ target }, i) => {
            watcher.unobserve(target);
            target.animate(
              [
                { opacity: 0, transform: 'translateY(28px)' },
                { opacity: 1, transform: 'none' }
              ],
              { duration: 700, delay: i * 80, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
            );
          });
      },
      { rootMargin: '0px 0px -8% 0px' }
    );
    parts.forEach((part) => watcher.observe(part));
    return () => watcher.disconnect();
  }, []);
  return null;
}
