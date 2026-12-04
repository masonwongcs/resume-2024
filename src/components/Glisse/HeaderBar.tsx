'use client';

import type { AnimationEvent, CSSProperties, ReactNode } from 'react';

import { LiquidGlass } from './LiquidGlass';

type HeaderBarProps = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onAnimationEnd?: (event: AnimationEvent<HTMLDivElement>) => void;
};

/** Floating site bar. The lens is our own shader, not Glisse. */
const HeaderBar = ({ children, className, style, onAnimationEnd }: HeaderBarProps) => {
  return (
    <LiquidGlass className={className} style={style} onAnimationEnd={onAnimationEnd}>
      {children}
    </LiquidGlass>
  );
};

export { HeaderBar };
