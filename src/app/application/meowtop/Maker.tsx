'use client';

import styles from './page.module.scss';

import { useState } from 'react';

import { useCat } from './cat';

const READY = [
  { name: 'market-tabby', label: 'Round tabby' },
  { name: 'ginger-curl', label: 'Ginger curl' },
  { name: 'cat-31', label: 'Black cat' },
  { name: 'cat-48', label: 'Calico' },
  { name: 'cat-12', label: 'Folded ears' }
];

export function Maker() {
  const { cat } = useCat();
  const [picked, setPicked] = useState<string | null>(READY[0].name);
  const pick = (name: string | null) => {
    setPicked(name);
    if (name) cat?.load(name);
    else cat?.random();
  };

  return (
    <>
      <div className={styles.ready}>
        {READY.map(({ name, label }) => (
          <button key={name} type="button" aria-pressed={name === picked} disabled={!cat} onClick={() => pick(name)}>
            <img src={`/images/application/meowtop/${name}.webp`} alt="" width={748} height={586} loading="lazy" />
            {label}
          </button>
        ))}
      </div>
      <button type="button" className={styles.button} disabled={!cat} onClick={() => pick(null)}>
        Surprise me
      </button>
    </>
  );
}
