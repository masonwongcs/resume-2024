'use client';

import styles from './page.module.scss';

import { useState } from 'react';

import { type Move, useCat } from './cat';

const MOVES: { move: Move; name: string }[] = [
  { move: 'jump', name: 'Leap' },
  { move: 'scratch', name: 'Scratch' },
  { move: 'play', name: 'Stalk' },
  { move: 'beg', name: 'Ask for pets' },
  { move: 'nap', name: 'Nap' },
  { move: 'lift', name: 'Dangle' }
];

/** Pressing a move has the live cat do it, right below. */
export function Moves() {
  const [shown, setShown] = useState<number | null>(null);
  const { cat, status } = useCat();

  /** Brings the line the cat walks on into view first, if it is still below the screen */
  const perform = (button: HTMLElement, move: Move) => {
    const section = button.closest('section');
    if (!section || section.getBoundingClientRect().bottom < window.innerHeight - 20) {
      cat?.ask(move);
      return;
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ block: 'end', behavior: calm ? 'auto' : 'smooth' });
    window.setTimeout(() => cat?.ask(move), calm ? 50 : 600);
  };

  return (
    <ul className={styles.pills}>
      {MOVES.map(({ move, name }, i) => (
        <li key={move} data-rise>
          <button
            type="button"
            aria-pressed={i === shown}
            disabled={status === 'loading'}
            onClick={(event) => {
              setShown(i);
              perform(event.currentTarget, move);
            }}
          >
            {name}
          </button>
        </li>
      ))}
    </ul>
  );
}
