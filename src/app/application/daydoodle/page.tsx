import styles from './landing.module.scss';

import cx from 'classnames';
import type { Metadata } from 'next';

import { BASE_URL, SITE_NAME } from '@/lib/site';

import { PenLineDrawing } from './PenLineDrawing';
import { WEEK, YEAR } from './doodles';

const title = 'Daydoodle: One Line Diary for iPhone';
const description =
  'A photo diary that turns your photos into doodles and keeps your days on one long pen line. Free on the App Store.';
const canonical = `${BASE_URL}/application/daydoodle`;
const appStore = 'https://apps.apple.com/app/daydoodle-one-line-diary/id6850737271';
const image = `${BASE_URL}/images/work/daydoodle.jpg`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical, siteName: SITE_NAME, images: image, type: 'website' },
  twitter: { card: 'summary_large_image', title, description, images: image }
};

const screens = [
  { n: 2, alt: 'Add a photo, get a doodle' },
  { n: 4, alt: 'Step back and see the month' },
  { n: 5, alt: 'Make calendars and wallpapers' },
  { n: 6, alt: 'Keep your line on your Home Screen' }
];

const weekLabel = 'Doodles standing on one pen line: a bicycle, noodles, a dog, cake and coffee, and a cat by a window';
const yearLabel =
  'A year of doodles on one winding pen line, from a snowman in January to a Christmas tree in December';

export default function Page() {
  return (
    <main className={styles.page}>
      <header className={cx(styles.wrap, styles.top)}>
        <img src="/images/application/daydoodle/logo.png" alt="Daydoodle" width={56} height={56} />
        <a className={styles.get} href={appStore}>
          Get it on the App Store
        </a>
      </header>

      <section className={styles.hero}>
        <div className={cx(styles.wrap, styles.intro)}>
          <h1>Your days, on one line</h1>
          <p>
            Add a photo and it becomes a small doodle, standing on the line on the day it happened. Come back tomorrow
            and the line carries on.
          </p>
        </div>
        <div className={styles.strip}>
          <PenLineDrawing className={styles.wide} doodles={WEEK} columns={5} draw="load" bleed label={weekLabel} />
          <PenLineDrawing
            className={styles.narrow}
            doodles={WEEK.slice(3)}
            columns={2}
            draw="load"
            bleed
            label="Doodles standing on one pen line: cake and coffee, and a cat by a window"
          />
        </div>
      </section>

      <section className={cx(styles.wrap, styles.section)}>
        <h2>Watch your year draw itself</h2>
        <p>Turn your year into a short film or a poster, with every doodle on a single line. Any time you like.</p>
        <div className={styles.year}>
          <PenLineDrawing className={styles.wide} doodles={YEAR} columns={4} draw="scroll" label={yearLabel} />
          <PenLineDrawing className={styles.narrow} doodles={YEAR} columns={2} draw="scroll" label={yearLabel} />
        </div>
      </section>

      <section className={cx(styles.wrap, styles.section)}>
        <h2>Then make something with it</h2>
        <p>Calendars, posters, lock screen wallpapers and widgets, all drawn from your own days.</p>
        <div className={styles.screens} tabIndex={0} role="region" aria-label="Daydoodle screenshots">
          {screens.map(({ n, alt }) => (
            <img
              key={n}
              src={`/images/application/daydoodle/screen-${n}.jpg`}
              alt={alt}
              width={460}
              height={1000}
              loading="lazy"
            />
          ))}
        </div>
      </section>

      <section className={cx(styles.wrap, styles.section, styles.notes)}>
        <div>
          <h3>Yours alone</h3>
          <p>No account, no ads and no tracking in the app. Your diary stays on your iPhone.</p>
        </div>
        <div>
          <h3>How the doodles are made</h3>
          <p>
            With Apple&apos;s Image Playground, on an iPhone that supports Apple Intelligence. Or in Daydoodle&apos;s
            own crayon style, which is drawn on your iPhone and works offline.
          </p>
        </div>
      </section>

      <footer className={cx(styles.wrap, styles.end)}>
        <a className={styles.get} href={appStore}>
          Get it on the App Store
        </a>
        <nav aria-label="Daydoodle">
          <a href="/application/daydoodle/support">Support</a>
          <a href="/application/daydoodle/privacy-policy">Privacy policy</a>
          <a href="/">Made by Mason Wong</a>
        </nav>
      </footer>
    </main>
  );
}
