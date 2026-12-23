'use client';

import styles from './page.module.scss';

import { useEffect, useRef } from 'react';

import { type Cat, type Look, resetCat, setCat, useCat } from './cat';

const BASE = '/meowtop/';

/** Pixels per centimetre of cat. The strips left free for it in page.module.scss use the same sum (--cm). */
const scale = () => Math.min(8, Math.max(3.4, window.innerWidth * 0.0052));

interface CatModule {
  startCat: (options: {
    root: HTMLElement;
    canvas: HTMLCanvasElement;
    hit: HTMLElement;
    stage: HTMLElement;
    base: string;
    scale: () => number;
    onLook: (look: Look, words: string) => void;
  }) => Promise<Cat>;
}

/** The cat that walks along the edges of the page. Everything it can stand on has data-ledge. */
export function LiveCat() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { status } = useCat();

  useEffect(() => {
    const root = canvas.current?.closest('main');
    if (!root || !canvas.current || !hit.current || !stage.current) return;
    // A fresh canvas each time: a stopped cat has closed the old one's WebGL context
    const own = canvas.current.cloneNode() as HTMLCanvasElement;
    canvas.current.after(own);
    const parts = { root, canvas: own, hit: hit.current, stage: stage.current, base: BASE, scale };
    let cat: Cat | null = null;
    let left = false;

    const start = async () => {
      try {
        const url = `${BASE}cat.js`;
        const { startCat } = (await import(/* webpackIgnore: true */ url)) as CatModule;
        cat = await startCat({ ...parts, onLook: (look, words) => setCat({ look, words }) });
        if (left) cat.stop();
        else setCat({ cat, status: 'ready' });
      } catch (error) {
        console.error(error);
        if (!left) setCat({ status: 'failed' });
      }
    };
    // The words and pictures first, then the cat
    const wait = window.setTimeout(start, 200);

    return () => {
      left = true;
      window.clearTimeout(wait);
      cat?.stop();
      own.remove();
      resetCat();
    };
  }, []);

  return (
    <div className={styles.live} data-status={status} aria-hidden="true">
      <div ref={stage} />
      <canvas ref={canvas} />
      <div ref={hit} className={styles.hit} />
    </div>
  );
}

export function StillCat() {
  const { status } = useCat();
  if (status === 'ready') return null;
  return (
    <img
      className={styles.still}
      src="/images/application/meowtop/market-tabby.webp"
      alt="A round tabby cat, sitting"
      width={748}
      height={586}
    />
  );
}

export function CallButton() {
  const { cat, status } = useCat();
  if (status === 'failed') return null;
  return (
    <button type="button" className={styles.button} disabled={!cat} onClick={() => cat?.ask('come')}>
      {cat ? 'Call the cat' : 'The cat is on its way'}
    </button>
  );
}

export function BedButton() {
  const { cat, asleep } = useCat();
  return (
    <button
      type="button"
      className={styles.bed}
      disabled={!cat}
      onClick={() => {
        cat?.bed(!asleep);
        setCat({ asleep: !asleep });
      }}
    >
      {asleep ? 'Wake the cat' : 'Let the cat sleep'}
    </button>
  );
}
