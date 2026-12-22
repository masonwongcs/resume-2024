'use client';

import styles from './landing.module.scss';

import { useEffect, useRef } from 'react';

import cx from 'classnames';

import type { Doodle } from './doodles';

const DAY = 200;
const ROW = 214;
/** Room above the first line for a doodle to stand in */
const TOP = 150;
const EDGE = 56;

/** The app's crayon icon, on a 24 by 24 sheet with its tip at 4.2, 19.9 */
const PEN =
  'M4.2 19.9C4.4 18.6 4.1 17.1 5.4 15.2S10.2 10.4 12 8.6 15.3 4.9 16.4 4.2s1.4 0 2 .4 1.3 1.2 1.5 1.8-.2.6-1 1.6-2.9 2.7-4.7 4.4-4.4 4.1-6.2 5.8-2.8 1.5-4.6 1.7M14.2 6.6c.6.5 1.1 1 1.7 1.6l1.5 1.7M5.5 15.4l1.7 1.4 1.5 1.7';

interface Spot extends Doodle {
  x: number;
  y: number;
  /** How far along the drawing this doodle appears, 0 to 1 */
  at: number;
}

/** One unbroken line: left to right, round the bend, then back again. */
function plan(doodles: Doodle[], columns: number, bleed: boolean) {
  const width = columns * DAY + EDGE * 2;
  const rows = Math.ceil(doodles.length / columns);
  const spots: Spot[] = [];
  let d = '';
  for (let row = 0; row < rows; row++) {
    const y = TOP + row * ROW;
    const back = row % 2 === 1;
    const at = (n: number) => (back ? width - n : n);
    if (row === 0) d = `M${bleed ? 0 : EDGE} ${y}`;
    for (let c = 0; c < columns; c++) {
      // Small, uneven dips so it never looks ruled
      const dip = [5, -4, 3, -6, 4, -3][(row * 2 + c) % 6];
      const x0 = EDGE + c * DAY;
      d += `C${at(x0 + 60)} ${y + dip} ${at(x0 + 130)} ${y - dip} ${at(x0 + DAY)} ${y}`;
      const doodle = doodles[row * columns + c];
      if (doodle) {
        spots.push({ ...doodle, x: at(x0 + DAY / 2), y, at: (row * columns + c + 0.55) / doodles.length });
      }
    }
    if (row < rows - 1) {
      const edge = at(width - EDGE);
      const out = at(width - 4);
      d += `C${out} ${y - 2} ${out} ${y + ROW + 3} ${edge} ${y + ROW}`;
    }
  }
  return { d, spots, width, height: TOP + (rows - 1) * ROW + 48 };
}

interface PenLineDrawingProps {
  doodles: Doodle[];
  columns: number;
  /** `load` draws once when the page opens, `scroll` follows the reader down the page */
  draw: 'load' | 'scroll';
  bleed?: boolean;
  label: string;
  className?: string;
}

export function PenLineDrawing({ doodles, columns, draw, bleed = false, label, className }: PenLineDrawingProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const { d, spots, width, height } = plan(doodles, columns, bleed);

  // Served fully drawn, so it's complete without scripts or with reduced motion.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const line = svg.querySelector<SVGPathElement>('[data-line]');
    const pen = svg.querySelector<SVGGElement>('[data-pen]');
    const items = Array.from(svg.querySelectorAll<SVGGElement>('[data-at]'));
    if (!line || !pen) return;
    const total = line.getTotalLength();
    let frame = 0;
    let shown = -1;

    const show = (progress: number) => {
      if (progress === shown) return;
      shown = progress;
      line.style.strokeDasharray = `${total}`;
      line.style.strokeDashoffset = `${total * (1 - progress)}`;
      const tip = line.getPointAtLength(total * progress);
      pen.setAttribute('transform', `translate(${tip.x} ${tip.y})`);
      for (const item of items) item.toggleAttribute('data-waiting', Number(item.dataset.at) > progress);
    };

    svg.setAttribute('data-ready', '');

    if (draw === 'load') {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, now - start) / 2600);
        show(1 - (1 - t) ** 2);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      show(0);
      frame = requestAnimationFrame(step);
      return () => cancelAnimationFrame(frame);
    }

    const follow = () => {
      frame = 0;
      const box = svg.getBoundingClientRect();
      if (!box.height) return;
      // The pen stays about two thirds of the way down the screen
      show(Math.min(1, Math.max(0, (window.innerHeight * 0.68 - box.top) / box.height)));
    };
    const ask = () => {
      frame ||= requestAnimationFrame(follow);
    };
    follow();
    // Capture, because the page may scroll inside <body> instead of the window
    document.addEventListener('scroll', ask, { passive: true, capture: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', ask, { capture: true });
      window.removeEventListener('resize', ask);
    };
  }, [draw, d]);

  return (
    <svg
      ref={svgRef}
      className={cx(styles.drawing, className)}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      fill="none"
    >
      <path data-line d={d} stroke="#211f1f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {spots.map((spot) => (
        <g key={spot.label} data-at={spot.at} className={styles.doodle}>
          <image href={spot.src} x={spot.x - spot.w / 2} y={spot.y - spot.h + 2} width={spot.w} height={spot.h} />
          <text x={spot.x} y={spot.y + 30} textAnchor="middle">
            {spot.label}
          </text>
        </g>
      ))}
      <g data-pen className={styles.pen}>
        <path
          d={PEN}
          transform="scale(1.7) translate(-4.2 -19.9)"
          fill="#f4f4f2"
          stroke="#211f1f"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
