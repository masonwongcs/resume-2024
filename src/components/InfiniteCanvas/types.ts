import type { MutableRefObject, ReactNode } from 'react';

import type { MarqueePersistedState } from '@/components/CurvedLoop';

import type { WorkHandAnnotation } from './HandAnnotation';

/** One real product screen, shown framed in the focus view under the description */
export interface WorkScreen {
  src: string;
  alt?: string;
  /** Frame + canvas shape: desktop → 4:3 panel, mobile → 3:4 panel. Defaults to desktop. */
  device?: 'desktop' | 'mobile';
}

/** One layer of a parallax tile */
export interface WorkTileLayer {
  src: string;
  /**
   * Hover lift (one-shot, like Work.tileFlash): the `object` layer rises and drops back
   * with a bounce while its `shadow` layer shrinks and fades, then lands with it.
   * `liftOrigin` is the shadow's centre in % of the tile, so it shrinks in place.
   */
  lift?: 'object' | 'shadow';
  liftOrigin?: { x: number; y: number };
  /**
   * How far the layer drifts with the pointer. 0 = still, 1 = default,
   * higher = closer to the viewer. Give foreground layers the larger value.
   */
  depth: number;
  /**
   * Intro: the layer flies out of another point of the tile when the tile comes
   * into view (e.g. screens out of a laptop). Points are % of the tile.
   */
  emerge?: {
    /** Centre of this layer's art */
    anchor: { x: number; y: number };
    /** Where it starts (its centre), scaled down to `scale` and transparent */
    from: { x: number; y: number };
    scale: number;
  };
}

export interface WorkTileVideo {
  webm?: string;
  hevc?: string;
  /**
   * Framing for the `hevc` copy when it was exported differently from `webm` (e.g. a
   * file taken as-is from elsewhere): its height as a share of the tile, replacing
   * `scale`, and a nudge in % of the video's own size so it lines up with the poster.
   */
  hevcFit?: { scale: number; x?: number; y?: number };
  /** Lottie JSON played live as vector, in place of webm/hevc */
  lottie?: string;
  /** Live split-flap clock showing the viewer's current time (HH:MM), in place of webm/hevc */
  flipclock?: boolean;
  /** Live crossing marquee ribbons, in place of webm/hevc */
  marquee?: boolean;
  /** Video height as a share of the tile height, matching the poster frame. Default 0.5 */
  scale?: number;
}

export interface WorkTileFlash {
  /** `camera` — one bright burst; `headlight` — a quick double blink (flash-to-pass) */
  style?: 'camera' | 'headlight';
  /**
   * Where the light comes from, as 0–1 fractions of the thumbnail frame's width and
   * height. `size` scales the burst (1 = default), e.g. smaller for a far headlight.
   */
  points: { x: number; y: number; size?: number }[];
}

export interface Work {
  name: string;
  /** Real screens of the shipped work, framed in the focus view (grid tile stays `thumbnail`) */
  screens?: WorkScreen[];
  /**
   * Canvas tile treatment.
   * - `box` (default) — image in a card
   * - `cutout` — transparent PNG object floating on the canvas, no card
   */
  tile?: 'box' | 'cutout';
  /**
   * `baked` — the cutout art already carries its own soft shadow, so the canvas
   * and focus card skip their added drop-shadow (it would double up).
   */
  tileShadow?: 'baked';
  /**
   * Grid-only size of a cutout, to even out visual weight: art that fills little of its
   * 5:3 frame looks small next to the cards. 1 = as exported. Keep the art inside the
   * cell (about 90% of its height). Eases back to 1 when opened, so the focus hero is
   * unaffected.
   */
  tileFit?: number;
  /** Visible shape of a `box` tile inside its 5:3 cell. Defaults to `landscape` (fills the cell). */
  tileShape?: 'landscape' | 'square' | 'portrait';
  /**
   * Stacked tile layers for pointer parallax, back to front. Export every layer
   * from the same frame (same size) so they line up. `thumbnail` stays the
   * flattened version for loading, the focus hero and the reading view.
   */
  layers?: WorkTileLayer[];
  /**
   * Looping transparent video for the canvas tile (e.g. an animated logo).
   * `hevc` is the Safari copy with alpha (.mov, hvc1); `webm` is VP9 with alpha
   * for everyone else. `thumbnail` is still used for loading, the focus hero
   * and reduced motion, so export it on the same frame.
   */
  tileVideo?: WorkTileVideo;
  /** One-shot light burst on hover and on click. Skipped for reduced motion. */
  tileFlash?: WorkTileFlash;
  /**
   * Handwritten word that pops out on hover and on click, e.g. a cat's "meow".
   * `x`/`y` are 0–1 fractions of the thumbnail frame; a list picks one at random
   * each time. Skipped for reduced motion.
   */
  tileWord?: { text: string | string[]; x: number; y: number };
  url?: string;
  /** Optional CTA label; falls back to a cleaned URL when omitted */
  linkLabel?: string;
  image: string;
  video?: string;
  thumbnail?: string;
  /**
   * PNG/JPG copy of `thumbnail` for link previews (og:image, JSON-LD), when
   * `thumbnail` is a WebP that not every crawler accepts.
   */
  shareImage?: string;
  /** Focus hero in place of `thumbnail`, e.g. the finished frame of an animated SVG thumbnail */
  focusThumbnail?: string;
  description: ReactNode;
  /** Optional handwritten tip on the focus hero (image cards) */
  handAnnotation?: WorkHandAnnotation;
}

export interface GridItem {
  id: string;
  work: Work;
  offsetX: number;
  offsetY: number;
  /** True for the one-shot custom center card */
  isOriginCard?: boolean;
  /** Config id when this seat is a pinned custom card (not origin) */
  customCardId?: string;
}

export type PeerReturnStagger = 'legacy' | 'focus';

/** Shared props for any custom card face on the canvas */
export type CustomCardRenderProps = {
  width: number;
  height: number;
  /**
   * False while the card is still in the pre-stack pill pose.
   * Used to hold animated faces until the card is actually visible.
   */
  active?: boolean;
  /** Open focus mode — wired by InfiniteCanvas (portaled content does not bubble clicks) */
  onActivate?: () => void;
  /** True while this card is open in focus mode */
  inFocus?: boolean;
};

export type CustomCardFocusContentProps = {
  work: Work;
  /** True once the focus morph has settled — use for enter-only tips / animations */
  isFocusSettled?: boolean;
};

/**
 * Reusable custom card config — grid face + optional focus-only easter egg.
 * Origin is the first placement; more seats can reuse this later.
 */
export interface CustomCardConfig {
  /** Stable id for this custom card instance */
  id: string;
  /** Focus overlay metadata; optional poster via image/thumbnail for stack silhouette */
  work: Work;
  /** Grid face. Omit to use the work image like a normal tile. */
  render?: (props: CustomCardRenderProps) => ReactNode;
  /**
   * Focus-only content rendered under (or with) the description.
   * Use for easter eggs — music, photos, notes — without changing the grid face.
   */
  renderFocusContent?: (props: CustomCardFocusContentProps) => ReactNode;
  /**
   * Replaces the focus card hero image (`infiniteCanvasFocusCardImage`).
   * Use for custom banners (e.g. Cover Flow) without changing the grid face
   * or the focus-content easter egg below the description.
   */
  renderFocusBanner?: (props: CustomCardFocusContentProps) => ReactNode;
  /** Open the focus overlay on click. Defaults to true. */
  focusable?: boolean;
  /**
   * Pin strategy.
   * - `random` (default) — stable seeded seat away from origin
   * - `origin` — reserved for the Hello card via `originCard` prop
   * - `none` — no grid seat; match by work key for focus extras only
   */
  placement?: 'random' | 'origin' | 'none';
}

export type OriginCardRenderProps = CustomCardRenderProps & {
  /** Shared marquee offset — survives grid ↔ focus portal handoff */
  marqueeState?: MutableRefObject<MarqueePersistedState>;
};

/**
 * One-shot custom card pinned to the intro origin (viewport center / top of stack).
 * Never tiled elsewhere in the infinite grid.
 */
export interface OriginCardConfig extends Omit<CustomCardConfig, 'id' | 'render' | 'placement'> {
  /** Focus overlay metadata; optional poster via image/thumbnail for stack silhouette */
  work: Work;
  render: (props: OriginCardRenderProps) => ReactNode;
  /** Open the focus overlay on click. Defaults to true. */
  focusable?: boolean;
}

/** Emitted by user gestures (click open / peek / close) — never by URL-driven apply (KTD2). */
export type FocusUrlIntent =
  | { type: 'open'; work: Work }
  | { type: 'peek'; work: Work | null }
  | { type: 'close' };

/** Imperative surface consumed by the URL sync bridge — decoupled from slugs on purpose. */
export interface CanvasFocusBridge {
  getFocusedWork: () => Work | null;
  /** Queue (until intro + layout are ready) focusing `work`, or clear focus for `null`. */
  applyFocusWork: (work: Work | null) => void;
  /** Queue focusing the Hello / origin card (for `/about`). */
  applyFocusOrigin: () => void;
}

export interface InfiniteCanvasProps {
  works: Work[];
  /**
   * How surrounding cards stagger back in after focus closes.
   * Defaults to `focus` on mobile, `legacy` on desktop.
   * - `legacy` — original intro delays (distance from load-time center)
   * - `focus` — ripple from the clicked card
   */
  peerReturnStagger?: PeerReturnStagger;
  /** Custom React face for the middle / top-of-stack card (appears once) */
  originCard?: OriginCardConfig;
  /**
   * Extra pinned custom cards (random seats by default).
   * Each may supply a grid `render` face and/or focus-only `renderFocusContent`.
   */
  customCards?: CustomCardConfig[];
  /** Fired when the "Back to start" control should show/hide (render outside the masked canvas) */
  onRecenterAvailabilityChange?: (visible: boolean) => void;
  /** Parent assigns click handler for the external recenter control */
  recenterActionRef?: React.MutableRefObject<(() => void) | null>;
  /** Filled in by InfiniteCanvas once mounted — imperative focus-by-work for URL sync */
  focusBridgeRef?: React.MutableRefObject<CanvasFocusBridge | null>;
  /** Fired once the focus bridge above is populated (mount race guard for CSR-loaded canvas) */
  onBridgeReady?: () => void;
  /** Fired on user-gesture focus open/peek/close — used to drive push/replace/back */
  onFocusIntent?: (intent: FocusUrlIntent) => void;
}

export interface FocusSnapshot {
  /** Morph destination (focus layout position) in content space */
  contentCenterX: number;
  contentCenterY: number;
  /** Clicked card center — peers spread from / return toward this point */
  originCenterX: number;
  originCenterY: number;
  pushDistance: number;
  /** Scale so on-screen card width matches the detail text column */
  cardScale: number;
  detailWidth: number;
  scaledScreenHeight: number;
  cardTopScreenY: number;
  /** Card top for the Hello (hero) seat vs a work seat — phone swipe panels use their own */
  heroCardTopScreenY: number;
  workCardTopScreenY: number;
}

/** Morph canvas → swap to HTML → reverse handoff → card home → peers home */
export type FocusPhase = 'in' | 'settled' | 'out' | 'returning';
