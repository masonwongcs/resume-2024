'use client';

import type { AnimationEvent, CSSProperties, ReactNode } from 'react';

import { LiquidGlass } from './LiquidGlass';

type HeaderBarProps = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onAnimationEnd?: (event: AnimationEvent<HTMLDivElement>) => void;
  /** Stop rendering the glass while something covers the bar. */
  paused?: boolean;
  /** Frost the glass (eases in), e.g. while the bar is open as the menu. */
  frosted?: boolean;
  /** Frosted blur radius in CSS px. */
  blur?: number;
};

/** Floating site bar. The lens is our own shader, not Glisse. */
const HeaderBar = ({ children, className, style, onAnimationEnd, paused, frosted, blur }: HeaderBarProps) => {
  return (
    <LiquidGlass
      className={className}
      style={style}
      onAnimationEnd={onAnimationEnd}
      paused={paused}
      frosted={frosted}
      blur={blur}
    >
      {children}
    </LiquidGlass>
  );
};

export { HeaderBar };
