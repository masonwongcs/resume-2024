'use client';

import styles from './InfiniteCanvasItem.module.scss';

import React, { useCallback, useEffect, useState } from 'react';

import { type MotionValue, motion, useInView, useReducedMotion, useTransform } from 'motion/react';

import { useGridImage } from '@/hooks/useGridImage';
import { markImageLoaded } from '@/hooks/useImageLoad';

import { loopClockSeconds } from './loopClock';
import { SyncedFlipclock } from './TileFlipclock';
import { SyncedLoopLottie } from './TileLottie';
import { SyncedMarquee } from './TileMarquee';
import type { WorkTileLayer, WorkTileVideo } from './types';

/** Pixel drift per unit of depth, on top of the tile's base image parallax */
const LAYER_PARALLAX_GAIN = 4;

/** Emerge intro: first layer leaves after this, the next ones follow every EMERGE_STAGGER */
const EMERGE_DELAY = 0.2;
const EMERGE_STAGGER = 0.14;
const EMERGE_DURATION = 0.9;

const TileLayer: React.FC<{
  layer: WorkTileLayer;
  pixels: number;
  parallaxX: MotionValue<number>;
  parallaxY: MotionValue<number>;
  still: boolean;
  alt: string;
  /** Play the emerge intro now; null = no intro (show in place) */
  emergeIndex: number | null;
  emergeIn: boolean;
}> = ({ layer, pixels, parallaxX, parallaxY, still, alt, emergeIndex, emergeIn }) => {
  const x = useTransform(parallaxX, (v) => (still ? 0 : v * layer.depth * LAYER_PARALLAX_GAIN));
  const y = useTransform(parallaxY, (v) => (still ? 0 : v * layer.depth * LAYER_PARALLAX_GAIN));

  const src = useGridImage(layer.src, pixels);

  const img = (
    <motion.img
      className={styles.infiniteCanvasItemLayer}
      src={src}
      alt={alt}
      data-lift={layer.lift}
      data-lift-origin={layer.liftOrigin ? `${layer.liftOrigin.x} ${layer.liftOrigin.y}` : undefined}
      style={{ x, y }}
      decoding="async"
      loading="eager"
      onLoad={() => markImageLoaded(src)}
      draggable={false}
    />
  );

  const { emerge } = layer;
  if (!emerge || emergeIndex === null) return img;

  // Scale about the art's own centre, then slide that centre to `from`
  const start = {
    x: `${emerge.from.x - emerge.anchor.x}%`,
    y: `${emerge.from.y - emerge.anchor.y}%`,
    scale: emerge.scale,
    opacity: 0
  };
  return (
    <motion.div
      className={styles.infiniteCanvasItemLayerEmerge}
      style={{ transformOrigin: `${emerge.anchor.x}% ${emerge.anchor.y}%` }}
      initial={start}
      animate={emergeIn ? { x: '0%', y: '0%', scale: 1, opacity: 1 } : start}
      transition={{
        duration: EMERGE_DURATION,
        delay: EMERGE_DELAY + emergeIndex * EMERGE_STAGGER,
        ease: [0.22, 1, 0.36, 1],
        opacity: { duration: 0.35, delay: EMERGE_DELAY + emergeIndex * EMERGE_STAGGER }
      }}
    >
      {img}
    </motion.div>
  );
};

/**
 * Stacked parallax layers for a canvas tile. Reuses the tile's pointer spring
 * (`parallaxX/Y`), so layers ease exactly like the single-image parallax.
 */
export const TileLayers: React.FC<{
  layers: WorkTileLayer[];
  /** Physical pixels the tile's art covers across (see gridImage) */
  pixels: number;
  parallaxX: MotionValue<number>;
  parallaxY: MotionValue<number>;
  /** Touch UI has no hover — keep layers still */
  still: boolean;
  visible: boolean;
  workName: string;
}> = ({ layers, pixels, parallaxX, parallaxY, still, visible, workName }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  // Plays once per mount: the canvas unmounts off-screen tiles, so it replays
  // each time the tile scrolls back into view
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduceMotion = useReducedMotion();
  const intro = !reduceMotion;
  let emergeCount = 0;

  return (
    <div ref={ref} className={styles.infiniteCanvasItemLayers} style={{ opacity: visible ? 1 : 0 }}>
      {layers.map((layer, i) => (
        <TileLayer
          key={layer.src}
          layer={layer}
          pixels={pixels}
          parallaxX={parallaxX}
          parallaxY={parallaxY}
          still={still}
          // Only the first layer is announced; the rest are decoration
          alt={i === 0 ? workName : ''}
          emergeIndex={intro && layer.emerge ? emergeCount++ : null}
          emergeIn={inView && visible}
        />
      ))}
    </div>
  );
};

/** Seconds a copy may drift before it is snapped back to the shared clock */
const MAX_LOOP_DRIFT = 0.12;

/**
 * Silent looping transparent video locked to the shared clock. A copy mounted
 * later (e.g. the focus hero) seeks to the shared time instead of starting at 0,
 * and stays hidden until that seek has landed so frame 0 never flashes.
 */
const SyncedLoopVideo: React.FC<{
  video: WorkTileVideo;
  className: string;
  style?: React.ComponentProps<typeof motion.video>['style'];
  label?: string;
  onPlaying?: () => void;
}> = ({ video, className, style, label, onPlaying }) => {
  const [synced, setSynced] = useState(false);
  // Which <source> the browser chose decides the framing (see WorkTileVideo.hevcFit)
  const [playingHevc, setPlayingHevc] = useState(false);
  const fit = playingHevc ? video.hevcFit : undefined;

  const sync = useCallback((el: HTMLVideoElement) => {
    if (!Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = loopClockSeconds() % el.duration;
  }, []);

  // Off-screen copies stop decoding: each alpha video is two decode streams, and the
  // canvas keeps a ring of tiles mounted outside the viewport. Back on screen, the copy
  // re-seeks to the shared clock so it stays in step with the others.
  const videoRef = React.useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting) {
          if (!el.paused) return;
          sync(el);
          void el.play().catch(() => {});
        } else {
          // Also cancels a pending autoplay on a copy that mounts off screen
          el.pause();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [sync]);

  return (
    <motion.video
      ref={videoRef}
      className={className}
      style={{
        ...style,
        ...(fit && {
          height: `${fit.scale * 100}%`,
          translate: `${fit.x ?? 0}% ${fit.y ?? 0}%`
        }),
        opacity: synced ? 1 : 0
      }}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      onLoadedMetadata={(e) => {
        const el = e.currentTarget;
        if (video.hevc && video.hevcFit) setPlayingHevc(el.currentSrc.endsWith(video.hevc));
        sync(el);
      }}
      onSeeked={() => setSynced(true)}
      // Buffering stalls push a copy behind the clock — nudge it back when it drifts
      onTimeUpdate={(e) => {
        const el = e.currentTarget;
        const d = el.duration;
        if (el.seeking || el.paused || !Number.isFinite(d) || d <= 0) return;
        const target = loopClockSeconds() % d;
        const drift = ((target - el.currentTime + d * 1.5) % d) - d / 2;
        if (Math.abs(drift) > MAX_LOOP_DRIFT) el.currentTime = target;
      }}
      // Browsers that refuse the seek before data arrives still get shown
      onPlaying={() => {
        setSynced(true);
        onPlaying?.();
      }}
    >
      {video.hevc && <source src={video.hevc} type='video/quicktime; codecs="hvc1"' />}
      {video.webm && <source src={video.webm} type="video/webm" />}
    </motion.video>
  );
};

/**
 * Looping transparent video (or live Lottie) tile. HEVC (Safari) is listed first behind a
 * QuickTime type that only Safari claims; everyone else falls through to WebM.
 */
export const TileVideo: React.FC<{
  video: WorkTileVideo;
  parallaxX: MotionValue<number>;
  parallaxY: MotionValue<number>;
  still: boolean;
  visible: boolean;
  workName: string;
}> = ({ video, parallaxX, parallaxY, still, visible, workName }) => {
  const x = useTransform(parallaxX, (v) => (still ? 0 : v * LAYER_PARALLAX_GAIN));
  const y = useTransform(parallaxY, (v) => (still ? 0 : v * LAYER_PARALLAX_GAIN));

  return (
    <div className={styles.infiniteCanvasItemLayers} style={{ opacity: visible ? 1 : 0 }}>
      {video.flipclock ? (
        <SyncedFlipclock
          className={styles.infiniteCanvasItemFlipclock}
          style={{ x, y }}
          label={workName}
        />
      ) : video.marquee ? (
        <SyncedMarquee style={{ x, y }} label={workName} />
      ) : video.lottie ? (
        <SyncedLoopLottie
          src={video.lottie}
          className={styles.infiniteCanvasItemLottie}
          style={{ x, y, height: `${(video.scale ?? 0.5) * 100}%` }}
          label={workName}
        />
      ) : (
        <SyncedLoopVideo
          video={video}
          className={styles.infiniteCanvasItemVideo}
          style={{ x, y, height: `${(video.scale ?? 0.5) * 100}%` }}
          label={workName}
        />
      )}
    </div>
  );
};

/**
 * The same video over the focus hero's poster, on the shared clock so the
 * canvas → focus hand-off continues the loop. The poster underneath keeps
 * driving the morph and is hidden (via `data-video-playing`) once this plays.
 */
export const FocusTileVideo: React.FC<{ video: WorkTileVideo }> = ({ video }) => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  // The focus card can outlive this work (gallery nav) — drop the flag with us
  useEffect(() => {
    const card = node?.parentElement;
    return () => card?.removeAttribute('data-video-playing');
  }, [node]);
  const markPlaying = () => node?.parentElement?.setAttribute('data-video-playing', 'true');
  return (
    // data-focus-live: fades in when the focus layer is revealed (cross-fade with the canvas tile)
    <div ref={setNode} className={styles.infiniteCanvasItemLayers} data-focus-live>
      {video.flipclock ? (
        <SyncedFlipclock className={styles.infiniteCanvasItemFlipclock} onPlaying={markPlaying} />
      ) : video.marquee ? (
        <SyncedMarquee onPlaying={markPlaying} />
      ) : video.lottie ? (
        <SyncedLoopLottie
          src={video.lottie}
          className={styles.infiniteCanvasItemLottie}
          style={{ height: `${(video.scale ?? 0.5) * 100}%` }}
          onPlaying={markPlaying}
        />
      ) : (
        <SyncedLoopVideo
          video={video}
          className={styles.infiniteCanvasItemVideo}
          style={{ height: `${(video.scale ?? 0.5) * 100}%` }}
          onPlaying={markPlaying}
        />
      )}
    </div>
  );
};
