'use client';

import { useSyncExternalStore } from 'react';

/** The cat itself lives in public/meowtop (made by site/build.py in the desktop-cat project). */
export type Move = 'come' | 'jump' | 'scratch' | 'play' | 'beg' | 'nap' | 'lift';

export interface Look {
  dye: string;
  eye: string;
  chonk: number;
  legs: number;
  fur: number;
  ears: number;
  white: number;
}

export interface Cat {
  ask: (move: Move) => boolean;
  load: (name: string) => void;
  random: () => void;
  set: (look: Partial<Look>) => void;
  bed: (asleep: boolean) => void;
  stop: () => void;
}

interface CatState {
  status: 'loading' | 'ready' | 'failed';
  cat: Cat | null;
  look: Look | null;
  /** The look in words, such as "Chonky grey tabby cat, green eyes" */
  words: string;
  asleep: boolean;
}

const initial: CatState = { status: 'loading', cat: null, look: null, words: '', asleep: false };
let state = initial;
const listeners = new Set<() => void>();

export function setCat(change: Partial<CatState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

export function resetCat() {
  setCat(initial);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useCat = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => initial
  );
