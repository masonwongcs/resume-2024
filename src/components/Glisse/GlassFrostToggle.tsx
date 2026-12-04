'use client';

import { type CSSProperties, useEffect, useState } from 'react';

import { isGlassFrosted, setGlassFrosted, subscribeGlassFrosted } from './LiquidGlass';

const wrapStyle: CSSProperties = {
  position: 'fixed',
  right: 16,
  bottom: 'max(16px, env(safe-area-inset-bottom, 0px) + 12px)',
  zIndex: 20,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 6px 6px 12px',
  borderRadius: 999,
  background: 'rgba(20, 20, 20, 0.78)',
  color: '#fff',
  font: '500 12px/1 system-ui, sans-serif',
  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.18)',
  cursor: 'pointer',
  border: 0,
  userSelect: 'none'
};

const trackStyle = (on: boolean): CSSProperties => ({
  position: 'relative',
  width: 30,
  height: 18,
  borderRadius: 999,
  background: on ? '#34c759' : 'rgba(255, 255, 255, 0.25)',
  transition: 'background 160ms ease'
});

const knobStyle = (on: boolean): CSSProperties => ({
  position: 'absolute',
  top: 2,
  left: on ? 14 : 2,
  width: 14,
  height: 14,
  borderRadius: '50%',
  background: '#fff',
  transition: 'left 160ms ease'
});

const toastStyle = (shown: boolean): CSSProperties => ({
  position: 'fixed',
  left: '50%',
  bottom: 'max(24px, env(safe-area-inset-bottom, 0px) + 18px)',
  zIndex: 20,
  padding: '8px 14px',
  borderRadius: 999,
  background: 'rgba(20, 20, 20, 0.78)',
  color: '#fff',
  font: '500 12px/1 system-ui, sans-serif',
  pointerEvents: 'none',
  opacity: shown ? 1 : 0,
  transform: `translate(-50%, ${shown ? 0 : 6}px)`,
  transition: 'opacity 180ms ease, transform 180ms ease'
});

const TOAST_MS = 1200;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT');

/**
 * Switches every liquid glass pill between clear and frosted. Hidden: press G
 * (outside a text field) to flip it, and a short toast says which look is on.
 * `?glass-toggle` in the URL also shows a visible switch.
 */
const GlassFrostToggle = () => {
  const [visible, setVisible] = useState(false);
  const [on, setOn] = useState(false);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    setVisible(new URLSearchParams(window.location.search).has('glass-toggle'));
    setOn(isGlassFrosted());
    return subscribeGlassFrosted(setOn);
  }, []);

  useEffect(() => {
    let timer = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'g' || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      setGlassFrosted(!isGlassFrosted());
      setToast(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setToast(false), TOAST_MS);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, []);

  // The label stays put while the toast fades, so it doesn't blank mid-fade.
  const toastNode = (
    <div role="status" aria-live="polite" aria-hidden={!toast} style={toastStyle(toast)}>
      {on ? 'Frosted glass' : 'Clear glass'}
    </div>
  );

  if (!visible) return toastNode;
  return (
    <>
      {toastNode}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Frosted glass"
        style={wrapStyle}
        onClick={() => setGlassFrosted(!on)}
      >
        Frosted
        <span aria-hidden style={trackStyle(on)}>
          <span style={knobStyle(on)} />
        </span>
      </button>
    </>
  );
};

export { GlassFrostToggle };
