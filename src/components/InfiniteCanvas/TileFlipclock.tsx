'use client';

import styles from './TileFlipclock.module.scss';

import React, { useEffect, useRef, useState } from 'react';

import { type MotionStyle, motion } from 'motion/react';

/** HH:MM:SS when true, HH:MM when false */
const SHOW_SECONDS = true;
const PAIRS = SHOW_SECONDS ? 3 : 2;

/** Clock width as a share of the tile, matching flipclock_cutout.png */
const FACE_WIDTH = SHOW_SECONDS ? 0.8 : 0.72;
/** Face width in em: 1.25em cards, a 0.1em gap inside each pair, 0.55em colons between pairs */
const FACE_EM = PAIRS * (2 * 1.25 + 0.1) + (PAIRS - 1) * 0.55;

/** A tick: one unhurried flip (under a second, so seconds never stack up) */
const FLIP_MS = 620;
/** Spin-up: cards rattle through digits like a departures board, landing left to right */
const SPIN_FLIP_MS = 130;
const SPIN_BASE_FLIPS = 6;
const SPIN_STAGGER_FLIPS = SHOW_SECONDS ? 2 : 3;
/** The clock changes on the wall-clock second, or on the minute without seconds */
const TICK_MS = SHOW_SECONDS ? 1000 : 60_000;
/** Extra wait after a turn before its flaps unmount, so the landing bounce finishes */
const FLIP_SETTLE_SLACK_MS = 60;

/**
 * The spin-up plays once per page load, on whichever copy is seen first. The canvas
 * unmounts tiles that pan out of view and mounts them again, so without this every
 * pan back would replay it.
 */
let hasSpunUp = false;

const timeDigits = (date: Date) =>
  [date.getHours(), date.getMinutes(), ...(SHOW_SECONDS ? [date.getSeconds()] : [])].flatMap((n) => [
    Math.floor(n / 10),
    n % 10
  ]);

const Half: React.FC<{ value: number; part: 'top' | 'bottom'; className?: string; style?: React.CSSProperties }> = ({
  value,
  part,
  className,
  style
}) => (
  <div className={[styles.half, styles[part], className].filter(Boolean).join(' ')} style={style}>
    <span>{value}</span>
  </div>
);

/**
 * One split-flap card. When `value` changes, the top flap (old digit) falls forward over
 * the hinge and the bottom flap (new digit) lands, the way a real flip clock turns.
 *
 * Once the turn is over the card settles back to two flat halves and the flaps unmount.
 * Leaving the finished 3D flaps in place to show the digit was fragile: Chrome can stop
 * painting backface-hidden 3D layers after the tile's own 3D context changes (the intro
 * flies tiles in with opacity, scale and rotation), and the hour cards, which do not flip
 * again for hours, then showed a missing flap until the next hour.
 */
const FlipCard: React.FC<{ value: number; duration: number }> = ({ value, duration }) => {
  const [shown, setShown] = useState({ value, prev: value, flip: 0, settled: true });
  if (shown.value !== value) {
    // A 0ms turn (catching up after coming back into view) has nothing to animate
    setShown({ value, prev: shown.value, flip: shown.flip + 1, settled: duration <= 0 });
  }
  const { prev, flip, settled } = shown;
  const timing = { animationDuration: `${duration / 2}ms` };

  useEffect(() => {
    if (settled) return;
    // A timer rather than animationend, which never fires if the animation is skipped
    const id = window.setTimeout(
      () => setShown((s) => (s.flip === flip ? { ...s, settled: true } : s)),
      duration + FLIP_SETTLE_SLACK_MS
    );
    return () => window.clearTimeout(id);
  }, [flip, settled, duration]);

  return (
    <div className={styles.card}>
      {/* Behind the flaps: next digit's top, previous digit's bottom (until settled) */}
      <Half value={value} part="top" />
      <Half value={settled ? value : prev} part="bottom" />
      {!settled && (
        <React.Fragment key={flip}>
          <Half value={prev} part="top" className={styles.flapDown} style={timing} />
          <Half
            value={value}
            part="bottom"
            className={styles.flapUp}
            style={{ ...timing, animationDelay: `${duration / 2}ms` }}
          />
        </React.Fragment>
      )}
      <i className={styles.hinge} />
    </div>
  );
};

/**
 * The viewer's local time (HH:MM:SS, or HH:MM with SHOW_SECONDS off) as a real split-flap
 * clock, in react-simple-flipclock's dark colours. The first copy on screen rattles through
 * digits and lands left to right (once per page load); after that the cards flip on the
 * wall-clock second or minute (so copies agree). Off screen nothing runs.
 */
export const SyncedFlipclock: React.FC<{
  className?: string;
  style?: MotionStyle;
  label?: string;
  onPlaying?: () => void;
}> = ({ className, style, label, onPlaying }) => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  // Client-only: the server's time would not match the viewer's
  const [digits, setDigits] = useState<number[] | null>(null);
  const [duration, setDuration] = useState(FLIP_MS);
  const onPlayingRef = useRef(onPlaying);
  onPlayingRef.current = onPlaying;

  useEffect(() => {
    if (!node) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    ro.observe(node);
    io.observe(node);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, [node]);

  useEffect(() => {
    if (!onScreen) return;
    const timers: number[] = [];

    const tick = (animate = true) => {
      const now = new Date();
      // Coming back into view: show the time as it is, without flipping to catch up
      setDuration(animate ? FLIP_MS : 0);
      setDigits(timeDigits(now));
      const intoTick = (now.getSeconds() * 1000 + now.getMilliseconds()) % TICK_MS;
      timers.push(window.setTimeout(tick, TICK_MS - intoTick + 5));
    };

    if (hasSpunUp) {
      tick(false);
      return () => timers.forEach((id) => window.clearTimeout(id));
    }
    hasSpunUp = true;

    // Each card starts a few digits back and flips forward to the time
    const target = timeDigits(new Date());
    const flipsLeft = target.map((_, i) => SPIN_BASE_FLIPS + i * SPIN_STAGGER_FLIPS);
    let current = target.map((d, i) => (d - flipsLeft[i] + 100) % 10);
    setDuration(SPIN_FLIP_MS);
    setDigits(current);

    const spinStep = () => {
      const real = timeDigits(new Date());
      current = current.map((d, i) => {
        if (flipsLeft[i] <= 0) return real[i];
        flipsLeft[i] -= 1;
        return flipsLeft[i] === 0 ? real[i] : (d + 1) % 10;
      });
      setDigits(current);
      if (flipsLeft.some((n) => n > 0)) timers.push(window.setTimeout(spinStep, SPIN_FLIP_MS));
      else timers.push(window.setTimeout(tick, SPIN_FLIP_MS));
    };

    timers.push(window.setTimeout(spinStep, 250));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [onScreen]);

  const ready = digits !== null && width > 0;
  useEffect(() => {
    if (ready) onPlayingRef.current?.();
  }, [ready]);

  const shown = digits ?? Array<number>(PAIRS * 2).fill(0);
  const pairs = Array.from({ length: PAIRS }, (_, i) => shown.slice(i * 2, i * 2 + 2));

  return (
    <motion.div
      ref={setNode}
      className={[styles.flipclock, className].filter(Boolean).join(' ')}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {ready && (
        <div
          className={styles.face}
          // Plain HTML: the header glass redraws it from layout (LiquidGlass), which is
          // also why the hinge and the colon dots are elements and not pseudo-elements
          data-glass-dom=""
          aria-hidden="true"
          style={{ fontSize: (width * FACE_WIDTH) / FACE_EM }}
        >
          {pairs.map((pair, i) => (
            <React.Fragment key={i}>
              {i > 0 && (
                <span className={styles.colon}>
                  <i />
                  <i />
                </span>
              )}
              <div className={styles.pair}>
                <FlipCard value={pair[0]} duration={duration} />
                <FlipCard value={pair[1]} duration={duration} />
              </div>
            </React.Fragment>
          ))}
        </div>
      )}
    </motion.div>
  );
};
