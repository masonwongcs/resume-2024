'use client';

import styles from './Header.module.scss';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import cx from 'classnames';
import Hamburger from 'hamburger-react';
import { useWebHaptics } from 'web-haptics/react';

import { INFO } from '@/components/Contact/Contact.fixture';
import { HeaderBar, LIQUID_GLASS_SYNC } from '@/components/Glisse';
import { BASE_URL } from '@/lib/site';
import { useHomeStore, usePortfolioViewStore, useSearchStore, useWorkStore } from '@/store';

const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
};

const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.75" />
    <path d="M16.2 16.2L20.5 20.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

const ClearIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const EMAIL = 'hello@masonwongcs.com';
const LINKS = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/masonwongcs/' },
  { label: 'GitHub', href: 'https://github.com/masonwongcs' },
  { label: 'Resume', href: `${BASE_URL}/resume.pdf` }
];
/** Corner radius of the bar while it's open as the menu. */
const MENU_RADIUS = 28;
/** Frost while open: the menu holds small text over busy cards. */
const MENU_BLUR = 16;
const COPIED_MS = 1600;
// Bar spring. Opening is underdamped (a liquid overshoot); closing is nearly
// critical so the pill doesn't dip below its own size.
const SPRING_STIFFNESS = 300;
const SPRING_OPEN_ZETA = 0.6;
const SPRING_CLOSE_ZETA = 0.86;
// Per-frame smoothing for the bar's frost and white layer (higher is snappier).
const SURFACE_EASE = 0.16;

const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const findBar = () => {
  const bar = document.querySelector('header [data-liquid-glass-surface]')?.parentElement;
  return bar instanceof HTMLElement ? bar : null;
};

const Header = () => {
  const { trigger } = useWebHaptics();
  const [isMobile, setIsMobile] = useState(false);
  const [isOpen, setOpen] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  // True from the moment the menu opens until the bar has shrunk back to a pill.
  const [menuShown, setMenuShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const barRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  /** The pill's height before it grew, so it can shrink back to exactly that. */
  const pillHeightRef = useRef(0);
  const setSelectedWork = useWorkStore((state) => state.setSelectedWork);
  const setStickerQueue = useWorkStore((state) => state.setStickerQueue);
  const viewMode = usePortfolioViewStore((state) => state.viewMode);
  const setViewMode = usePortfolioViewStore((state) => state.setViewMode);
  const canvasFocused = useHomeStore((state) => state.canvasFocused);
  const introComplete = useHomeStore((state) => state.introComplete);
  const searchOpen = useSearchStore((state) => state.isOpen);
  const searchQuery = useSearchStore((state) => state.query);
  const openSearch = useSearchStore((state) => state.open);
  const closeSearch = useSearchStore((state) => state.close);
  const setSearchQuery = useSearchStore((state) => state.setQuery);
  const clearSearch = useSearchStore((state) => state.clear);

  // Drag progress is kept in a ref (not state) so dragging the drawer doesn't
  // re-render Header / the glass bar on every frame.
  const percentageRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const pendingOpenAnimationRef = useRef(false);
  const isOpenRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropPlayedRef = useRef(false);
  const [dropping, setDropping] = useState(false);
  const concealPill = canvasFocused || !introComplete;

  // Open from the compact island before paint, so the full pill doesn't flash first.
  useLayoutEffect(() => {
    if (concealPill) {
      setDropping(false);
      return;
    }
    if (dropPlayedRef.current) return;
    dropPlayedRef.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bar = document.querySelector('header [data-liquid-glass-surface]')?.parentElement;
    if (bar instanceof HTMLElement) {
      const rect = bar.getBoundingClientRect();
      bar.style.setProperty('--island-w', `${rect.width}px`);
      bar.style.setProperty('--island-h', `${rect.height}px`);
    }
    setDropping(true);
  }, [concealPill]);

  // Compute + write the drawer CSS vars directly to the document, coalesced to
  // one write per animation frame. No React state on the drag hot path.
  const writeDrawerVars = useCallback(() => {
    rafRef.current = null;
    if (typeof window === 'undefined') return;

    const percentage = percentageRef.current;
    // The page no longer shrinks back behind the menu: scaling the whole card
    // grid is costly to composite (Safari especially), and it forced the glass to
    // re-capture every frame of the open animation. The scrim dims it instead.
    const inset = 0;
    const borderRadius = 0;
    const scaleX = (window.innerWidth - inset * 2) / window.innerWidth;
    const scaleY = (window.innerHeight - inset * 2) / window.innerHeight;

    const root = document.documentElement.style;
    root.setProperty('--drawer-scale-x', scaleX.toString());
    root.setProperty('--drawer-scale-y', scaleY.toString());
    root.setProperty('--drawer-percentage', percentage.toString());
    root.setProperty('--drawer-border-radius', `${borderRadius}px`);
  }, [isMobile, isOpen]);

  const scheduleDrawerVars = useCallback(() => {
    if (typeof window === 'undefined') {
      writeDrawerVars();
      return;
    }
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(writeDrawerVars);
  }, [writeDrawerVars]);

  const beginDrawerOpen = useCallback(() => {
    pendingOpenAnimationRef.current = true;
    percentageRef.current = 1;
    scheduleDrawerVars();
  }, [scheduleDrawerVars]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open === isOpenRef.current) return;

      if (open) {
        closeSearch();
        // Pin the pill's current height before the menu renders inside it, so
        // the bar grows from exactly here instead of jumping to its full size.
        const bar = findBar();
        if (bar) {
          barRef.current = bar;
          if (!bar.style.height) pillHeightRef.current = bar.offsetHeight;
          bar.style.height = `${bar.offsetHeight}px`;
        }
        setMenuShown(true);
        setIsAnimating(true);
        beginDrawerOpen();
      } else {
        // Keep canvas camera idle while .main scales back open (mobile + desktop)
        setIsAnimating(true);
      }

      isOpenRef.current = open;
      setOpen(open);
      trigger();
    },
    [beginDrawerOpen, closeSearch, trigger]
  );

  const focusSearchInput = useCallback(() => {
    const input = searchInputRef.current;
    if (!input) return;
    // Unlock before focus so the click/key gesture can start editing (esp. mobile Safari)
    input.readOnly = false;
    input.tabIndex = 0;
    input.focus({ preventScroll: true });
  }, []);

  const openSearchUi = useCallback(() => {
    if (isOpenRef.current) {
      handleOpenChange(false);
    }
    openSearch();
    // Focus in the same turn as the user gesture when possible
    focusSearchInput();
    requestAnimationFrame(() => focusSearchInput());
  }, [focusSearchInput, handleOpenChange, openSearch]);

  const handleSearchToggle = useCallback(() => {
    if (searchOpen) {
      clearSearch();
      return;
    }
    trigger('success');
    openSearchUi();
  }, [clearSearch, openSearchUi, searchOpen, trigger]);

  const handleSearchClear = useCallback(() => {
    setSearchQuery('');
    focusSearchInput();
  }, [focusSearchInput, setSearchQuery]);

  // Focus when opening; blur when closing so typing can't leak into a hidden field
  useEffect(() => {
    if (searchOpen) {
      const id = requestAnimationFrame(() => focusSearchInput());
      return () => cancelAnimationFrame(id);
    }
    searchInputRef.current?.blur();
  }, [focusSearchInput, searchOpen]);

  // Cmd/Ctrl+K opens search; Escape clears + closes when search is open
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isModK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (isModK) {
        if (isEditableTarget(event.target) && event.target !== searchInputRef.current) {
          return;
        }
        if (searchOpen) {
          event.preventDefault();
          focusSearchInput();
          return;
        }
        if (!introComplete || canvasFocused) return;
        event.preventDefault();
        openSearchUi();
        return;
      }

      if (event.key === 'Escape' && isOpenRef.current) {
        event.preventDefault();
        handleOpenChange(false);
        return;
      }

      if (event.key === 'Escape' && searchOpen) {
        event.preventDefault();
        clearSearch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canvasFocused, clearSearch, focusSearchInput, handleOpenChange, introComplete, openSearchUi, searchOpen]);

  // Check if device is mobile
  useEffect(() => {
    const checkMobile = () => {
      const isMobileDevice =
        window.matchMedia('(max-width: 768px)').matches ||
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      setIsMobile(isMobileDevice);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);

    return () => {
      window.removeEventListener('resize', checkMobile);
    };
  }, []);

  // Recompute drawer vars when open/mobile state changes, and on resize.
  useEffect(() => {
    scheduleDrawerVars();

    window.addEventListener('resize', scheduleDrawerVars);

    return () => {
      window.removeEventListener('resize', scheduleDrawerVars);
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const root = document.documentElement.style;
      root.removeProperty('--drawer-scale-x');
      root.removeProperty('--drawer-scale-y');
      root.removeProperty('--drawer-percentage');
      root.removeProperty('--drawer-border-radius');
    };
  }, [scheduleDrawerVars]);

  useEffect(() => {
    isOpenRef.current = isOpen;

    if (isOpen) {
      document.body.classList.add('is-drawer-open');
    } else {
      document.body.classList.remove('is-drawer-open');
      percentageRef.current = 0;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !pendingOpenAnimationRef.current) return;

    pendingOpenAnimationRef.current = false;
    percentageRef.current = 1;
    scheduleDrawerVars();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        percentageRef.current = 0;
        scheduleDrawerVars();
      });
    });
  }, [isOpen, scheduleDrawerVars]);

  // The bar is driven by a spring rather than a CSS transition, so it has real
  // velocity: it overshoots and settles like liquid, thins slightly while it
  // stretches fast (and bulges on the rebound), and the lens bends harder while
  // it moves. Corners follow the same spring.
  const springRef = useRef({ x: 0, v: 0, target: 0, zeta: SPRING_OPEN_ZETA, raf: 0, last: 0, frost: 0, milk: 0 });
  /** Last open height, so the corners know how far along the spring is. */
  const openHeightRef = useRef(0);

  const openHeight = useCallback(() => {
    const bar = barRef.current;
    const menu = menuRef.current;
    if (!bar || !menu) return pillHeightRef.current;
    // Open height = the pill (padding + top row) plus the menu below it, capped
    // to the viewport; past that the menu scrolls inside the bar.
    const room = window.innerHeight - bar.getBoundingClientRect().top - 20;
    menu.style.maxHeight = `${Math.max(0, room - pillHeightRef.current)}px`;
    return Math.min(room, pillHeightRef.current + menu.scrollHeight);
  }, []);

  const paintSpring = useCallback((bar: HTMLElement) => {
    const { x, v } = springRef.current;
    const pill = pillHeightRef.current;
    const open = Math.max(pill + 1, openHeightRef.current);
    const progress = Math.min(1, Math.max(0, (x - pill) / (open - pill)));
    bar.style.height = `${x}px`;
    bar.style.setProperty('--bar-radius', `${pill / 2 + (MENU_RADIUS - pill / 2) * progress}px`);
    // Frost and the white layer follow the shape rather than their own clocks:
    // the glass frosts over the first part of the growth, then fills in with
    // white. The spring covers most of its distance in a few frames, so each is
    // smoothed toward its target instead of jumping with it.
    const spring = springRef.current;
    spring.frost += (smoothstep(0, 0.6, progress) - spring.frost) * SURFACE_EASE;
    spring.milk += (smoothstep(0.25, 1, progress) - spring.milk) * SURFACE_EASE;
    bar.style.setProperty('--glass-frost', spring.frost.toFixed(3));
    bar.style.setProperty('--menu-milk', spring.milk.toFixed(3));
    // Thinner while stretching fast, a touch wider on the rebound.
    const squash = Math.min(0.035, Math.max(-0.025, v / 9000));
    bar.style.scale = `${1 - squash} 1`;
    bar.style.setProperty('--glass-wobble', Math.min(1, Math.abs(v) / 2400).toFixed(3));
    // Render the glass now, at this frame's size, rather than a frame late.
    bar.dispatchEvent(new Event(LIQUID_GLASS_SYNC));
  }, []);

  const settleSpring = useCallback((bar: HTMLElement) => {
    bar.style.scale = '';
    bar.style.removeProperty('--glass-wobble');
    setIsAnimating(false);
    if (isOpenRef.current) {
      // The smoothed frost and white may trail the spring; land them fully on.
      springRef.current.frost = 1;
      springRef.current.milk = 1;
      bar.style.setProperty('--glass-frost', '1');
      bar.style.setProperty('--menu-milk', '1');
      bar.dispatchEvent(new Event(LIQUID_GLASS_SYNC));
      return;
    }
    springRef.current.frost = 0;
    springRef.current.milk = 0;
    // Back to a pill. Unmount the menu first; the height stays pinned until the
    // layout effect below, or the bar's natural height (menu still inside) would
    // flash open for a frame before React removes it.
    setMenuShown(false);
  }, []);

  // Runs after React has removed the menu and before the browser paints.
  useLayoutEffect(() => {
    if (menuShown) return;
    const bar = barRef.current;
    if (!bar || !bar.style.height) return;
    bar.style.height = '';
    bar.style.removeProperty('--bar-radius');
    bar.style.removeProperty('--glass-frost');
    bar.style.removeProperty('--menu-milk');
    (bar.querySelector('.hamburger-react') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [menuShown]);

  const runSpring = useCallback(() => {
    const bar = barRef.current;
    if (!bar) return;
    const spring = springRef.current;
    const target = isOpenRef.current ? openHeight() : pillHeightRef.current;
    if (isOpenRef.current) openHeightRef.current = target;
    spring.target = target;
    spring.zeta = isOpenRef.current ? SPRING_OPEN_ZETA : SPRING_CLOSE_ZETA;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cancelAnimationFrame(spring.raf);
      spring.raf = 0;
      spring.x = target;
      spring.v = 0;
      paintSpring(bar);
      settleSpring(bar);
      return;
    }
    if (spring.raf) return; // already moving: it picks up the new target, keeping its velocity
    spring.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(1 / 30, (now - spring.last) / 1000);
      spring.last = now;
      const damping = 2 * spring.zeta * Math.sqrt(SPRING_STIFFNESS);
      // Two semi-implicit Euler substeps keep it stable on slow frames.
      for (let i = 0; i < 2; i++) {
        const h = dt / 2;
        spring.v += (SPRING_STIFFNESS * (spring.target - spring.x) - damping * spring.v) * h;
        spring.x += spring.v * h;
      }
      if (Math.abs(spring.v) < 6 && Math.abs(spring.target - spring.x) < 0.5) {
        spring.x = spring.target;
        spring.v = 0;
        spring.raf = 0;
        paintSpring(bar);
        settleSpring(bar);
        return;
      }
      paintSpring(bar);
      spring.raf = requestAnimationFrame(step);
    };
    spring.raf = requestAnimationFrame(step);
  }, [openHeight, paintSpring, settleSpring]);

  useLayoutEffect(() => {
    if (!menuShown) return;
    const bar = barRef.current;
    if (!bar) return;
    if (!springRef.current.raf) springRef.current.x = bar.offsetHeight;
    runSpring();
  }, [isOpen, menuShown, runSpring]);

  useEffect(() => {
    if (!menuShown) return;
    window.addEventListener('resize', runSpring);
    return () => window.removeEventListener('resize', runSpring);
  }, [menuShown, runSpring]);

  useEffect(() => {
    const spring = springRef.current;
    return () => cancelAnimationFrame(spring.raf);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copyEmail = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      trigger('success');
    } catch {
      window.location.href = `mailto:${EMAIL}`;
    }
  }, [trigger]);

  useEffect(() => {
    if (isAnimating) {
      document.body.classList.add('is-animating');
    } else {
      document.body.classList.remove('is-animating');
    }
  }, [isAnimating]);

  return (
    <header className={styles.header}>
      <div
        className={cx(styles.scrim, { [styles.scrimShown]: isOpen })}
        onClick={() => handleOpenChange(false)}
        aria-hidden
      />
      <HeaderBar
        className={cx(styles.headerWrapper, {
          [styles.hidden]: concealPill,
          [styles.liquidEnter]: dropping && !concealPill,
          [styles.searchExpanded]: searchOpen,
          [styles.menuActive]: menuShown,
          [styles.menuOpen]: isOpen
        })}
        style={menuShown ? { borderRadius: 'var(--bar-radius, 999px)' } : undefined}
        frosted={isOpen}
        blur={menuShown ? MENU_BLUR : undefined}
        onAnimationEnd={(event) => {
          if (event.target !== event.currentTarget) return;
          setDropping(false);
        }}
      >
        <div className={styles.barRow}>
          <div className={styles.lead}>
            <div className={cx(styles.name, { [styles.nameCollapsed]: searchOpen })} aria-hidden={searchOpen}>
              {/* "MW" while the Hello card is on screen (it already says the name);
                  "ason " and "ong" grow out between the initials once it's panned
                  away — see [data-hello-visible]. Text is always "Mason Wong". */}
              <span className="sr-only">Mason Wong</span>
              <span className={styles.nameVisual} aria-hidden>
                M
                <span className={cx(styles.nameGrow, styles.nameGrowFirst)}>
                  <span>ason</span>
                </span>
                W
                <span className={styles.nameGrow}>
                  <span>ong</span>
                </span>
              </span>
            </div>

            <div className={cx(styles.searchField, { [styles.searchFieldVisible]: searchOpen })}>
              <input
                ref={searchInputRef}
                className={styles.searchInput}
                type="search"
                value={searchQuery}
                onChange={(event) => {
                  if (!searchOpen) return;
                  setSearchQuery(event.target.value);
                }}
                placeholder="Search work…"
                aria-label="Search work"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                tabIndex={searchOpen ? 0 : -1}
                readOnly={!searchOpen}
                aria-hidden={!searchOpen}
              />
              <button
                type="button"
                className={cx(styles.searchClear, {
                  [styles.searchClearVisible]: searchOpen && Boolean(searchQuery)
                })}
                onClick={handleSearchClear}
                aria-label="Clear search"
                tabIndex={searchOpen && searchQuery ? 0 : -1}
              >
                <ClearIcon />
              </button>
            </div>
          </div>

          <div className={styles.controls}>
            <button
              type="button"
              className={cx(styles.searchToggle, { [styles.searchToggleActive]: searchOpen })}
              onClick={handleSearchToggle}
              aria-label={searchOpen ? 'Close search' : 'Open search'}
              aria-expanded={searchOpen}
            >
              <SearchIcon />
            </button>

            <div className={styles.hamburger}>
              <Hamburger
                toggled={isOpen}
                toggle={(openToggle) => {
                  trigger('success');
                  const nextOpen = typeof openToggle === 'function' ? openToggle(isOpenRef.current) : openToggle;
                  handleOpenChange(nextOpen);
                }}
                size={24}
                label={isOpen ? 'Close menu' : 'Open menu'}
              />
            </div>
          </div>
        </div>

        {menuShown ? (
          <div ref={menuRef} id="site-menu" className={styles.menu} data-open={isOpen || undefined} inert={!isOpen}>
            <p className={styles.menuLabel}>Skills</p>
            <ul className={styles.menuSkills}>
              {INFO.map(({ title, skills, stickers }, i) => (
                <li key={title} style={{ ['--i' as string]: i }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWork({ name: title, skills, stickers, type: 'info' });
                      setStickerQueue(stickers);
                      trigger('success');
                    }}
                  >
                    {title}
                  </button>
                </li>
              ))}
            </ul>

            <p className={styles.menuLabel} style={{ ['--i' as string]: INFO.length }}>
              Contact
            </p>
            <ul className={styles.menuLinks} style={{ ['--i' as string]: INFO.length + 1 }}>
              {LINKS.map(({ label, href }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noreferrer">
                    {label}
                    <span aria-hidden>↗</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className={styles.menuEmail} style={{ ['--i' as string]: INFO.length + 2 }}>
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
              <button type="button" onClick={copyEmail} aria-live="polite">
                {copied ? 'Copied' : 'Copy'}
              </button>
            </p>

            <div className={styles.menuMode} style={{ ['--i' as string]: INFO.length + 3 }}>
              <span>View</span>
              <div role="tablist" aria-label="Experience mode">
                {(['canvas', 'reading'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={viewMode === mode}
                    onClick={() => {
                      setViewMode(mode);
                      trigger('success');
                    }}
                  >
                    {mode === 'canvas' ? 'Canvas' : 'Reading'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </HeaderBar>
    </header>
  );
};

export { Header };
