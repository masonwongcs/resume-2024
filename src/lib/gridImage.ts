import GRID_IMAGES from '@/fixture/gridImages.json';
import { isImageCached } from '@/hooks/useImageLoad';

/** Small copies of each tile image, made by scripts/grid-images.mjs */
const widthsBySrc: Record<string, number[] | undefined> = GRID_IMAGES;

/** Tile art is drawn a little larger than its tile, for the pointer parallax */
const TILE_IMAGE_SCALE = 1.08;
/** A copy this much too small still looks sharp */
const TOLERANCE = 1.05;
/** Ask for the original */
export const FULL_SIZE = Infinity;

const variant = (src: string, width: number) =>
  `/images/work/grid/${src.slice(src.lastIndexOf('/') + 1).replace(/\.\w+$/, '')}-${width}.webp`;

/** Physical pixels a tile's art covers across, at a canvas zoom */
export const tilePixels = (tileWidth: number, zoom = 1) =>
  Math.round(tileWidth * TILE_IMAGE_SCALE * zoom * (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));

/** The smallest copy that is sharp at `pixels` across, or the original */
export const gridImageFor = (src: string, pixels: number) => {
  const width = widthsBySrc[src]?.find((w) => w * TOLERANCE >= pixels);
  return width ? variant(src, width) : src;
};

/** The sharpest version already loaded this session, if any */
export const sharpestLoaded = (src: string): string | null => {
  if (isImageCached(src)) return src;
  const width = [...(widthsBySrc[src] ?? [])].reverse().find((w) => isImageCached(variant(src, w)));
  return width ? variant(src, width) : null;
};

/** Pixels across a version of `src` has; the original counts as FULL_SIZE */
export const versionPixels = (src: string, version: string) =>
  version === src ? FULL_SIZE : (widthsBySrc[src]?.find((w) => variant(src, w) === version) ?? 0);
