'use client';

import styles from './TileMarquee.module.scss';

import React, { useEffect, useRef, useState } from 'react';

import { type MotionStyle, motion } from 'motion/react';

import { loopClockSeconds } from './loopClock';

type Direction = 'left-right' | 'right-left' | 'bottom-top';

const LOREM =
  'This is a very very very long content so I use Lorem ipsum dolor sit amet, consectetur ' +
  'adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ' +
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea ' +
  'commodo consequat.';

/** Window width as a share of the tile width (the window is 3:2, the tile 5:3) */
const WINDOW_WIDTH = 0.76;

/**
 * One marquee, the way react-simple-marquee builds it: two copies of the
 * content in a track that slides by half its length, forever. The negative
 * delay comes from the page-wide loop clock, so every copy of the tile
 * (grid and focus hero) shows the same position.
 */
const Run: React.FC<{
  direction: Direction;
  seconds: number;
  clock: number;
  className?: string;
  children: React.ReactNode;
}> = ({ direction, seconds, clock, className, children }) => (
  <div className={[styles.run, className].filter(Boolean).join(' ')} data-direction={direction}>
    <div
      className={styles.track}
      style={{
        animationDuration: `${seconds}s`,
        animationDelay: `-${clock % seconds}s`,
      }}
    >
      <div className={styles.copy}>
        <div className={styles.text}>{children}</div>
      </div>
      <div className={styles.copy}>
        <div className={styles.text}>{children}</div>
      </div>
    </div>
  </div>
);

const Lines: React.FC<{ count: number }> = ({ count }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className={styles.line} />
    ))}
  </>
);

/**
 * Live tile for React Simple Marquee: the package's own demo page (a browser
 * window of placeholder blocks) with its four marquees running inside it:
 * a vertical paragraph, a left-to-right line, a 3x-speed styled line and a
 * bottom-up line. Off screen it unmounts; on return the clock puts every
 * marquee back where it would have been, so nothing jumps or restarts.
 */
export const SyncedMarquee: React.FC<{
  className?: string;
  style?: MotionStyle;
  label?: string;
  onPlaying?: () => void;
}> = ({ className, style, label, onPlaying }) => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  // Clock time (s) when the tile last came into view; null while off screen
  const [clock, setClock] = useState<number | null>(null);
  const onPlayingRef = useRef(onPlaying);
  onPlayingRef.current = onPlaying;

  useEffect(() => {
    if (!node) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    const io = new IntersectionObserver(([entry]) =>
      setClock(entry.isIntersecting ? loopClockSeconds() : null)
    );
    ro.observe(node);
    io.observe(node);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, [node]);

  const ready = clock !== null && width > 0;
  useEffect(() => {
    if (ready) onPlayingRef.current?.();
  }, [ready]);

  return (
    <motion.div
      ref={setNode}
      className={[styles.marquee, className].filter(Boolean).join(' ')}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {ready && (
        // 1em = 1% of the window width, so every size below scales with the tile
        <div
          className={styles.window}
          // Plain HTML: the header glass redraws it from layout (LiquidGlass)
          data-glass-dom=""
          aria-hidden="true"
          style={{ fontSize: (width * WINDOW_WIDTH) / 100 }}
        >
          <div className={styles.titleBar}>
            <span data-dot="red" />
            <span data-dot="yellow" />
            <span data-dot="green" />
          </div>
          <div className={styles.body}>
            <div className={styles.blocks}>
              <div className={styles.block} />
              <div className={styles.block}>
                <Run direction="bottom-top" seconds={22} clock={clock} className={styles.lorem}>
                  {LOREM}
                </Run>
              </div>
            </div>
            <Lines count={2} />
            <Run direction="left-right" seconds={14} clock={clock} className={styles.simple}>
              This is a very simple left to right marquee
            </Run>
            <Lines count={4} />
            <Run direction="right-left" seconds={14 / 3} clock={clock} className={styles.fast}>
              This is a another marquee with the speed of 3x and custom style
            </Run>
            <Lines count={3} />
            <Run direction="bottom-top" seconds={7} clock={clock} className={styles.up}>
              This is a another marquee with bottom up direction
            </Run>
          </div>
        </div>
      )}
    </motion.div>
  );
};
