import styles from './page.module.scss';

import cx from 'classnames';
import type { Metadata } from 'next';
import { Gaegu } from 'next/font/google';

import { BASE_URL } from '@/lib/site';

import { Demo } from './Demo';
import { Desk } from './Desk';
import { BedButton, CallButton, LiveCat, StillCat } from './LiveCat';
import { Maker } from './Maker';
import { Moves } from './Moves';
import { Reveal } from './Reveal';

const gaegu = Gaegu({ subsets: ['latin'], weight: ['700'] });

const title = 'Meowtop: a lifelike cat for your Mac';
const description =
  'A furry 3D cat that lives on your Mac. It walks along your windows, naps, scratches and comes over to be petted. Try it live on the page.';
const canonical = `${BASE_URL}/application/meowtop`;
const image = `${BASE_URL}/images/application/meowtop/share.jpg`;

export const metadata: Metadata = {
  title,
  description,
  // The page is about the app, not its maker: leave out what the rest of the site says here
  authors: null,
  creator: null,
  keywords: null,
  alternates: { canonical },
  openGraph: { title, description, url: canonical, siteName: 'Meowtop', images: image, type: 'website' },
  twitter: { card: 'summary_large_image', title, description, images: image }
};

const questions = [
  { q: 'Will it get in the way?', a: 'No. Clicks go past it to your apps, and you can hide it whenever you like.' },
  { q: 'Can it see my screen?', a: 'Only where your windows and pointer are. Never what is inside them.' },
  { q: 'Is it free?', a: 'Yes, with two cats and every trick. To design your own cat, you pay once to unlock it.' }
];

export default function Page() {
  return (
    <main className={cx(gaegu.className, styles.page)} id="top">
      <section className={cx(styles.field, styles.hero)}>
        <header className={styles.top}>
          <a href="#top" className={styles.brand}>
            <img src="/images/application/meowtop/icon.webp" alt="" width={44} height={44} />
            Meowtop
          </a>
          <BedButton />
        </header>
        <h1>
          <span>
            <span>A little cat</span>
          </span>{' '}
          <span>
            <span>for your Mac</span>
          </span>
        </h1>
        <p className={styles.pitch}>It naps, leaps and scratches. Go on, pet it.</p>
        <div className={styles.act}>
          <CallButton />
          <span>Free, coming soon</span>
        </div>
        <StillCat />
      </section>

      <section id="moves" data-ledge="wide" className={cx(styles.field, styles.moves)}>
        <h2 data-rise>It plays on your windows</h2>
        <Moves />
        <Desk />
      </section>

      <section id="demo" data-ledge="wide" className={styles.field}>
        <h2 data-rise>A day in 28 seconds</h2>
        <Demo />
      </section>

      <section id="yours" data-ledge="wide" className={styles.field}>
        <h2 data-rise>Pick your cat</h2>
        <Maker />
      </section>

      <section id="questions" data-ledge="wide" className={styles.field}>
        <h2 data-rise>It has good manners</h2>
        <div className={styles.answers}>
          {questions.map(({ q, a }) => (
            <div key={q} data-rise>
              <h3>{q}</h3>
              <p>{a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer data-ledge="wide" className={cx(styles.field, styles.end)}>
        <h2 data-rise>Meowtop</h2>
        <p data-rise>Meow + desktop, its favourite spot.</p>
        <p data-rise>Coming soon</p>
      </footer>

      <LiveCat />
      <Reveal />
    </main>
  );
}
