'use client';

import styles from './OriginHeroCard.module.scss';

import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import cx from 'classnames';

import { getAboutParagraphs, getYearsCoding } from '@/lib/aboutContent';

import { AsciiGlow } from './AsciiGlow';
import { CustomCard } from './CustomCard';
import { Pill } from './Emoji3D';
import { OriginAboutPanel } from './focus/OriginAboutPanel';
import type { OriginCardRenderProps, Work } from './types';

/** Memoji cut-out (waving) — reads as the "hello" on its own */
const AVATAR_SRC = '/images/work/me.webp';

/**
 * Memoji climbing out of a hole in the name pill. The mask keeps everything
 * above the disc's centre line plus the disc itself, so whatever sinks below
 * the rim disappears into the portal.
 */
const AvatarPortal = () => (
  <span className={styles.portal} aria-hidden>
    <span className={styles.portalMask}>
      <span className={styles.portalRise}>
        <img src={AVATAR_SRC} alt="" draggable={false} decoding="async" />
      </span>
    </span>
  </span>
);

/**
 * Hello faces currently on screen. While any is visible, <html> carries
 * [data-hello-visible] so the header can show the "MW" monogram instead of
 * repeating the name the card already says (see Header.module.scss).
 */
const visibleHelloFaces = new Set<Element>();
const syncHelloVisible = () => {
  document.documentElement.toggleAttribute('data-hello-visible', visibleHelloFaces.size > 0);
};

/** Pill + trailing punctuation that must never wrap apart */
const Glued = ({ children }: { children: ReactNode }) => <span className={styles.glued}>{children}</span>;

const BODY_LINES: ReactNode[] = [
  <>
    A full&#8209;stack engineer in{' '}
    <Glued>
      <Pill icon="singapore-flag">Singapore</Pill>,
    </Glued>
  </>,
  <>crafting UI for {getYearsCoding()}+ years.</>,
  <>
    Now at{' '}
    <Glued>
      <Pill icon="serum-dropper">L&apos;Oréal</Pill>,
    </Glued>{' '}
    previously{' '}
    <Glued>
      <Pill icon="aesop-bottle">Aesop</Pill>.
    </Glued>
  </>
];

/**
 * Hello card face — one continuous state change that rides the focus zoom:
 * - grid: "Hi, I'm [Memoji Mason]" centred on a plain light card — the Memoji
 *   climbs out of a portal in the pill on load and peeks half-out
 * - expanded: the card surface fades away, the greeting (never swapped) drifts up and
 *   eases down to ~half size, and the body fades in underneath it.
 * `inFocus` flips when the zoom starts, so this plays *with* the morph and
 * reverses with the zoom-out. Everything is opacity + one transform — no reflow.
 * (Previous marquee + Memoji face is kept in `OriginMarqueeCard`.)
 */
export const OriginHeroCard = ({ onActivate, inFocus = false }: OriginCardRenderProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const greetingRef = useRef<HTMLParagraphElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutOpenRef = useRef(false);
  aboutOpenRef.current = aboutOpen;
  const closeAbout = useCallback(() => setAboutOpen(false), []);

  // Report on-screen visibility for the header monogram (transform-aware)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) visibleHelloFaces.add(stage);
        else visibleHelloFaces.delete(stage);
        syncHelloVisible();
      },
      { threshold: 0.35 }
    );
    observer.observe(stage);
    return () => {
      observer.disconnect();
      visibleHelloFaces.delete(stage);
      syncHelloVisible();
    };
  }, []);

  // Lift so the shrunk greeting + body end up centred together.
  // offsetHeight is layout px — unaffected by the canvas zoom transform.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const greeting = greetingRef.current;
    const body = bodyRef.current;
    if (!stage || !greeting || !body) return;
    const update = () => {
      // Expanded scale lives in CSS (--greeting-scale) so it can differ per breakpoint
      const scale = parseFloat(getComputedStyle(stage).getPropertyValue('--greeting-scale')) || 1;
      // Block = greeting's layout box; body hangs below it. Once the greeting
      // shrinks from its bottom edge, the visible stack spans
      // [bottom - scale·H, bottom + body], so lift by half of (H·(1-scale) + body).
      const lift = (greeting.offsetHeight * (1 - scale) + body.offsetHeight) / 2;
      stage.style.setProperty('--lift', `${lift}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(body);
    observer.observe(greeting);
    return () => observer.disconnect();
  }, []);

  // While open, the focus overlay sits above this card and the canvas ignores
  // pointer input, so :hover and clicks never reach it. Hit-test our own
  // targets instead: pills get [data-hovered] (styled in Emoji3D), and the
  // name pill gets hover + click (it opens the full about text).
  useEffect(() => {
    const body = bodyRef.current;
    const more = moreRef.current;
    if (!inFocus || !body || !more) return;
    let frame = 0;
    let current: Element | null = null;
    const root = document.documentElement;
    const within = (el: Element, x: number, y: number, pad = 0) => {
      const r = el.getBoundingClientRect();
      return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    };

    const setHovered = (next: Element | null) => {
      if (next === current) return;
      current?.removeAttribute('data-hovered');
      next?.setAttribute('data-hovered', '');
      current = next;
      // Pointer cursor over the link even though the overlay owns the cursor
      if (next === more) root.setAttribute('data-origin-link-hover', '');
      else root.removeAttribute('data-origin-link-hover');
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (aboutOpenRef.current) return setHovered(null);
        const { clientX: x, clientY: y } = event;
        if (within(more, x, y)) return setHovered(more);
        const pills = Array.from(body.querySelectorAll('[data-pill]'));
        setHovered(pills.find((el) => within(el, x, y)) ?? null);
      });
    };
    const onClick = (event: MouseEvent) => {
      if (aboutOpenRef.current || !within(more, event.clientX, event.clientY)) return;
      // Claim the click before the overlay (scrim / swipe layer) sees it
      event.preventDefault();
      event.stopPropagation();
      setAboutOpen(true);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('click', onClick, { capture: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick, { capture: true });
      setHovered(null);
    };
  }, [inFocus]);

  // Closing the card closes the panel with it
  useEffect(() => {
    if (!inFocus) setAboutOpen(false);
  }, [inFocus]);

  return (
    <CustomCard
      className={cx(styles.originHeroCard, inFocus && styles.isExpanded)}
      onActivate={onActivate}
      aria-label="Hello — about Mason Wong"
    >
      {/* data-origin-face lets the canvas host drop its dark fill (see InfiniteCanvasItem) */}
      <div
        ref={stageRef}
        className={styles.stage}
        data-origin-face
        // Lets the canvas host stop clipping while open (InfiniteCanvasItem)
        data-expanded={inFocus ? '' : undefined}
      >
        {/* Faint ASCII glow rising behind the greeting; stays (feathered) when open */}
        <AsciiGlow className={styles.asciiGlow} />
        <div className={styles.block}>
          <p ref={greetingRef} className={styles.greeting}>
            Hi, I&apos;m{' '}
            {/* The name pill doubles as the way in to the full about text */}
            <button
              ref={moreRef}
              type="button"
              className={styles.nameButton}
              tabIndex={inFocus ? 0 : -1}
              aria-label="Mason — more about me"
              aria-haspopup="dialog"
              onClick={(event) => {
                // Keyboard path (pointer clicks are claimed in the effect above)
                if (!inFocus) return;
                event.stopPropagation();
                setAboutOpen(true);
              }}
            >
              <Pill leading={<AvatarPortal />} className={styles.namePill}>
                Mason
                <span aria-hidden className={styles.nameChevron}>
                  <svg viewBox="0 0 10 16" fill="none">
                    <path d="M2 2l6 6-6 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </Pill>
            </button>
          </p>
          <div ref={bodyRef} className={styles.body} aria-hidden={inFocus ? undefined : true}>
            {BODY_LINES.map((line, i) => (
              <p key={i} className={styles.line} style={{ '--i': i } as CSSProperties}>
                {line}
              </p>
            ))}
          </div>
        </div>
      </div>
      <OriginAboutPanel open={aboutOpen} onClose={closeAbout}>
        {getAboutParagraphs().map((paragraph) => (
          <p key={paragraph.slice(0, 24)}>{paragraph}</p>
        ))}
      </OriginAboutPanel>
    </CustomCard>
  );
};

/** Metadata for the origin card focus overlay (copy column is hidden for this card) */
export const ORIGIN_HERO_WORK: Work = {
  name: 'Hello',
  image: AVATAR_SRC,
  description: (
    <>
      {getAboutParagraphs().map((paragraph) => (
        <p key={paragraph.slice(0, 24)}>{paragraph}</p>
      ))}
    </>
  )
};
