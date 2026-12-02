'use client';

import styles from './NotFound.module.scss';
import pageStyles from '@/app/page.module.scss';

import { useEffect, useMemo, useRef, useState } from 'react';

import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';

import { Background, Blob } from '@/components/Background';
import { Header } from '@/components/Header';
import {
  PaperCrumple,
  type PaperCrumpleReleaseInfo,
  type PaperCrumpleState
} from '@/components/PaperCrumple';
import { useHomeStore } from '@/store';

import { PaperCutDigit } from './PaperCutDigit';

const EASE = [0.16, 1, 0.3, 1] as const;
const DIGITS = ['4', '0', '4'] as const;
const SCORE_KEY = 'portfolio-404-bin';

type Toss = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
  ox: number;
  oy: number;
  image: string;
  points: number;
};

type BinSpot = { left: number; top: number };

const randomSpot = (): BinSpot => ({
  left: 8 + Math.random() * 58,
  top: 4 + Math.random() * 36
});

const readScore = () => {
  try {
    const stored = Number(sessionStorage.getItem(SCORE_KEY));
    return Number.isFinite(stored) && stored > 0 ? Math.min(999, Math.floor(stored)) : 0;
  } catch {
    return 0;
  }
};

const writeScore = (score: number) => {
  try {
    sessionStorage.setItem(SCORE_KEY, String(score));
  } catch {
    /* Private mode can reject storage. The tally still updates on the page. */
  }
};

const Bin = () => (
  <svg className={styles.binSvg} viewBox="0 0 72 88" aria-hidden="true">
    <path d="M14 24h44l-5.5 56h-33L14 24z" fill="#242424" />
    <path d="M27 30l-1.4 44M36 30v46M45 30l1.4 44" stroke="#fffef0" strokeOpacity="0.22" strokeWidth="1.5" fill="none" />
    <rect x="8" y="16" width="56" height="8" rx="2" fill="#141414" />
    <ellipse cx="36" cy="16" rx="24" ry="6" fill="#0e0e0e" />
    <ellipse cx="36" cy="15" rx="15" ry="2.6" fill="#3a3a3a" />
  </svg>
);
const SHEET_STEP = 118;
const SHEET_WIDTH = 140;
const SHEET_HEIGHT = 170;
const SHEET_TOTAL = SHEET_WIDTH + SHEET_STEP * (DIGITS.length - 1);

const composeScrapSheet = (root: HTMLElement) => {
  const svgs = Array.from(root.querySelectorAll('svg'));
  if (!svgs.length) return null;

  const bodies = svgs.map((svg, index) => {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.removeAttribute('class');
    clone.setAttribute('x', String(index * SHEET_STEP));
    clone.setAttribute('y', '0');
    clone.setAttribute('width', String(SHEET_WIDTH));
    clone.setAttribute('height', String(SHEET_HEIGHT));
    clone.setAttribute('overflow', 'visible');
    const liveText = svg.querySelectorAll('text');
    clone.querySelectorAll('filter').forEach((filter) => filter.remove());
    clone.querySelectorAll('[filter]').forEach((node) => node.removeAttribute('filter'));
    clone.querySelectorAll('polygon[fill="none"], line').forEach((node) => node.remove());
    clone.querySelectorAll('text').forEach((text, textIndex) => {
      const source = liveText[textIndex];
      if (!source) return;
      text.setAttribute('font-family', getComputedStyle(source).fontFamily);
    });
    return clone.outerHTML;
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_TOTAL}" height="${SHEET_HEIGHT}" viewBox="0 0 ${SHEET_TOTAL} ${SHEET_HEIGHT}">${bodies.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const rasterizeSheet = (svgUrl: string) =>
  new Promise<string>((resolve) => {
    const image = new Image();
    image.onload = () => {
      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((image.naturalWidth || SHEET_TOTAL) * scale));
      canvas.height = Math.max(1, Math.round((image.naturalHeight || SHEET_HEIGHT) * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        resolve(svgUrl);
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Straight-alpha edges are black. Bleed the scrap color into empty pixels so the sheet fringe stays clean.
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const { data, width, height } = pixels;
      const source = new Uint8ClampedArray(data);
      const at = (x: number, y: number) => (y * width + x) * 4;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = at(x, y);
          if (source[index + 3] > 200) continue;
          let red = 0;
          let green = 0;
          let blue = 0;
          let count = 0;
          for (let offsetY = -1; offsetY <= 1; offsetY++) {
            for (let offsetX = -1; offsetX <= 1; offsetX++) {
              const nextX = x + offsetX;
              const nextY = y + offsetY;
              if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
              const neighbor = at(nextX, nextY);
              if (source[neighbor + 3] <= 20) continue;
              red += source[neighbor];
              green += source[neighbor + 1];
              blue += source[neighbor + 2];
              count += 1;
            }
          }
          if (!count) continue;
          data[index] = red / count;
          data[index + 1] = green / count;
          data[index + 2] = blue / count;
        }
      }
      context.putImageData(pixels, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => resolve(svgUrl);
    image.src = svgUrl;
  });

const TossFlight = ({ toss, onDone }: { toss: Toss; onDone: () => void }) => {
  const ref = useRef<HTMLImageElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const start = performance.now();
    const duration = 560;
    const lift = Math.min(42, Math.hypot(toss.dx, toss.dy) * 0.16);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const p = 1 - (1 - t) ** 3;
      const arc = Math.sin(Math.PI * t) * lift;
      const scale = 1 - 0.86 * p;
      el.style.transform = `translate3d(${toss.dx * p}px, ${toss.dy * p - arc}px, 0) scale(${scale})`;
      if (t < 1) frame = requestAnimationFrame(tick);
      else doneRef.current();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [toss]);

  return (
    <img
      ref={ref}
      className={styles.toss}
      src={toss.image}
      alt=""
      draggable={false}
      style={{
        left: toss.x,
        top: toss.y,
        width: toss.w,
        height: toss.h,
        transformOrigin: `${toss.ox}% ${toss.oy}%`
      }}
    />
  );
};

const CrumpleCode = () => {
  const sourceRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const binRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef(0);
  const ballRef = useRef<Toss | null>(null);
  const busy = useRef(false);
  const tossTimer = useRef(0);
  const lingerTimer = useRef(0);
  const [src, setSrc] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const [pop, setPop] = useState(0);
  const [ball, setBall] = useState<Toss | null>(null);
  const [floater, setFloater] = useState<{ id: number; points: number } | null>(null);
  const [hot, setHot] = useState(false);
  const [phase, setPhase] = useState<PaperCrumpleState>('flat');
  const [linger, setLinger] = useState(false);
  const [spot, setSpot] = useState<BinSpot>({ left: 58, top: 46 });
  const [restWidth, setRestWidth] = useState(0);
  const binVisible = phase === 'holding' || phase === 'crumpled' || ball !== null || linger;

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => setRestWidth(Math.max(180, Math.round(node.clientWidth - 24)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const stored = readScore();
    scoreRef.current = stored;
    setScore(stored);
    return () => {
      window.clearTimeout(tossTimer.current);
      window.clearTimeout(lingerTimer.current);
    };
  }, []);

  const binAnimate = useMemo(() => {
    if (!binVisible) return { opacity: 0, y: -16, scale: 0.72, rotate: 0 };
    if (pop === 0) return { opacity: 1, y: 0, rotate: 0, scale: hot ? 1.08 : 1 };
    return { opacity: 1, y: [0, 6, 0], rotate: [0, -6, 2, 0], scale: [1.08, 0.94, 1] };
  }, [binVisible, pop, hot]);

  const shotAtBin = (info: PaperCrumpleReleaseInfo) => {
    const bin = binRef.current;
    if (!bin || info.crumple < 0.22) return null;
    const rect = bin.getBoundingClientRect();
    const mouthX = rect.left + rect.width / 2;
    const mouthY = rect.top + rect.height * 0.2;
    const dx = mouthX - info.clientX;
    const dy = mouthY - info.clientY;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = Math.hypot(info.velocityX, info.velocityY);
    const toward = (info.velocityX * dx + info.velocityY * dy) / dist;
    const overBin =
      info.clientX >= rect.left + rect.width * 0.12 &&
      info.clientX <= rect.right - rect.width * 0.12 &&
      info.clientY >= rect.top - 36 &&
      info.clientY <= rect.top + rect.height * 0.38;
    const aimed = speed >= 340 && toward >= speed * 0.5 && dist < 980;
    if (!overBin && !aimed) return null;
    const fromX = info.sheetLeft ?? info.paperX;
    const fromY = info.sheetTop ?? info.paperY;
    const width = info.sheetWidth ?? 0;
    const height = info.sheetHeight ?? 0;
    const paperX = info.paperX;
    const paperY = info.paperY;
    return {
      fromX,
      fromY,
      width,
      height,
      ox: width ? ((paperX - fromX) / width) * 100 : 50,
      oy: height ? ((paperY - fromY) / height) * 100 : 50,
      image: info.sheetImage ?? '',
      dx: mouthX - paperX,
      dy: mouthY - paperY,
      points: speed >= 1500 ? 3 : speed >= 700 ? 2 : 1
    };
  };

  const onHold = (info: PaperCrumpleReleaseInfo) => {
    const next = shotAtBin(info) !== null;
    setHot((value) => (value === next ? value : next));
  };

  const land = () => {
    window.clearTimeout(tossTimer.current);
    const current = ballRef.current;
    if (!current) return;
    ballRef.current = null;
    const next = Math.min(999, scoreRef.current + current.points);
    scoreRef.current = next;
    writeScore(next);
    setScore(next);
    setPop((value) => value + 1);
    setFloater({ id: current.id, points: current.points });
    setBall(null);
    setRound((value) => value + 1);
    setPhase('flat');
    setLinger(true);
    window.clearTimeout(lingerTimer.current);
    lingerTimer.current = window.setTimeout(() => setLinger(false), 720);
    busy.current = false;
  };

  const onStateChange = (state: PaperCrumpleState) => {
    if (busy.current) return;
    if (state === 'holding') setSpot(randomSpot());
    setPhase(state);
  };

  const onRelease = (info: PaperCrumpleReleaseInfo) => {
    setHot(false);
    if (busy.current) return false;
    const shotAim = shotAtBin(info);
    if (!shotAim || !shotAim.image) return false;

    const shot: Toss = {
      id: Date.now(),
      x: shotAim.fromX,
      y: shotAim.fromY,
      w: shotAim.width,
      h: shotAim.height,
      dx: shotAim.dx,
      dy: shotAim.dy,
      ox: shotAim.ox,
      oy: shotAim.oy,
      image: shotAim.image,
      points: shotAim.points
    };
    busy.current = true;
    ballRef.current = shot;
    setBall(shot);
    tossTimer.current = window.setTimeout(land, 780);
    return true;
  };

  useEffect(() => {
    let cancelled = false;
    const build = () => {
      const root = sourceRef.current;
      if (cancelled || !root) return;
      const next = composeScrapSheet(root);
      if (!next) return;
      void rasterizeSheet(next).then((png) => {
        if (!cancelled) setSrc(png);
      });
    };

    const ready = document.fonts?.ready;
    if (ready) void ready.then(build);
    else build();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className={styles.sheet}>
      <div ref={frameRef} className={styles.sheetMain} data-flying={ball ? 'true' : undefined}>
        <div ref={sourceRef} className={styles.sheetSource} data-hidden={src ? 'true' : undefined}>
          <h1 className={styles.code} aria-label="404">
            {DIGITS.map((char, index) => (
              <span key={`${char}-${index}`} className={styles.digit}>
                <PaperCutDigit char={char} index={index} />
              </span>
            ))}
          </h1>
        </div>
        {src ? (
          <PaperCrumple
            key={round}
            src={src}
            alt="404"
            imageFit="contain"
            scaleToFit
            width={SHEET_TOTAL}
            height={SHEET_HEIGHT}
            paperColor="#fffef0"
            shadow={false}
            detail={42}
            pixelRatio={1.5}
            restWidth={restWidth}
            releaseBehavior="restore"
            onRelease={onRelease}
            onHold={onHold}
            onStateChange={onStateChange}
            onError={() => setSrc(null)}
            dragRadius={4000}
            className={styles.sheetPaper}
            style={{
              position: 'fixed',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 2
            }}
          />
        ) : null}
      </div>

      <motion.div
        className={styles.binFore}
        initial={false}
        animate={binAnimate}
        transition={{ duration: 0.28, ease: EASE }}
        aria-hidden={!binVisible}
        style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
      >
        <p className={styles.tally} aria-live="polite">
          <span className={styles.tallyCount}>{score}</span>
          <span className="sr-only">{score === 1 ? ' scrap in the bin' : ' scraps in the bin'}</span>
        </p>
        <div ref={binRef} className={styles.bin} data-hot={hot ? 'true' : undefined}>
          <Bin />
          {floater ? (
            <motion.span
              key={floater.id}
              className={styles.points}
              initial={{ opacity: 1, y: 0, x: '-50%' }}
              animate={{ opacity: 0, y: -28, x: '-50%' }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
            >
              +{floater.points}
            </motion.span>
          ) : null}
        </div>
      </motion.div>

      {ball?.image ? <TossFlight toss={ball} onDone={land} /> : null}
    </div>
  );
};

const NotFound = () => {
  const reduceMotion = useReducedMotion() ?? false;
  const setIntroComplete = useHomeStore((state) => state.setIntroComplete);

  useEffect(() => {
    setIntroComplete(true);
  }, [setIntroComplete]);

  return (
    <>
      <Background />
      <Header />

      <main className={pageStyles.main}>
        <div className={styles.content}>
          <motion.div
            className={styles.stage}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.4, ease: EASE }}
          >
            {reduceMotion ? (
              <h1 className={styles.code} aria-label="404">
                {DIGITS.map((char, index) => (
                  <span key={`${char}-${index}`} className={styles.digit}>
                    <PaperCutDigit char={char} index={index} />
                  </span>
                ))}
              </h1>
            ) : (
              <CrumpleCode />
            )}
          </motion.div>

          <motion.p
            className={styles.message}
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.5, delay: reduceMotion ? 0 : 0.28, ease: EASE }}
          >
            This page isn&apos;t on the canvas.
            {!reduceMotion ? (
              <span className={styles.hint}> Crumple the scraps, then flick the wad into the bin.</span>
            ) : null}
          </motion.p>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.5, delay: reduceMotion ? 0 : 0.4, ease: EASE }}
          >
            <motion.div
              whileHover={reduceMotion ? undefined : { scale: 1.04 }}
              whileTap={reduceMotion ? undefined : { scale: 0.97 }}
            >
              <Link href="/" className={styles.homeLink}>
                Back to start
              </Link>
            </motion.div>
          </motion.div>
        </div>
        <Blob />
      </main>
    </>
  );
};

export { NotFound };
