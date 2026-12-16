'use client';

import styles from './Emoji3D.module.scss';

import type { ReactNode } from 'react';

import cx from 'classnames';

/** Custom 3D icon renders in `public/images/emoji` */
export type EmojiName = 'singapore-flag' | 'serum-dropper' | 'aesop-bottle';

type Emoji3DProps = {
  name: EmojiName;
  /** Wave once on mount (hand only) — every other icon stays still */
  wave?: boolean;
  className?: string;
};

/** Inline 3D icon that sits on the text baseline like a word. */
export const Emoji3D = ({ name, wave = false, className }: Emoji3DProps) => (
  <span className={cx(styles.icon, wave && styles.wave, className)} data-icon={name} aria-hidden>
    <img src={`/images/emoji/${name}.webp`} alt="" draggable={false} decoding="async" />
  </span>
);

type PillProps = {
  icon?: EmojiName;
  /** Custom leading visual in place of an icon (e.g. the avatar portal) */
  leading?: ReactNode;
  wave?: boolean;
  className?: string;
  children: ReactNode;
};

/** Name chip — 3D icon + label that never wrap apart */
export const Pill = ({ icon, leading, wave, className, children }: PillProps) => (
  <span className={cx(styles.pill, className)} data-pill>
    {leading ?? (icon && <Emoji3D name={icon} wave={wave} />)}
    <span>{children}</span>
  </span>
);
