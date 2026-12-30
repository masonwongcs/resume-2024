'use client';

import styles from './InfiniteCanvasItem.module.scss';

import React, { useCallback, useEffect, useRef, useState } from 'react';

import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions
} from 'motion/react';

import { isImageCached, markImageLoaded, preloadImage, useImageLoad } from '@/hooks/useImageLoad';

import { useGridImage } from '@/hooks/useGridImage';
import { FULL_SIZE, tilePixels } from '@/lib/gridImage';

import { TileLayers, TileVideo } from './TileLayers';
import { corsModeFor } from '@/lib/corsImage';

import {
  contentToClient,
  type InfiniteCanvasViewState,
  type ProximityFrameHandler,
  type ProximityResetHandler
} from './camera/canvasView';
import { getGlobeStyle, type GlobeFrameHandler } from './camera/globe';
import { CARD_BORDER_RADIUS_RATIO } from './focus/focusLayout';
import type { Work } from './types';

export interface InfiniteCanvasItemIntro {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  delay: number;
  opacity: number;
  zIndex: number;
}

export type InfiniteCanvasFocusMode = 'idle' | 'focused' | 'exiting' | 'returning';

export interface ProximityRegistration {
  onFrame: ProximityFrameHandler;
  onReset: ProximityResetHandler;
  onGlobe?: GlobeFrameHandler;
}

interface InfiniteCanvasItemProps {
  id: string;
  work: Work;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Canvas zoom the tile art should be sharp at (coarse steps, so tiles don't re-render with every zoom frame) */
  zoom?: number;
  intro?: InfiniteCanvasItemIntro;
  /** When false, intro items stay clustered until the spread is triggered */
  shouldSpread?: boolean;
  /**
   * During cluster hold: false keeps the card in a pre-stack pose until it is
   * released into the pile one-by-one. Defaults to true (already in stack / no intro).
   */
  stackEntered?: boolean;
  /**
   * Optional custom face (e.g. canvas animation). Replaces the work image.
   * Still participates in tilt / stack / focus chrome.
   */
  customContent?: React.ReactNode;
  /** Portal target for custom face — content is portaled in from the canvas parent */
  customContentHostRef?: React.Ref<HTMLDivElement>;
  /** Live canvas transform — read from refs, never triggers React renders */
  viewRef: React.RefObject<InfiniteCanvasViewState>;
  /** Gate effects during intro / reduced-capability contexts */
  proximityEnabled?: boolean;
  focusMode?: InfiniteCanvasFocusMode;
  /** Content-space animation target when focusing / exiting */
  focusX?: number;
  focusY?: number;
  focusScale?: number;
  focusOpacity?: number;
  /** Skip spring and jump to focus targets (handoff frames) */
  focusImmediate?: boolean;
  /** Shrink/fade in place when the grid home is too far off-screen */
  focusReturnDissolve?: boolean;
  /** Camera already parked — shrink at the grid seat without a lateral spring */
  focusReturnScaleOnly?: boolean;
  /** Stagger delay (seconds) when exiting / returning from focus */
  focusReturnDelay?: number;
  /**
   * Extra content-space Y nudge (e.g. sync origin morph with focus scroll).
   * Applied outside the focus spring so scrolling stays 1:1.
   */
  focusScrollNudgeY?: MotionValue<number>;
  /**
   * Extra content-space X nudge (e.g. sync origin morph with focus swipe / gallery slide).
   */
  focusScrollNudgeX?: MotionValue<number>;
  /** Register/unregister with the canvas's single proximity rAF */
  registerProximity?: (id: string, handlers: ProximityRegistration) => void;
  unregisterProximity?: (id: string) => void;
  onSelect: (id: string, work: Work) => void;
  /** Fired once when the card finishes springing into the load stack */
  onStackEnterComplete?: (id: string) => void;
  onIntroComplete?: (id: string) => void;
  /** Fired once when the focus morph spring settles */
  onFocusArrive?: (id: string) => void;
  /** Fired once when the focus card has sprung back to its grid home */
  onFocusReturnComplete?: (id: string) => void;
  /** Dim non-matching cards while canvas search is active (idle only) */
  searchDimmed?: boolean;
  /** Search easter egg — staggered dance bounce while idle */
  discoMode?: boolean;
  /** Ease dance back to rest when disco ends */
  discoExiting?: boolean;
}

const SEARCH_DIM_OPACITY = 0.22;
/** Hover then click within this window flashes once, not twice */
const FLASH_COOLDOWN_MS = 700;

/**
 * Hover lift (WorkTileLayer.lift). Animates the individual `translate`/`rotate`/`scale`
 * properties, which stack with the parallax `transform`. Layers rest at `scale: 1.08`
 * (see .infiniteCanvasItemLayer), so shadow scales are multiples of that.
 */
const LIFT_MS = 1000;
const easeOut = 'cubic-bezier(0.25, 0.8, 0.3, 1)';
const easeIn = 'cubic-bezier(0.55, 0, 0.9, 0.45)';
const LIFT_OBJECT_FRAMES: Keyframe[] = [
  { translate: '0 0', rotate: '0deg', easing: easeOut },
  // Up, tipping a little as one end leads
  { offset: 0.36, translate: '0 -11%', rotate: '-4deg', easing: 'ease-in-out' },
  { offset: 0.46, translate: '0 -11.6%', rotate: '-3.5deg', easing: easeIn },
  // Dropped: lands, settles level, one small bounce
  { offset: 0.7, translate: '0 0', rotate: '0.8deg', easing: easeOut },
  { offset: 0.83, translate: '0 -1.4%', rotate: '0deg', easing: easeIn },
  { offset: 1, translate: '0 0', rotate: '0deg' }
];
const LIFT_REST_SCALE = 1.08;
const LIFT_SHADOW_STEPS = [
  { scale: LIFT_REST_SCALE, opacity: 1, easing: easeOut },
  { offset: 0.36, scale: 0.88, opacity: 0.45, easing: 'ease-in-out' },
  { offset: 0.46, scale: 0.87, opacity: 0.43, easing: easeIn },
  // Impact spreads the shadow a touch
  { offset: 0.7, scale: 1.13, opacity: 1, easing: easeOut },
  { offset: 0.83, scale: 1.05, opacity: 0.9, easing: easeIn },
  { offset: 1, scale: LIFT_REST_SCALE, opacity: 1 }
];
/**
 * The shadow shrinks about its own centre (`origin`, % of the layer) without moving
 * transform-origin, which would also shift the resting 1.08 scale off the poster:
 * it scales about the layer centre and `translate` holds the origin point still.
 */
const liftShadowFrames = (origin?: string): Keyframe[] => {
  const [ox, oy] = origin ? origin.split(' ').map(Number) : [50, 50];
  return LIFT_SHADOW_STEPS.map(({ scale, ...rest }) => {
    const k = LIFT_REST_SCALE - scale;
    return { ...rest, scale: String(scale), translate: `${(k * (ox - 50)).toFixed(3)}% ${(k * (oy - 50)).toFixed(3)}%` };
  });
};
const SEARCH_DIM_OPACITY_DURATION = 0.7;

/** Stable 0–1 phase from item id so dance bounces aren't lockstep */
const discoStaggerFromId = (itemId: string) => {
  let hash = 0;
  for (let i = 0; i < itemId.length; i++) {
    hash = (hash * 31 + itemId.charCodeAt(i)) >>> 0;
  }
  return (hash % 1000) / 1000;
};

const springValues: SpringOptions = {
  damping: 30,
  stiffness: 100,
  mass: 2
};

const proximitySpringValues: SpringOptions = {
  // Overdamped — critical is ~2*sqrt(stiffness*mass); underdamping reads as a heartbeat
  damping: 36,
  stiffness: 160,
  mass: 1
};

const focusSpring = {
  type: 'spring' as const,
  stiffness: 150,
  damping: 22,
  mass: 0.85
};

/** Overdamped — no left/right overshoot when flying back to the grid */
const focusReturnSpring = {
  type: 'spring' as const,
  stiffness: 150,
  damping: 36,
  mass: 0.85
};

/** Soft spring so peers drift out / back in readably */
const exitSpring = {
  type: 'spring' as const,
  stiffness: 48,
  damping: 22,
  mass: 1.15
};

const peerReturnSpring = {
  type: 'spring' as const,
  stiffness: 120,
  damping: 22,
  mass: 0.9
};

const ROTATE_AMPLITUDE = 9;
/** Same local depth as React Bits Tilted Card — applied via transformPerspective */
const TILT_PERSPECTIVE = 800;
const SCALE_ON_PROXIMITY = 1.1;
const PROXIMITY_RADIUS_FACTOR = 2.1;
const MAGNET_STRENGTH = 10;
const IMAGE_PARALLAX = 4;
/** Hover this long before the full-size image loads, so sweeping across tiles doesn't */
const HOVER_LOAD_MS = 120;
const CARD_SHADOW_SRC = '/images/shadow.webp';
const SHADOW_REST_Y = 0;
const SHADOW_REST_OPACITY = 0;
const SHADOW_MAX_OPACITY = 0.5;
const SHADOW_REST_SCALE = 0.96;
const SHADOW_MAX_SCALE = 1.03;
/** How long shadow / image layers stay promoted after proximity ends */
const HOT_LAYER_LINGER_MS = 700;
/** Pre-stack pose — emerge from the progress pill and grow into the pile */
const STACK_ENTER_SCALE = 0;
/** Matches Loader pill: bottom 20px + half of 64px height */
const LOADER_PILL_CENTER_FROM_BOTTOM = 52;
const stackEnterSpring = {
  type: 'spring' as const,
  stiffness: 68,
  damping: 19,
  mass: 1.12
};

/**
 * Start at the pill (below), same X as the stack so the path lands dead center.
 */
const getPillApproachPose = (
  intro: InfiniteCanvasItemIntro,
  view: InfiniteCanvasViewState | null | undefined
) => {
  const vh = view?.height || (typeof window !== 'undefined' ? window.innerHeight : 800);
  const zoom = view?.zoom || 1;
  const dy = (vh / 2 - LOADER_PILL_CENTER_FROM_BOTTOM) / zoom;

  return {
    x: intro.x,
    y: intro.y + dy,
    rotate: intro.rotate,
    scale: STACK_ENTER_SCALE,
    // Full opacity for the whole stack enter — only scale / travel from the pill
    opacity: 1
  };
};

/**
 * Culled cards stay mounted in an overscan ring so pans never show empty edges,
 * but Chrome still pays per-frame rendering cost for every painted layer. Mark
 * cards outside viewport + margin so CSS can skip painting them.
 * Root must be the canvas's own overflow clip — with the implicit root, ancestor
 * clipping cancels rootMargin and cards would pop in at the edge.
 */
const OFFSCREEN_ROOT_MARGIN = '25%';
const offscreenObservers = new WeakMap<Element, IntersectionObserver>();

const getOffscreenObserver = (root: Element) => {
  let observer = offscreenObservers.get(root);
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) delete el.dataset.offscreen;
          else el.dataset.offscreen = '';
        }
      },
      { root, rootMargin: OFFSCREEN_ROOT_MARGIN }
    );
    offscreenObservers.set(root, observer);
  }
  return observer;
};

const smoothstep = (t: number) => t * t * (3 - 2 * t);

/**
 * Last target handed to each spring. Setting a spring always builds a new animation,
 * even when the target hasn't changed, and the proximity loop runs every frame, so a
 * resting pointer would otherwise restart every spring on the cards around it.
 */
const springTargets = new WeakMap<MotionValue<number>, number>();

const steer = (value: MotionValue<number>, next: number) => {
  if (springTargets.get(value) === next) return;
  springTargets.set(value, next);
  value.set(next);
};

const setMotion = (value: MotionValue<number>, next: number, immediate?: boolean) => {
  if (immediate && typeof (value as MotionValue<number> & { jump?: (v: number) => void }).jump === 'function') {
    (value as MotionValue<number> & { jump: (v: number) => void }).jump(next);
    springTargets.set(value, next);
    return;
  }
  steer(value, next);
};

const InfiniteCanvasItemComponent: React.FC<InfiniteCanvasItemProps> = ({
  id,
  work,
  x,
  y,
  width,
  height,
  zoom = 1,
  intro,
  shouldSpread = true,
  stackEntered = true,
  customContent,
  customContentHostRef,
  viewRef,
  proximityEnabled = true,
  focusMode = 'idle',
  focusX,
  focusY,
  focusScale = 1,
  focusOpacity = 1,
  focusImmediate = false,
  focusReturnDissolve = false,
  focusReturnScaleOnly = false,
  focusReturnDelay = 0,
  focusScrollNudgeY,
  focusScrollNudgeX,
  searchDimmed = false,
  discoMode = false,
  discoExiting = false,
  registerProximity,
  unregisterProximity,
  onSelect,
  onStackEnterComplete,
  onIntroComplete,
  onFocusArrive,
  onFocusReturnComplete
}) => {
  const hasCustomContent = customContent != null || customContentHostRef != null;
  // Gate opacity on the same URL we paint — thumbnails are what the grid shows
  const fullImageSrc = work.thumbnail || work.image;
  // A small copy at rest; a sharper one when zoomed in, the original when opened
  const imagePixels = focusMode === 'focused' ? FULL_SIZE : tilePixels(width * (work.tileFit ?? 1), zoom);
  const imageSrc = useGridImage(fullImageSrc, imagePixels);
  const heroSrc = work.focusThumbnail || fullImageSrc;
  const hoverLoadRef = useRef<number | undefined>(undefined);
  const imageLoaded = useImageLoad(imageSrc);
  // Custom faces are ready immediately (optional poster is decorative only)
  const isLoaded = hasCustomContent || imageLoaded;
  const itemRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = itemRef.current;
    const root = el?.closest('[data-canvas-viewport]');
    if (!el || !root || typeof IntersectionObserver === 'undefined') return;
    const observer = getOffscreenObserver(root);
    observer.observe(el);
    return () => {
      observer.unobserve(el);
      delete el.dataset.offscreen;
    };
  }, []);
  const prefersReducedMotion = useReducedMotion();
  // Gate 3D tilt/shine by pointer capability — NOT viewport width.
  // max-width was incorrectly killing desktop tilt in narrow windows / side panels.
  const [isTouchUi] = useState(
    () =>
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
  const shouldPlayIntro = Boolean(intro) && !prefersReducedMotion;
  /** Whole cluster-hold phase (awaiting enter + in pile) — blocks pan/proximity */
  const isClusterHold = shouldPlayIntro && !shouldSpread;
  const isAwaitingStack = isClusterHold && !stackEntered;
  const isClustered = isClusterHold && stackEntered;
  const isFocusing = focusMode !== 'idle';
  const hasLiveTile = !!work.tileVideo && !prefersReducedMotion;
  // One-shot hover effects (Work.tileFlash, Work.tileWord): each bump remounts
  // them so their CSS animations replay
  const [flashKey, setFlashKey] = useState(0);
  const [wordText, setWordText] = useState('');
  const lastFlashAtRef = useRef(0);
  const fireFlash = useCallback(() => {
    const hasLift = work.layers?.some((layer) => layer.lift);
    if ((!work.tileFlash && !work.tileWord && !hasLift) || prefersReducedMotion) return;
    const now = performance.now();
    // A click right after the hover effect shouldn't double-fire
    if (now - lastFlashAtRef.current < FLASH_COOLDOWN_MS) return;
    lastFlashAtRef.current = now;
    const words = work.tileWord?.text;
    if (words) setWordText(Array.isArray(words) ? words[Math.floor(Math.random() * words.length)]! : words);
    setFlashKey((k) => k + 1);
    if (hasLift) {
      itemRef.current?.querySelectorAll<HTMLElement>('[data-lift]').forEach((el) => {
        const frames = el.dataset.lift === 'shadow' ? liftShadowFrames(el.dataset.liftOrigin) : LIFT_OBJECT_FRAMES;
        el.animate(frames, { duration: LIFT_MS });
      });
    }
  }, [work.tileFlash, work.tileWord, work.layers, prefersReducedMotion]);
  const isFocusingRef = useRef(isFocusing);
  isFocusingRef.current = isFocusing;
  const globeRef = useRef<HTMLDivElement>(null);
  /** What the bend last wrote; reading it back from the element is slow */
  const globePoseRef = useRef({ transform: '', opacity: '' });
  const canUseProximity = useRef(false);
  const isClusteredRef = useRef(isClusterHold);
  const proximityEnabledRef = useRef(proximityEnabled && !isFocusing);
  const proximityEngagedRef = useRef(false);
  const isPointerOverRef = useRef(false);
  const focusArrivedRef = useRef(false);
  // Zoom has landed — the layer hint can go so the card re-rasterises at its
  // final scale (a will-change layer keeps its pre-zoom bitmap → blurry text)
  const [isFocusSettled, setIsFocusSettled] = useState(false);
  const focusReturnedRef = useRef(false);
  const stackEnterReportedRef = useRef(false);
  const prevFocusModeRef = useRef(focusMode);
  const peerReturnActiveRef = useRef(false);
  const peerReturnDelayRef = useRef(0);
  const [searchOpacityTween, setSearchOpacityTween] = useState(false);
  const layoutRef = useRef({ x, y, width, height });
  const baseZIndex = intro?.zIndex ?? 0;
  const baseZIndexRef = useRef(baseZIndex);

  const rotateX = useSpring(useMotionValue(0), springValues);
  const rotateY = useSpring(useMotionValue(0), springValues);
  const scale = useSpring(1, proximitySpringValues);
  const magnetX = useSpring(0, proximitySpringValues);
  const magnetY = useSpring(0, proximitySpringValues);
  const proximity = useSpring(0, proximitySpringValues);
  const zIndex = useMotionValue(baseZIndex);
  const shineX = useSpring(50, springValues);
  const shineY = useSpring(50, springValues);
  const shineOpacity = useSpring(0, springValues);
  const angle = useSpring(useMotionValue(180), springValues);
  const imageX = useSpring(0, springValues);
  const imageY = useSpring(0, springValues);
  const shadowX = useSpring(0, proximitySpringValues);
  const shadowY = useSpring(SHADOW_REST_Y, proximitySpringValues);
  const shadowOpacity = useSpring(SHADOW_REST_OPACITY, proximitySpringValues);
  const shadowScale = useSpring(SHADOW_REST_SCALE, proximitySpringValues);

  useEffect(() => {
    layoutRef.current = { x, y, width, height };
  }, [x, y, width, height]);

  useEffect(() => {
    baseZIndexRef.current = baseZIndex;
    if (!isFocusing) {
      zIndex.set(baseZIndex);
    }
  }, [baseZIndex, zIndex, isFocusing]);

  useEffect(() => {
    proximityEnabledRef.current = proximityEnabled && !isFocusing;
  }, [proximityEnabled, isFocusing]);

  useEffect(() => {
    isClusteredRef.current = isClusterHold;
  }, [isClusterHold]);

  useEffect(() => {
    canUseProximity.current =
      !prefersReducedMotion &&
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, [prefersReducedMotion]);

  const hotTimerRef = useRef<number | null>(null);
  const setHot = useCallback((hot: boolean) => {
    const el = itemRef.current;
    if (hotTimerRef.current != null) {
      window.clearTimeout(hotTimerRef.current);
      hotTimerRef.current = null;
    }
    if (!el) return;
    if (hot) {
      el.dataset.hot = '';
      return;
    }
    // Keep layers until the return springs settle, or they'd repaint every frame
    hotTimerRef.current = window.setTimeout(() => {
      hotTimerRef.current = null;
      if (!proximityEngagedRef.current && !isPointerOverRef.current) delete el.dataset.hot;
    }, HOT_LAYER_LINGER_MS);
  }, []);

  useEffect(
    () => () => {
      if (hotTimerRef.current != null) window.clearTimeout(hotTimerRef.current);
    },
    []
  );

  const resetProximity = useCallback(
    (immediate?: boolean) => {
      if (proximityEngagedRef.current) setHot(false);
      proximityEngagedRef.current = false;
      setMotion(scale, 1, immediate);
      setMotion(magnetX, 0, immediate);
      setMotion(magnetY, 0, immediate);
      setMotion(proximity, 0, immediate);
      setMotion(shadowX, 0, immediate);
      setMotion(shadowY, SHADOW_REST_Y, immediate);
      setMotion(shadowOpacity, SHADOW_REST_OPACITY, immediate);
      setMotion(shadowScale, SHADOW_REST_SCALE, immediate);
      if (!isPointerOverRef.current) {
        setMotion(shineOpacity, 0, immediate);
      }
      if (!isFocusing) {
        zIndex.set(baseZIndexRef.current);
      }
    },
    [scale, magnetX, magnetY, proximity, shadowX, shadowY, shadowOpacity, shadowScale, shineOpacity, zIndex, isFocusing, setHot]
  );

  useEffect(() => {
    if (isFocusing) {
      resetProximity(true);
      steer(rotateX, 0);
      steer(rotateY, 0);
      steer(imageX, 0);
      steer(imageY, 0);
      steer(shineOpacity, 0);
      if (focusMode === 'focused' || focusMode === 'returning') {
        zIndex.set(1000);
      } else {
        zIndex.set(0);
      }
    }
  }, [
    isFocusing,
    focusMode,
    resetProximity,
    rotateX,
    rotateY,
    imageX,
    imageY,
    shineOpacity,
    zIndex
  ]);

  const onProximityFrame = useCallback<ProximityFrameHandler>(
    (px, py, view) => {
      if (!canUseProximity.current || isClusteredRef.current || !proximityEnabledRef.current) {
        return;
      }

      const { x: contentX, y: contentY, width: w, height: h } = layoutRef.current;
      const center = contentToClient(contentX + w / 2, contentY + h / 2, view);
      const screenW = w * view.zoom;
      const screenH = h * view.zoom;

      const dx = px - center.x;
      const dy = py - center.y;
      const distance = Math.hypot(dx, dy);
      const radius = (Math.max(screenW, screenH) / 2) * PROXIMITY_RADIUS_FACTOR;
      const nextProximity = smoothstep(Math.max(0, 1 - distance / radius));

      if (nextProximity <= 0 && !proximityEngagedRef.current) {
        return;
      }

      if (nextProximity <= 0) {
        resetProximity();
        return;
      }

      if (!proximityEngagedRef.current) setHot(true);
      proximityEngagedRef.current = true;
      steer(proximity, nextProximity);
      steer(scale, 1 + nextProximity * (SCALE_ON_PROXIMITY - 1));

      // Unit vector from center → pointer (stable when dx≈0, unlike atan2 flips)
      const dist = Math.max(distance, 1);
      const pull = nextProximity * MAGNET_STRENGTH;
      // While hovering, magnet fights the tilt (React Bits is rotate+scale only)
      if (isPointerOverRef.current) {
        steer(magnetX, 0);
        steer(magnetY, 0);
      } else {
        steer(magnetX, (dx / dist) * pull);
        steer(magnetY, (dy / dist) * pull);
      }

      steer(shadowX, isPointerOverRef.current ? 0 : (dx / dist) * pull * 0.2);
      steer(shadowY, SHADOW_REST_Y + nextProximity * 3);
      steer(shadowOpacity, SHADOW_REST_OPACITY + nextProximity * (SHADOW_MAX_OPACITY - SHADOW_REST_OPACITY));
      steer(shadowScale, SHADOW_REST_SCALE + nextProximity * (SHADOW_MAX_SCALE - SHADOW_REST_SCALE));

      if (!isPointerOverRef.current) {
        steer(shineOpacity, nextProximity * 0.55);
        steer(shineX, 50 + (dx / (screenW / 2 || 1)) * 28);
        steer(shineY, 50 + (dy / (screenH / 2 || 1)) * 28);
        steer(angle, (Math.atan2(dx, -dy) * 180) / Math.PI);
      }

      // Don't mutate z-index every frame — discrete steps reorder neighbors and look like bouncing
    },
    [
      resetProximity,
      setHot,
      proximity,
      scale,
      magnetX,
      magnetY,
      shadowX,
      shadowY,
      shadowOpacity,
      shadowScale,
      shineOpacity,
      shineX,
      shineY,
      angle
    ]
  );

  const onGlobeFrame = useCallback<GlobeFrameHandler>((bend, view) => {
    const el = globeRef.current;
    if (!el) return;
    // Offscreen cards are hidden; focus morphs measure the flat pose
    const flat = isFocusingRef.current || itemRef.current?.dataset.offscreen !== undefined;
    if (flat && !globePoseRef.current.transform && !globePoseRef.current.opacity) return;
    const { x: contentX, y: contentY, width: w, height: h } = layoutRef.current;
    const center = contentToClient(contentX + w / 2, contentY + h / 2, view);
    const next = flat ? null : getGlobeStyle(center.x, center.y, view, bend);
    const transform = next?.transform ?? '';
    const opacity = next?.opacity ?? '';
    const pose = globePoseRef.current;
    if (pose.transform !== transform) el.style.transform = pose.transform = transform;
    if (pose.opacity !== opacity) el.style.opacity = pose.opacity = opacity;
  }, []);

  useEffect(() => {
    if (!registerProximity || !unregisterProximity) return;

    registerProximity(id, {
      onFrame: onProximityFrame,
      onReset: resetProximity,
      onGlobe: onGlobeFrame
    });

    return () => unregisterProximity(id);
  }, [id, registerProximity, unregisterProximity, onProximityFrame, resetProximity, onGlobeFrame]);

  useEffect(() => {
    if ((isClusterHold || !proximityEnabled || isFocusing) && proximityEngagedRef.current) {
      resetProximity(true);
    }
  }, [isClusterHold, proximityEnabled, isFocusing, resetProximity]);

  // Kill hover tilt during intro / focus — cards sit under the cursor at load and were tilting early
  useEffect(() => {
    if (isClusterHold || !proximityEnabled || isFocusing) {
      isPointerOverRef.current = false;
      steer(rotateX, 0);
      steer(rotateY, 0);
      steer(angle, 180);
      steer(imageX, 0);
      steer(imageY, 0);
      steer(shineOpacity, 0);
    }
  }, [
    isClusterHold,
    proximityEnabled,
    isFocusing,
    rotateX,
    rotateY,
    angle,
    imageX,
    imageY,
    shineOpacity
  ]);

  // Cards already at their home pose (e.g. center origin) never animate, so
  // onAnimationComplete never fires — report intro done immediately on spread.
  useEffect(() => {
    if (!shouldPlayIntro || !intro || !shouldSpread || isFocusing) return;
    const atHome =
      Math.abs(intro.x - x) < 1 &&
      Math.abs(intro.y - y) < 1 &&
      Math.abs(intro.rotate) < 0.5 &&
      Math.abs((intro.scale ?? 1) - 1) < 0.01;
    if (atHome) {
      onIntroComplete?.(id);
    }
  }, [shouldPlayIntro, intro, shouldSpread, isFocusing, x, y, id, onIntroComplete]);

  const borderGradientAngle = useTransform([rotateX, rotateY], ([rx, ry]: number[]) => {
    const tiltAngle = (Math.atan2(ry, rx) * 180) / Math.PI;
    let normalized = (tiltAngle + 135) % 360;
    if (normalized < 0) normalized += 360;
    return `${normalized}deg`;
  });

  const shineBackground = useTransform([shineX, shineY, rotateX, rotateY], ([sx, sy, rx, ry]: number[]) => {
    const rotXRad = (rx * Math.PI) / 180;
    const rotYRad = (ry * Math.PI) / 180;

    const adjustedX = sx + Math.sin(rotYRad) * 10;
    const adjustedY = sy + Math.sin(rotXRad) * 10;

    const absRotX = Math.abs(rx);
    const absRotY = Math.abs(ry);
    const maxRotation = Math.max(absRotX, absRotY);
    const normalizedTilt = maxRotation / ROTATE_AMPLITUDE;
    const intensity = 1.0 - normalizedTilt * 0.6;

    const baseSize = 150;
    const scaleX = baseSize * (1 + Math.abs(Math.sin(rotYRad)) * 0.3);
    const scaleY = baseSize * (1 + Math.abs(Math.sin(rotXRad)) * 0.3);

    return `radial-gradient(ellipse ${scaleX}% ${scaleY}% at ${adjustedX}% ${adjustedY}%, rgba(255, 255, 255, ${0.14 * intensity}), transparent 70%)`;
  });

  const shineRotation = useTransform(angle, (a: number) => `${a}deg`);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isFocusing || isClusteredRef.current || !proximityEnabledRef.current) return;
      const el = itemRef.current;
      if (!el) return;

      // Visual box (same as React Bits) — not layout math, which drifts under canvas zoom
      const rect = el.getBoundingClientRect();
      const offsetX = e.clientX - rect.left - rect.width / 2;
      const offsetY = e.clientY - rect.top - rect.height / 2;
      const halfW = rect.width / 2 || 1;
      const halfH = rect.height / 2 || 1;

      steer(rotateX, (offsetY / halfH) * -ROTATE_AMPLITUDE);
      steer(rotateY, (offsetX / halfW) * ROTATE_AMPLITUDE);
      steer(angle, (Math.atan2(offsetX, -offsetY) * 180) / Math.PI);
      steer(shineX, ((e.clientX - rect.left) / rect.width) * 100);
      steer(shineY, ((e.clientY - rect.top) / rect.height) * 100);
      steer(imageX, (offsetX / halfW) * -IMAGE_PARALLAX);
      steer(imageY, (offsetY / halfH) * -IMAGE_PARALLAX);
    },
    [rotateX, rotateY, angle, shineX, shineY, imageX, imageY, isFocusing]
  );

  const handleMouseEnter = useCallback(() => {
    if (isFocusing || isClusteredRef.current || !proximityEnabledRef.current) return;
    isPointerOverRef.current = true;
    setHot(true);
    fireFlash();
    // Likely to be opened next: have the full-size image ready
    window.clearTimeout(hoverLoadRef.current);
    hoverLoadRef.current = window.setTimeout(() => void preloadImage(heroSrc), HOVER_LOAD_MS);
    steer(magnetX, 0);
    steer(magnetY, 0);
    steer(shineOpacity, 1);
    zIndex.set(baseZIndexRef.current + 50);
  }, [shineOpacity, isFocusing, zIndex, magnetX, magnetY, setHot, fireFlash, heroSrc]);
  useEffect(() => () => window.clearTimeout(hoverLoadRef.current), []);

  const handleMouseLeave = useCallback(() => {
    window.clearTimeout(hoverLoadRef.current);
    isPointerOverRef.current = false;
    if (!proximityEngagedRef.current) setHot(false);
    steer(rotateX, 0);
    steer(rotateY, 0);
    steer(angle, 180);
    steer(imageX, 0);
    steer(imageY, 0);
    steer(shineOpacity, proximity.get() * 0.55);
    if (!isFocusing) {
      zIndex.set(baseZIndexRef.current);
    }
  }, [rotateX, rotateY, angle, imageX, imageY, shineOpacity, proximity, zIndex, isFocusing, setHot]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (focusMode === 'focused' || focusMode === 'exiting' || focusMode === 'returning') return;
      fireFlash();
      onSelect(id, work);
    },
    [onSelect, id, work, focusMode, fireFlash]
  );

  useEffect(() => {
    if (focusMode !== 'focused') {
      focusArrivedRef.current = false;
      setIsFocusSettled(false);
    }
    if (focusMode !== 'returning') {
      focusReturnedRef.current = false;
    }
  }, [focusMode]);

  const cardBorderRadius = width * CARD_BORDER_RADIUS_RATIO;
  // Capture stagger while exited so it survives the clearFocus → idle frame
  if (focusMode === 'exiting') {
    peerReturnDelayRef.current = focusReturnDelay;
  }
  if (prevFocusModeRef.current === 'exiting' && focusMode === 'idle') {
    peerReturnActiveRef.current = true;
  }
  if (focusMode === 'exiting' || focusMode === 'focused' || focusMode === 'returning') {
    peerReturnActiveRef.current = false;
  }
  prevFocusModeRef.current = focusMode;

  // Only apply search dim while idle so focus/intro springs own opacity otherwise
  const idleOpacity = searchDimmed && focusMode === 'idle' ? SEARCH_DIM_OPACITY : 1;
  // Keep slow opacity transition through the full undim (don't drop duration mid-tween).
  // Skip the timer on mount — every card was scheduling a setState during the intro.
  useEffect(() => {
    if (searchDimmed) {
      setSearchOpacityTween(true);
      return;
    }
    if (!searchOpacityTween) return;
    const id = window.setTimeout(() => setSearchOpacityTween(false), SEARCH_DIM_OPACITY_DURATION * 1000);
    return () => window.clearTimeout(id);
  }, [searchDimmed, searchOpacityTween]);
  const useSearchOpacityTween = searchDimmed || searchOpacityTween;

  const animateState = (() => {
    if (isAwaitingStack && intro) {
      return getPillApproachPose(intro, viewRef.current);
    }
    if (isClustered && intro) {
      return { x: intro.x, y: intro.y, rotate: intro.rotate, scale: intro.scale, opacity: 1 };
    }
    if (isFocusing) {
      return {
        x: focusX ?? x,
        y: focusY ?? y,
        rotate: 0,
        scale: focusScale,
        opacity: focusOpacity
      };
    }
    return { x, y, rotate: 0, scale: 1, opacity: idleOpacity };
  })();

  const transition =
    shouldPlayIntro && intro && shouldSpread && !isFocusing && focusMode === 'idle' && !peerReturnActiveRef.current
      ? {
          type: 'spring' as const,
          stiffness: 82,
          damping: 16,
          mass: 0.95,
          delay: intro.delay
        }
      : isAwaitingStack
        ? { duration: 0 }
        : isClustered && intro
          ? stackEnterSpring
          : focusImmediate
            ? { duration: 0 }
            : focusReturnDissolve
              ? exitSpring
              : focusReturnScaleOnly
                ? {
                    x: { duration: 0 },
                    y: { duration: 0 },
                    scale: focusReturnSpring,
                    opacity: focusReturnSpring
                  }
                : focusMode === 'returning'
                  ? focusReturnSpring
                  : focusMode === 'exiting'
              ? exitSpring
              : peerReturnActiveRef.current
                ? { ...peerReturnSpring, delay: peerReturnDelayRef.current }
                : isFocusing
                  ? focusSpring
                  : {
                      // Soft opacity enter when culled cards remount; keep spring for transform
                      ...focusSpring,
                      opacity: {
                        type: 'tween' as const,
                        duration: useSearchOpacityTween ? SEARCH_DIM_OPACITY_DURATION : 0.28,
                        ease: [0.22, 1, 0.36, 1]
                      }
                    };

  const discoActive = discoMode && focusMode === 'idle';
  const discoStagger = discoStaggerFromId(id);
  const discoDanceClass = !discoActive
    ? undefined
    : discoExiting
      ? styles.discoDanceExit
      : styles.discoDance;

  return (
    <motion.div
      ref={itemRef}
      className={styles.infiniteCanvasItem}
      data-focus={focusMode}
      data-tile={hasCustomContent ? undefined : work.tile}
      data-tile-shadow={hasCustomContent ? undefined : work.tileShadow}
      data-shape={hasCustomContent || work.tile === 'cutout' ? undefined : work.tileShape}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      initial={
        shouldPlayIntro && intro
          ? shouldSpread
            ? // Remount mid/post-spread — appear at home, don't re-play the peel
              { x, y, rotate: 0, scale: 1, opacity: 1 }
            : stackEntered
              ? {
                  x: intro.x,
                  y: intro.y,
                  rotate: intro.rotate,
                  scale: intro.scale,
                  opacity: 1
                }
              : getPillApproachPose(intro, viewRef.current)
          : isFocusing
            ? // Gallery swap may force-mount the return seat mid-focus — start in the
              // focused pose (often opacity 0) so we never flash the card at home.
              {
                x: focusX ?? x,
                y: focusY ?? y,
                rotate: 0,
                scale: focusScale,
                opacity: focusOpacity
              }
            : // Soft fade when culled cards remount; skip if the image was already painted this session
              {
                x,
                y,
                rotate: 0,
                scale: 1,
                opacity: hasCustomContent || isImageCached(imageSrc) ? 1 : 0
              }
      }
      animate={animateState}
      transition={transition}
      onAnimationComplete={() => {
        // Stack enter finished — tell parent so spread can wait for the last cards
        if (isClustered && intro && !stackEnterReportedRef.current) {
          stackEnterReportedRef.current = true;
          onStackEnterComplete?.(id);
        }
        if (shouldPlayIntro && shouldSpread && !isFocusing) {
          onIntroComplete?.(id);
        }
        if (focusMode === 'focused' && focusOpacity > 0.99 && !focusArrivedRef.current) {
          focusArrivedRef.current = true;
          setIsFocusSettled(true);
          onFocusArrive?.(id);
        }
        if (focusMode === 'returning' && !focusReturnedRef.current) {
          focusReturnedRef.current = true;
          onFocusReturnComplete?.(id);
        }
        if (peerReturnActiveRef.current && focusMode === 'idle') {
          peerReturnActiveRef.current = false;
        }
      }}
      style={{
        width,
        height,
        zIndex,
        // Drop compositor layers when idle — permanent willChange on every card is expensive.
        // Live tiles (clock, marquee, Lottie, video) skip the hint while zooming into focus:
        // a will-change layer would stretch its grid-size bitmap, so the soft text would
        // snap sharp when the focus copy takes over. Without it the one card re-rasterises.
        willChange:
          (focusMode !== 'idle' && !isFocusSettled && !hasLiveTile) || peerReturnActiveRef.current
            ? 'transform, opacity'
            : undefined,
        pointerEvents:
          focusMode === 'exiting' || focusMode === 'returning' || focusOpacity < 0.01 ? 'none' : 'auto',
        cursor: focusMode === 'focused' ? 'default' : undefined
      }}
    >
      {/* Globe bend while dragging — transform written by the camera loop */}
      <div ref={globeRef} className={styles.infiniteCanvasItemGlobe}>
      <motion.div
        style={{
          x: focusScrollNudgeX,
          y: focusScrollNudgeY,
          width: '100%',
          height: '100%',
          position: 'relative'
        }}
      >
      {/* Magnet pull stays in 2D — tilt layer only rotates/scales (React Bits pattern) */}
      <motion.div
        style={{
          x: isTouchUi ? 0 : magnetX,
          y: isTouchUi ? 0 : magnetY,
          width: '100%',
          height: '100%',
          position: 'relative'
        }}
      >
      {/* Disco dance lives here so it doesn't fight Motion layout/focus transforms */}
      <div
        className={discoDanceClass}
        style={
          discoActive
            ? ({
                ['--disco-stagger' as string]: `${discoStagger * 0.48}s`,
                ['--disco-duration' as string]: `${0.44 + discoStagger * 0.12}s`,
                // Alternate lean left/right so the crowd doesn't sway in unison
                ['--disco-tilt' as string]: `${discoStagger > 0.5 ? -3.2 : 3.2}deg`,
                width: '100%',
                height: '100%',
                position: 'relative'
              } as React.CSSProperties)
            : { width: '100%', height: '100%', position: 'relative' }
        }
      >
      <div
        className={styles.infiniteCanvasItemBackground}
        style={{
          // Stack formation only releases cards after preload — keep image visible
          opacity: isLoaded || isClusterHold ? 0 : 1
        }}
      />
      {!isTouchUi && (
        <motion.img
          className={styles.infiniteCanvasItemShadow}
          src={CARD_SHADOW_SRC}
          alt=""
          aria-hidden
          draggable={false}
          style={{
            x: shadowX,
            y: shadowY,
            scale: shadowScale,
            opacity: shadowOpacity
          }}
        />
      )}
      <motion.div
        className={styles.infiniteCanvasItemInner}
        style={{
          // Perspective in the same transform as rotate — stable under canvas pan/zoom
          // https://www.reactbits.dev/components/tilted-card
          transformPerspective: isTouchUi ? undefined : TILT_PERSPECTIVE,
          rotateX: isTouchUi ? 0 : rotateX,
          rotateY: isTouchUi ? 0 : rotateY,
          scale: isFocusing || isTouchUi ? 1 : scale,
          transformStyle: isTouchUi && !hasCustomContent ? undefined : 'preserve-3d',
          width: '100%',
          height: '100%',
          ['--tile-fit' as string]: work.tileFit,
          ['--card-border-radius' as string]: `${cardBorderRadius}px`
        }}
      >
        {/* A leaf element, so its per-frame values never restyle the card's contents */}
        {!isTouchUi && (
          <motion.div
            className={styles.infiniteCanvasItemGlow}
            aria-hidden
            style={{ opacity: proximity, ['--card-border-gradiet-angle' as string]: borderGradientAngle }}
          />
        )}
        {customContentHostRef ? (
          <div
            ref={customContentHostRef}
            className={styles.infiniteCanvasItemCustom}
            role="group"
            aria-label={work.name}
          />
        ) : hasCustomContent ? (
          <div className={styles.infiniteCanvasItemCustom} role="group" aria-label={work.name}>
            {customContent}
          </div>
        ) : work.tileVideo && !prefersReducedMotion ? (
          <TileVideo
            video={work.tileVideo}
            parallaxX={imageX}
            parallaxY={imageY}
            still={isTouchUi}
            visible={isLoaded || isClusterHold}
            workName={work.name}
          />
        ) : work.layers?.length ? (
          <TileLayers
            layers={work.layers}
            pixels={imagePixels}
            parallaxX={imageX}
            parallaxY={imageY}
            still={isTouchUi}
            visible={isLoaded || isClusterHold}
            workName={work.name}
          />
        ) : (
          <motion.img
            className={styles.infiniteCanvasItemImage}
            crossOrigin={corsModeFor(imageSrc)}
            src={imageSrc}
            alt={work.name}
            style={{
              opacity: isLoaded || isClusterHold ? 1 : 0,
              x: isTouchUi ? 0 : imageX,
              y: isTouchUi ? 0 : imageY,
              scale: 1.08
            }}
            decoding="async"
            // Culling already limits mounted cards — lazy would re-defer offscreen remounts
            loading="eager"
            onLoad={() => markImageLoaded(imageSrc)}
          />
        )}
        {work.tileFlash &&
          flashKey > 0 &&
          work.tileFlash.points.map((point, i) => (
            // Rides the image parallax; the image is drawn at 1.08 about its centre
            <motion.span
              key={`${flashKey}-${i}`}
              className={styles.infiniteCanvasItemFlash}
              data-flash-style={work.tileFlash?.style ?? 'camera'}
              aria-hidden
              style={{
                left: `${50 + (point.x - 0.5) * 108}%`,
                top: `${50 + (point.y - 0.5) * 108}%`,
                x: isTouchUi ? 0 : imageX,
                y: isTouchUi ? 0 : imageY,
                ['--flash-size' as string]: point.size ?? 1
              }}
            />
          ))}
        {work.tileWord && flashKey > 0 && wordText && (
          <motion.span
            key={`word-${flashKey}`}
            className={styles.infiniteCanvasItemWord}
            aria-hidden
            style={{
              left: `${50 + (work.tileWord.x - 0.5) * 108}%`,
              top: `${50 + (work.tileWord.y - 0.5) * 108}%`,
              x: isTouchUi ? 0 : imageX,
              y: isTouchUi ? 0 : imageY
            }}
          >
            {wordText}
          </motion.span>
        )}
        {!isTouchUi && (
          <motion.div
            className={styles.infiniteCanvasItemShine}
            style={{
              background: shineBackground,
              opacity: shineOpacity,
              pointerEvents: 'none',
              transformStyle: 'preserve-3d',
              backfaceVisibility: 'hidden',
              rotate: shineRotation
            }}
          />
        )}
      </motion.div>
      </div>
      </motion.div>
      </motion.div>
      </div>
    </motion.div>
  );
};

export const InfiniteCanvasItem = React.memo(InfiniteCanvasItemComponent);
