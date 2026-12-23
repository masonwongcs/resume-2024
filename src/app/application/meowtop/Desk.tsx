'use client';

import styles from './page.module.scss';

import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from 'react';

import cx from 'classnames';

let top = 3;

function DeskWindow({ title, className, children }: { title: string; className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const [z, setZ] = useState(1);
  const drag = useRef<{ x: number; y: number; from: { x: number; y: number } } | null>(null);

  /** Keeps the window inside the desk */
  const move = (x: number, y: number) => {
    const el = box.current;
    const desk = el?.parentElement;
    if (!el || !desk) return;
    const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), Math.max(low, high));
    setAt({
      x: clamp(x, -el.offsetLeft, desk.clientWidth - el.offsetLeft - el.offsetWidth),
      y: clamp(y, -el.offsetTop, desk.clientHeight - el.offsetTop - el.offsetHeight)
    });
  };
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, from: at };
    setZ(++top);
  };
  const pull = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d) move(d.from.x + event.clientX - d.x, d.from.y + event.clientY - d.y);
  };
  const drop = () => {
    drag.current = null;
  };
  const key = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key];
    if (!step) return;
    event.preventDefault();
    move(at.x + step[0], at.y + step[1]);
  };

  return (
    <div
      ref={box}
      data-ui
      data-ledge="window"
      className={cx(styles.window, className)}
      style={{ transform: `translate(${at.x}px, ${at.y}px)`, zIndex: z }}
    >
      <button
        type="button"
        className={styles.bar}
        aria-label={`Move the ${title} window with the arrow keys`}
        onPointerDown={down}
        onPointerMove={pull}
        onPointerUp={drop}
        onPointerCancel={drop}
        onKeyDown={key}
      >
        <i aria-hidden="true" />
        {title}
      </button>
      {children}
    </div>
  );
}

export function Desk() {
  return (
    <div className={styles.desk}>
      <DeskWindow title="To do" className={styles.todo}>
        <ul>
          <li data-done>Nap</li>
          <li data-done>Snack</li>
          <li>Nap again</li>
        </ul>
      </DeskWindow>
      <DeskWindow title="Note" className={styles.note}>
        <p>Buy more fish.</p>
      </DeskWindow>
    </div>
  );
}
