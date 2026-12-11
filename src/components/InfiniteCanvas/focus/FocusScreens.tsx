'use client';

import styles from './FocusScreens.module.scss';

import React from 'react';

import type { WorkScreen } from '../types';

/**
 * Real product screens for the focused work. Every screen sits in the same flat
 * frame on the same quiet panel, so the work inside is the only thing that changes.
 */
export const FocusScreens: React.FC<{ screens?: WorkScreen[]; workName: string }> = ({
  screens,
  workName
}) => {
  if (!screens?.length) return null;

  return (
    <div className={styles.focusScreens}>
      {screens.map((screen) => (
        <figure
          key={screen.src}
          className={styles.focusScreensPanel}
          data-device={screen.device ?? 'desktop'}
        >
          <div className={styles.focusScreensFrame}>
            <img
              className={styles.focusScreensImage}
              src={screen.src}
              alt={screen.alt ?? `${workName} screen`}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          </div>
        </figure>
      ))}
    </div>
  );
};
