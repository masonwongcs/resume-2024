'use client';

import styles from './ShaderWarmup.module.scss';

import { useEffect, useRef, useState } from 'react';

import { drawQuad } from '@/components/Glisse/LiquidGlass';
import { useHomeStore } from '@/store';

// The two kinds of picture the cards use: one with transparency, and a photo. Photos stay in
// the colour format they were compressed in, which takes GPU programs of its own.
const SHADOW_SRC = '/images/shadow.webp';
const PHOTO_SRC = 'data:image/webp;base64,UklGRj4AAABXRUJQVlA4IDIAAAAwAwCdASpAADAAPjEYi0QiIaERVAAgAwS0gAAK0iPrHmywAP7+Rer+kulyGiXgAAAAAA==';
// Browsers draw small 2D canvases on the CPU, which would compile nothing
const CANVAS_W = 384;
const CANVAS_H = 256;
/** Unmounting sooner could drop the last drawing before it reaches the GPU */
const FLUSH_MS = 400;

// The ways the glass header draws a picture (LiquidGlass `paintBackdrop`): plain, faded and
// darkened, lined up with the pixel grid, between pixels, and tilted; in the open and clipped.
const drawPicture = (ctx: CanvasRenderingContext2D, picture: HTMLImageElement) => {
  const { naturalWidth: w, naturalHeight: h } = picture;
  const src = { sx: w * 0.1, sy: h * 0.1, sw: w * 0.8, sh: h * 0.8 };
  const flat = (x: number, y: number) => ctx.drawImage(picture, src.sx, src.sy, src.sw, src.sh, x, y, 40, 28);
  const tilted = (x: number, y: number) =>
    drawQuad(ctx, picture, src, [
      { left: x, top: y },
      { left: x + 40.3, top: y + 1.7 },
      { left: x + 1.2, top: y + 28.4 },
      { left: x + 39.1, top: y + 26.6 }
    ]);
  [
    { x: 8, y: 8, draw: flat },
    { x: 8.4, y: 88.4, draw: flat },
    { x: 8.4, y: 168.4, draw: tilted }
  ].forEach(({ x, y, draw }) => {
    [false, true].forEach((clipped) => {
      const top = clipped ? y + 36 : y;
      ctx.save();
      if (clipped) {
        ctx.beginPath();
        ctx.rect(x + 4.3, top + 4.3, 172.4, 18.4);
        ctx.clip();
      }
      draw(x, top);
      ctx.globalAlpha = 0.5;
      draw(x + 48, top);
      if ('filter' in ctx) {
        ctx.filter = 'brightness(0.6)';
        draw(x + 96, top);
        ctx.globalAlpha = 1;
        draw(x + 144, top);
      }
      ctx.restore();
    });
  });
};

// Card backgrounds: gradients with square and rounded corners, solid or faded, clipped or not
const drawBoxes = (ctx: CanvasRenderingContext2D) => {
  const fill = ctx.createLinearGradient(0, 0, 200, 60);
  fill.addColorStop(0, '#fff');
  fill.addColorStop(1, '#eee');
  [false, true].forEach((clipped, i) => {
    ctx.save();
    ctx.translate(240.4, 8.4 + i * 100);
    if (clipped) {
      ctx.beginPath();
      ctx.rect(4, 4, 122, 64);
      ctx.clip();
    }
    [1, 0.5].forEach((alpha, j) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fill;
      [0, 8].forEach((radii, k) => {
        ctx.beginPath();
        ctx.roundRect(j * 60, k * 40, 50, 32, radii);
        ctx.fill();
      });
    });
    ctx.restore();
  });
};

/**
 * The first time a page uses a visual effect, the browser compiles a GPU program for it,
 * and everything freezes for up to a third of a second meanwhile. Left alone that happens
 * on a new visitor's first hover and first drag. This draws those effects once, unseen,
 * while the loader is up; the compiled programs are then kept for the whole visit.
 */
export const ShaderWarmup = () => {
  const loaded = useHomeStore((state) => state.loaded);
  const flatRef = useRef<HTMLCanvasElement>(null);
  const smoothRef = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const flat = flatRef.current?.getContext('2d');
    const smooth = smoothRef.current?.getContext('2d');
    if (!flat || !smooth) return;

    // Curved shapes switch a canvas to smoothed drawing, which has its own set of
    // programs, so everything is drawn once on a canvas with them and once without.
    let waiting = 2;
    let flushTimer = 0;
    const settle = () => {
      waiting -= 1;
      if (waiting === 0) flushTimer = window.setTimeout(() => setDrawn(true), FLUSH_MS);
    };
    const images = [SHADOW_SRC, PHOTO_SRC].map((src) => {
      const image = new Image();
      image.onload = () => {
        [flat, smooth].forEach((ctx) => {
          // An opaque fill first, as the glass does: drawing over a cleared canvas differs
          ctx.fillStyle = '#fffef0';
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
          drawPicture(ctx, image);
        });
        drawBoxes(smooth);
        settle();
      };
      image.onerror = settle;
      image.src = src;
      return image;
    });

    return () => {
      images.forEach((image) => {
        image.onload = null;
        image.onerror = null;
      });
      window.clearTimeout(flushTimer);
    };
  }, []);

  if (loaded && drawn) return null;

  return (
    <div className={styles.warmup} aria-hidden>
      {/* data-liquid-glass-surface keeps the glass from picturing these */}
      <div className={styles.tilted}>
        <canvas ref={flatRef} width={CANVAS_W} height={CANVAS_H} data-liquid-glass-surface="" />
        <canvas ref={smoothRef} width={CANVAS_W} height={CANVAS_H} data-liquid-glass-surface="" />
      </div>
      <div className={styles.card}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.image} src={SHADOW_SRC} alt="" aria-hidden="true" />
        <div className={styles.shineFlat} />
        <div className={styles.shineSquare} />
        <div className={styles.glow} />
        <div className={styles.shineLayer} />
      </div>
      <div className={styles.corner}>
        <div />
      </div>
      <div className={styles.dimmed} />
      <div className={styles.flash} />
      <div className={styles.cutout}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SHADOW_SRC} alt="" aria-hidden="true" />
      </div>
      <div className={styles.content}>
        <i />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PHOTO_SRC} alt="" aria-hidden="true" />
        <svg viewBox="0 0 24 16">
          <path d="M2 14C4 2 14 2 22 12Z" fill="#fffef0" stroke="#fffdee" />
        </svg>
        <span>a</span>
        <b>a</b>
      </div>
    </div>
  );
};
