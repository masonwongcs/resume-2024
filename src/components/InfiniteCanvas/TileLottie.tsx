'use client';

import React, { useEffect, useRef, useState } from 'react';

import { motion } from 'motion/react';

import { loopClockSeconds } from './loopClock';

type LottieData = { fr: number; ip: number; op: number; w: number; h: number };
type LottiePlayer = typeof import('lottie-web/build/player/lottie_light').default;

// Player and JSON are fetched once per page, however many tiles show the animation
let playerPromise: Promise<LottiePlayer> | null = null;
const loadPlayer = () => (playerPromise ??= import('lottie-web/build/player/lottie_light').then((m) => m.default));

const dataCache = new Map<string, Promise<LottieData>>();
const loadData = (src: string) => {
  let data = dataCache.get(src);
  if (!data) {
    data = fetch(src).then((res) => {
      if (!res.ok) throw new Error(`Lottie ${src}: ${res.status}`);
      return res.json() as Promise<LottieData>;
    });
    // A failed fetch should be retried by the next copy, not cached
    data.catch(() => dataCache.delete(src));
    dataCache.set(src, data);
  }
  return data;
};

/**
 * Lottie layers with this class (`cl` in the JSON) turn towards the cursor, e.g. pupils.
 * An extra `lottie-look-<n>` class scales how far that layer travels (default 1).
 */
const LOOK_CLASS = 'lottie-look';
const LOOK_SCALE = /(?:^|\s)lottie-look-(\d*\.?\d+)(?:\s|$)/;
/** Furthest a look layer of scale 1 moves, in Lottie units (x / y) */
const LOOK_REACH_X = 1;
const LOOK_REACH_Y = 0.66;
/** Cursor distance (px) at which a look layer reaches its full offset */
const LOOK_FULL_DISTANCE = 160;
/** Share of the remaining distance a look layer eases each frame */
const LOOK_EASE = 0.18;

// One page-wide pointer, read by every Lottie copy's frame loop
const pointer = { x: 0, y: 0, active: false };
let pointerListeners = 0;
const onPointerMove = (e: PointerEvent) => {
  // Touch has no hover: a finger drag should not drag the gaze around
  pointer.active = e.pointerType === 'mouse';
  pointer.x = e.clientX;
  pointer.y = e.clientY;
};
const onPointerOut = (e: PointerEvent) => {
  if (!e.relatedTarget) pointer.active = false;
};
const watchPointer = () => {
  if (pointerListeners++ === 0) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerout', onPointerOut, { passive: true });
  }
  return () => {
    if (--pointerListeners === 0) {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerout', onPointerOut);
    }
  };
};

/**
 * Wraps each look layer's content in a group of our own. Lottie rewrites the
 * layer's transform every frame, but never touches the wrapper we offset.
 */
const createLook = (container: HTMLElement) => {
  const wrappers = [...container.querySelectorAll<SVGGElement>(`.${LOOK_CLASS}`)].map((layer) => {
    const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    wrapper.append(...layer.childNodes);
    layer.append(wrapper);
    const scale = Number(LOOK_SCALE.exec(layer.getAttribute('class') ?? '')?.[1] ?? 1);
    return { wrapper, scale };
  });
  if (!wrappers.length) return null;

  let x = 0;
  let y = 0;
  return () => {
    let tx = 0;
    let ty = 0;
    if (pointer.active) {
      const box = wrappers[0].wrapper.parentElement!.getBoundingClientRect();
      const dx = pointer.x - (box.left + box.width / 2);
      const dy = pointer.y - (box.top + box.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const reach = Math.min(1, dist / LOOK_FULL_DISTANCE);
        tx = (dx / dist) * reach * LOOK_REACH_X;
        ty = (dy / dist) * reach * LOOK_REACH_Y;
      }
    }
    const nx = x + (tx - x) * LOOK_EASE;
    const ny = y + (ty - y) * LOOK_EASE;
    if (Math.abs(nx - x) < 0.001 && Math.abs(ny - y) < 0.001) return;
    x = nx;
    y = ny;
    for (const { wrapper, scale } of wrappers) {
      wrapper.setAttribute('transform', `translate(${(x * scale).toFixed(3)} ${(y * scale).toFixed(3)})`);
    }
  };
};

/** Lottie layers with this class blink (squash vertically), all copies in step */
const BLINK_CLASS = 'lottie-blink';
/** Seconds between blinks, and how long the lids take to close and reopen */
const BLINK_EVERY = 4.2;
const BLINK_LENGTH = 0.16;

/**
 * Blink timed off the shared loop clock, so the canvas tile and the focus copy
 * blink together. Every third blink is a double blink.
 */
const createBlink = (container: HTMLElement) => {
  const wrappers = [...container.querySelectorAll<SVGGElement>(`.${BLINK_CLASS}`)].map((layer) => {
    const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    wrapper.append(...layer.childNodes);
    layer.append(wrapper);
    // Squash around each layer's own middle, not the SVG origin
    wrapper.style.transformBox = 'fill-box';
    wrapper.style.transformOrigin = 'center';
    return wrapper;
  });
  if (!wrappers.length) return null;

  const lid = (t: number) => (t >= 0 && t < BLINK_LENGTH ? Math.sin((t / BLINK_LENGTH) * Math.PI) : 0);
  let last = -1;
  return () => {
    const t = loopClockSeconds();
    const cycle = Math.floor(t / BLINK_EVERY);
    const local = t - cycle * BLINK_EVERY;
    const closed = Math.max(lid(local), cycle % 3 === 2 ? lid(local - BLINK_LENGTH * 1.6) : 0);
    const scale = Math.round((1 - closed * 0.9) * 100) / 100;
    if (scale === last) return;
    last = scale;
    const transform = scale === 1 ? '' : `scaleY(${scale})`;
    for (const wrapper of wrappers) wrapper.style.transform = transform;
  };
};

/**
 * Vector Lottie loop driven by the shared loop clock instead of its own timer:
 * every copy (canvas tiles, focus hero) draws the same frame, so the canvas →
 * focus hand-off continues the loop. Draws only while on screen, and stays
 * hidden until its first frame is drawn so the poster underneath shows instead.
 * Layers classed `lottie-look` follow the mouse; `lottie-blink` layers blink.
 */
export const SyncedLoopLottie: React.FC<{
  src: string;
  className: string;
  style?: React.ComponentProps<typeof motion.div>['style'];
  label?: string;
  onPlaying?: () => void;
}> = ({ src, className, style, label, onPlaying }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const onPlayingRef = useRef(onPlaying);
  onPlayingRef.current = onPlaying;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let raf = 0;
    let onScreen = false;
    let anim: ReturnType<LottiePlayer['loadAnimation']> | null = null;
    let lastFrame = -1;
    let look: (() => void) | null = null;
    let blink: (() => void) | null = null;
    const unwatchPointer = watchPointer();

    const draw = (data: LottieData) => {
      const frames = data.op - data.ip;
      // Whole frames only: Lottie redraws nothing when the frame has not changed
      const frame = Math.floor((loopClockSeconds() * data.fr) % frames);
      if (frame !== lastFrame) {
        anim?.goToAndStop(frame, true);
        lastFrame = frame;
      }
    };

    let tick = () => {};
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      cancelAnimationFrame(raf);
      if (onScreen) raf = requestAnimationFrame(tick);
    });
    io.observe(container);

    Promise.all([loadPlayer(), loadData(src)])
      .then(([lottie, data]) => {
        if (cancelled) return;
        anim = lottie.loadAnimation({
          container,
          renderer: 'svg',
          loop: false,
          autoplay: false,
          // Lottie writes into the data it is given — each copy gets its own
          animationData: structuredClone(data),
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
        });
        look = createLook(container);
        blink = createBlink(container);
        tick = () => {
          draw(data);
          look?.();
          blink?.();
          if (onScreen) raf = requestAnimationFrame(tick);
        };
        draw(data);
        setReady(true);
        onPlayingRef.current?.();
        if (onScreen) raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        // Poster stays in place when the animation cannot load
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      unwatchPointer();
      anim?.destroy();
    };
  }, [src]);

  return (
    <motion.div
      ref={containerRef}
      className={className}
      style={{ ...style, opacity: ready ? 1 : 0 }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
};
