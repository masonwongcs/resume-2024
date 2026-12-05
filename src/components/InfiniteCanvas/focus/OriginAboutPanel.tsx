'use client';

import styles from './OriginAboutPanel.module.scss';

import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

type OriginAboutPanelProps = {
  open: boolean;
  onClose: () => void;
  /** The full about-me copy */
  children: ReactNode;
};

const PANEL_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Long-form about text, opened by tapping the name pill on the Hello card.
 * No chrome: click anywhere outside the panel (or press Escape) to dismiss.
 * Portalled to <body> — inside the canvas shell (overflow hidden, transformed)
 * a fixed layer scrolls that shell sideways when it mounts.
 */
export const OriginAboutPanel = ({ open, onClose, children }: OriginAboutPanelProps) => {
  const reducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Close the panel only — keep the focus overlay's own Escape from firing
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="origin-about-backdrop"
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.35, ease: PANEL_EASE }}
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          onWheel={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onTouchEnd={(event) => event.stopPropagation()}
        >
          <motion.div
            role="dialog"
            aria-label="About Mason Wong"
            className={styles.panel}
            initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.99 }}
            transition={{ duration: reducedMotion ? 0 : 0.5, ease: PANEL_EASE }}
            onClick={(event) => event.stopPropagation()}
          >
            <p className={styles.eyebrow}>About me</p>
            <div className={styles.copy}>{children}</div>
          </motion.div>
          <p className={styles.hint}>Tap anywhere to close</p>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
};
