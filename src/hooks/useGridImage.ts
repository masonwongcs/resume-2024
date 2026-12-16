import { useEffect, useState } from 'react';

import { gridImageFor, sharpestLoaded, versionPixels } from '@/lib/gridImage';

import { markImageLoaded } from './useImageLoad';

/**
 * The version of a tile image to show at `pixels` across. Starts with whatever is
 * already loaded, then swaps to a sharper one only once that is decoded, so a tile
 * never goes blank while it zooms or opens. Never swaps back to a smaller one.
 */
export const useGridImage = (src: string, pixels: number) => {
  const wanted = gridImageFor(src, pixels);
  const first = () => {
    const loaded = sharpestLoaded(src);
    return { src, shown: loaded ?? wanted };
  };
  const [state, setState] = useState(first);
  // A different image altogether (focus gallery): start over, in the same render
  const current = state.src === src ? state : first();
  if (current !== state) setState(current);
  const { shown } = current;

  useEffect(() => {
    if (wanted === shown || versionPixels(src, wanted) <= versionPixels(src, shown)) return;
    let cancelled = false;
    const img = new Image();
    img.src = wanted;
    img
      .decode()
      .then(() => {
        markImageLoaded(wanted);
        if (!cancelled) setState({ src, shown: wanted });
      })
      // Keep the version on screen; the next zoom or open tries again
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [src, wanted, shown]);

  return shown;
};
