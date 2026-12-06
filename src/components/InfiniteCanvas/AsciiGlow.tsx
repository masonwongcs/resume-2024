'use client';

import { useEffect, useRef } from 'react';

/**
 * Faint light-mode ASCII glow (after React Bits' "Gradient ASCII"): a warm wash
 * rising from the bottom edge, drawn in monospace glyphs that drift, flicker and
 * scramble under the cursor. Plain 2D canvas, ~24fps, and it only runs while
 * on screen and not paused — the canvas grid already moves a lot.
 */

/** Dimmest → brightest */
const CHARS = ' .·:-=+*x';
const SCRAMBLE_CHARS = '#%&*+=x0@$';
const FPS = 24;
/** One slow inhale + exhale */
const BREATH_SECONDS = 6;

/** Glyph ink: warm on the left, drifting to a soft blue on the right */
const INK_WARM: [number, number, number] = [205, 120, 82];
const INK_COOL: [number, number, number] = [104, 128, 206];
/** Ink shades pre-rendered into the glyph atlas (warm → cool) */
const INK_STEPS = 12;

/** Every glyph drawn, in atlas order; ' ' is never drawn */
const ATLAS_CHARS = Array.from(new Set((CHARS + SCRAMBLE_CHARS).replace(/ /g, '')));
const atlasIndex = (ch: string) => ATLAS_CHARS.indexOf(ch);
/** Brightness level → atlas column (-1 = blank) */
const LEVEL_TO_ATLAS = Array.from(CHARS, (ch) => (ch === ' ' ? -1 : atlasIndex(ch)));
const SCRAMBLE_TO_ATLAS = Array.from(SCRAMBLE_CHARS, atlasIndex);

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type AsciiGlowProps = {
  className?: string;
  /** Stop animating (e.g. while the card is open and the glow is faded out) */
  paused?: boolean;
};

export const AsciiGlow = ({ className, paused = false }: AsciiGlowProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const startLoopRef = useRef<(() => void) | null>(null);

  // The loop ends itself while paused — resume it when unpaused
  useEffect(() => {
    if (!paused) startLoopRef.current?.();
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0;
    let h = 0;
    let cell = 10;
    let cellW = 6;
    let cols = 0;
    let rows = 0;
    let seeds = new Float32Array(0);
    /** Per-cell scramble: when it started / ends (ms) and how strongly (0..1) */
    let scrambleFrom = new Float64Array(0);
    let scrambleUntil = new Float64Array(0);
    let scrambleStrength = new Float32Array(0);
    let onScreen = false;
    let frame = 0;
    let running = false;
    /** Latest end time of any scramble — lets idle frames skip the brush checks */
    let scrambleActiveUntil = 0;
    // Glyph atlas: every glyph × every ink shade, rendered once per resize so
    // the per-frame loop is drawImage + globalAlpha (no fillText, no colour strings)
    const atlas = document.createElement('canvas');
    const atlasCtx = atlas.getContext('2d');
    let glyphW = 1;
    let glyphH = 1;
    // Per-frame scratch, sized on resize
    let colWave = new Float32Array(0);
    let colInk = new Uint8Array(0);
    let lastDraw = 0;
    /** On-screen px per layout px when last rasterised (the canvas zoom scales the card) */
    let rasterScale = 1;
    const start = performance.now();

    const screenScale = () => {
      const width = canvas.offsetWidth;
      return width > 0 ? canvas.getBoundingClientRect().width / width : 1;
    };

    const resize = () => {
      // Layout size — unaffected by the canvas zoom transform
      w = canvas.offsetWidth;
      h = canvas.offsetHeight;
      if (!w || !h) return;
      // Rasterise at the size it's shown — the open card is zoomed ~2×, and a
      // bitmap made at grid size would be stretched blurry
      rasterScale = Math.max(0.25, screenScale());
      const dpr = Math.min(Math.min(window.devicePixelRatio || 1, 2) * rasterScale, 6);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Glyph size in on-screen px (small, even when the card is zoomed open),
      // converted back to layout px
      cell = Math.min(13, Math.max(7, (h * rasterScale) / 14)) / rasterScale;
      cellW = cell * 0.62;
      cols = Math.ceil(w / cellW);
      rows = Math.ceil(h / cell);
      seeds = Float32Array.from({ length: cols * rows }, () => Math.random());
      scrambleFrom = new Float64Array(cols * rows);
      scrambleUntil = new Float64Array(cols * rows);
      scrambleStrength = new Float32Array(cols * rows);
      colWave = new Float32Array(cols);
      colInk = new Uint8Array(cols);
      buildAtlas(dpr);
      draw(performance.now());
    };

    const buildAtlas = (dpr: number) => {
      if (!atlasCtx) return;
      glyphW = Math.max(1, Math.ceil(cellW * dpr));
      glyphH = Math.max(1, Math.ceil(cell * dpr));
      atlas.width = glyphW * ATLAS_CHARS.length;
      atlas.height = glyphH * INK_STEPS;
      atlasCtx.clearRect(0, 0, atlas.width, atlas.height);
      atlasCtx.font = `500 ${cell * 0.8 * dpr}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      atlasCtx.textAlign = 'center';
      atlasCtx.textBaseline = 'middle';
      for (let step = 0; step < INK_STEPS; step++) {
        const k = step / (INK_STEPS - 1);
        const [r, g, b] = INK_WARM.map((warm, j) => Math.round(warm + (INK_COOL[j] - warm) * k));
        atlasCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ATLAS_CHARS.forEach((ch, i) => {
          atlasCtx.fillText(ch, (i + 0.5) * glyphW, (step + 0.5) * glyphH);
        });
      }
    };

    const draw = (now: number) => {
      if (!w || !h) return;
      const t = reducedMotion ? 4 : (now - start) / 1000;
      // 0 → 1 → 0, eased at both ends (cosine), held at mid-breath for reduced motion
      const breath = reducedMotion ? 0.5 : 0.5 - 0.5 * Math.cos((t / BREATH_SECONDS) * Math.PI * 2);
      const swell = 0.75 + 0.35 * breath;
      ctx.clearRect(0, 0, w, h);

      // Wash: peach glow from the bottom, a faint blue bloom to one side
      const drift = Math.sin(t * 0.23);
      const cx = (0.5 + 0.16 * drift) * w;
      const washR = h * 1.05 * (0.88 + 0.22 * breath);
      const wash = ctx.createRadialGradient(cx, h * 1.15, 0, cx, h * 1.15, washR);
      wash.addColorStop(0, `rgba(255, 190, 152, ${0.75 * swell})`);
      wash.addColorStop(0.55, `rgba(255, 212, 186, ${0.38 * swell})`);
      wash.addColorStop(1, 'rgba(255, 230, 214, 0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, w, h);
      const bx = (0.82 + 0.08 * Math.sin(t * 0.19)) * w;
      const bloom = ctx.createRadialGradient(bx, h * 1.05, 0, bx, h * 1.05, h * 0.75 * (0.9 + 0.2 * breath));
      bloom.addColorStop(0, `rgba(178, 204, 255, ${0.5 * swell})`);
      bloom.addColorStop(1, 'rgba(178, 204, 255, 0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, w, h);

      // Glow field — a soft ellipse rising from below. Everything that only
      // depends on the frame, the column or the row is worked out once here.
      // Breathing: the glow swells up and out on the inhale, sinks on the exhale.
      const fx = 0.5 + 0.16 * drift;
      const fy = 1.1 + 0.05 * Math.sin(t * 0.31 + 1.3);
      const invRx = 1 / ((0.72 + 0.06 * Math.sin(t * 0.17)) * (0.9 + 0.15 * breath));
      const invRy = 1 / (0.9 * (0.84 + 0.26 * breath));
      const hue = 0.12 * Math.sin(t * 0.2);
      const flickerT = t * 2.2;
      for (let c = 0; c < cols; c++) {
        const u = (c + 0.5) / cols;
        colWave[c] = Math.sin(u * 7 + t * 0.8);
        colInk[c] = Math.round(smoothstep(0.35, 1, u + hue) * (INK_STEPS - 1));
      }
      const brushLive = scrambleActiveUntil > now;
      const levels = LEVEL_TO_ATLAS.length;

      for (let r = 0; r < rows; r++) {
        const v = (r + 0.5) / rows;
        const dy = (v - fy) * invRy;
        const dy2 = dy * dy;
        // Highest brightness this row can reach (wave + flicker headroom); rows
        // the glow never touches — the clean top of the card — are skipped
        if (!brushLive && 1 - Math.abs(dy) + 0.16 < 0.1 * 0.75) continue;
        const rowWave = 0.07 * Math.sin(v * 5 - t * 0.6);
        const y = (r + 0.5) * cell - cell / 2;
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const seed = seeds[i];
          const dx = ((c + 0.5) / cols - fx) * invRx;
          let b = smoothstep(0, 0.75, 1 - Math.sqrt(dx * dx + dy2) + rowWave * colWave[c]);
          // Flicker: cells trade a little brightness with time
          b += (seed - 0.5) * 0.16 * Math.sin(flickerT + seed * 40);
          // Soft brush: strength falls off from the cursor and fades out over
          // the cell's life, so there's no hard ring and no sudden snap back
          let brush = 0;
          if (brushLive && scrambleUntil[i] > now) {
            const life = (scrambleUntil[i] - now) / (scrambleUntil[i] - scrambleFrom[i]);
            brush = scrambleStrength[i] * smoothstep(0, 0.5, life);
          }
          const scrambled = brush > 0.05 && seed < 0.35 + brush;
          const shown = b >= 0.1 && seed <= 0.2 + b * 0.75;
          // Sparse at the fringe, fuller where it's bright
          if (!scrambled && !shown) continue;
          const glyph = scrambled
            ? SCRAMBLE_TO_ATLAS[(Math.random() * SCRAMBLE_TO_ATLAS.length) | 0]
            : LEVEL_TO_ATLAS[Math.min(levels - 1, (b * levels) | 0)];
          if (glyph < 0) continue;
          const base = shown ? Math.min(0.32, 0.06 + b * 0.3) * swell : 0;
          ctx.globalAlpha = scrambled ? base + (0.36 - base) * brush : base;
          ctx.drawImage(atlas, glyph * glyphW, colInk[c] * glyphH, glyphW, glyphH, c * cellW, y, cellW, cell);
        }
      }
      ctx.globalAlpha = 1;
    };

    let ticks = 0;
    const loop = (now: number) => {
      // Off screen or paused: let the loop end (no idle frame callbacks);
      // startLoop() picks it back up
      if (!onScreen || pausedRef.current) {
        running = false;
        return;
      }
      frame = requestAnimationFrame(loop);
      if (now - lastDraw < 1000 / FPS) return;
      lastDraw = now;
      // Re-rasterise when the on-screen zoom changes a lot (opening / closing)
      if (ticks % 8 === 0 && Math.abs(screenScale() / rasterScale - 1) > 0.15) resize();
      draw(now);
      // Lets the header glass (which repaints the Hello card by hand) refresh
      // its copy at ~6fps — slow drift, so no need to match the full rate
      if (++ticks % 4 === 0) canvas.dataset.tick = String(ticks);
    };

    const startLoop = () => {
      if (running || reducedMotion || !onScreen || pausedRef.current) return;
      running = true;
      frame = requestAnimationFrame(loop);
    };
    startLoopRef.current = startLoop;

    // Scramble the glyphs under the pointer; they settle a moment later.
    // Window-level: once open, the focus overlay sits above the card.
    const onPointerMove = (event: PointerEvent) => {
      if (pausedRef.current || !cols || !onScreen) return;
      const rect = canvas.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      ) {
        return;
      }
      // Screen → layout px (the card may be zoomed by the canvas transform)
      const x = ((event.clientX - rect.left) / rect.width) * w;
      const y = ((event.clientY - rect.top) / rect.height) * h;
      const radius = h * 0.22;
      const now = performance.now();
      for (let r = Math.max(0, Math.floor((y - radius) / cell)); r <= Math.min(rows - 1, (y + radius) / cell); r++) {
        for (let c = Math.max(0, Math.floor((x - radius) / cellW)); c <= Math.min(cols - 1, (x + radius) / cellW); c++) {
          const d = Math.hypot((c + 0.5) * cellW - x, (r + 0.5) * cell - y);
          if (d >= radius) continue;
          // Gaussian-ish falloff: full at the centre, nothing at the rim
          const strength = Math.exp(-((d / radius) ** 2) * 3);
          const i = r * cols + c;
          // Don't weaken a cell that's already scrambling harder
          if (scrambleUntil[i] > now && scrambleStrength[i] > strength) continue;
          scrambleFrom[i] = now;
          scrambleUntil[i] = now + 300 + Math.random() * 500;
          scrambleStrength[i] = strength;
          if (scrambleUntil[i] > scrambleActiveUntil) scrambleActiveUntil = scrambleUntil[i];
        }
      }
      if (reducedMotion) draw(now);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      startLoop();
    });
    visibility.observe(canvas);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    resize();

    return () => {
      cancelAnimationFrame(frame);
      running = false;
      startLoopRef.current = null;
      resizeObserver.disconnect();
      visibility.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden data-ascii-glow />;
};
