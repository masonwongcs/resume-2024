'use client';

import type { CSSProperties, ReactNode } from 'react';

import { LiquidGlass } from './LiquidGlass';

type HeaderBarProps = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

/** Floating site bar. The lens is our own shader, not Glisse. */
const HeaderBar = ({ children, className, style }: HeaderBarProps) => {
  return (
    <LiquidGlass className={className} style={style}>
      {children}
    </LiquidGlass>
  );
};

export { HeaderBar };
