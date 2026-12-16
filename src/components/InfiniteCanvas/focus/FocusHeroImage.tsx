'use client';

import styles from '../InfiniteCanvas.module.scss';

import React from 'react';

import { useGridImage } from '@/hooks/useGridImage';
import { markImageLoaded } from '@/hooks/useImageLoad';
import { FULL_SIZE } from '@/lib/gridImage';

/**
 * The opened card's image. Shows the grid tile's copy until the full-size one is
 * decoded, so the hand-off from the tile never lands on an empty card.
 */
export const FocusHeroImage: React.FC<{
  src: string;
  alt: string;
  imageRef?: (node: HTMLImageElement | null) => void;
  priority?: 'high' | 'auto';
}> = ({ src, alt, imageRef, priority = 'high' }) => {
  const shown = useGridImage(src, FULL_SIZE);
  return (
    <img
      ref={imageRef}
      className={styles.infiniteCanvasFocusCardImage}
      src={shown}
      alt={alt}
      draggable={false}
      decoding="async"
      fetchPriority={priority}
      onLoad={() => markImageLoaded(shown)}
    />
  );
};
