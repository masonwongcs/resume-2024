import type { Metadata } from 'next';

import { PenLine } from '../PenLine';
import styles from '../page.module.scss';

import { BASE_URL, SITE_NAME } from '@/lib/site';

const title = 'Daydoodle: One Line Diary | Support';
const description =
  'Daydoodle is a photo diary for iPhone that turns your photos into doodles on one long pen line. Help and contact for Daydoodle.';
const canonical = `${BASE_URL}/application/daydoodle/support`;
const image = `${BASE_URL}/images/application/daydoodle/logo.png`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical, siteName: SITE_NAME, images: image, type: 'website' },
  twitter: { card: 'summary', title, description, images: image }
};

const screens = [
  'Your days, on one line',
  'Add a photo, get a doodle',
  'Watch your year draw itself',
  'Step back and see the month',
  'Make calendars and wallpapers',
  'Keep your line on your Home Screen'
];

export default function Page() {
  return (
    <main className={styles.main}>
      <div className={styles.wrapper}>
        <img className={styles.logo} src="/images/application/daydoodle/logo.png" alt="" />
        <h1>Daydoodle support</h1>
        <PenLine />
        <p>
          Daydoodle is a photo diary for iPhone. Each photo becomes a small doodle on one long pen line, and the line
          carries on day after day.
        </p>

        <div className={styles.screens} tabIndex={0} role="region" aria-label="Daydoodle screenshots">
          {screens.map((alt, i) => (
            <img key={alt} src={`/images/application/daydoodle/screen-${i + 1}.jpg`} alt={alt} width={460} height={1000} />
          ))}
        </div>

        <section>
          <h2>Contact</h2>
          <p>
            Need help, found a problem or have an idea? Write to{' '}
            <a href="mailto:masonwongcs@gmail.com">masonwongcs@gmail.com</a>.
          </p>
        </section>

        <section>
          <h2>Image Playground doesn&apos;t open</h2>
          <p>
            It needs an iPhone that supports Apple Intelligence, with Apple Intelligence turned on. On iOS 27 it also
            needs an internet connection, and Apple sets a daily limit. You can use the crayon style instead.
          </p>
        </section>

        <section>
          <h2>The film stopped</h2>
          <p>Keep Daydoodle open while a film is being made. Leaving the app stops it.</p>
        </section>

        <section>
          <h2>Saving to Photos doesn&apos;t work</h2>
          <p>In Settings, open Privacy &amp; Security, then Photos, and allow Daydoodle to add photos.</p>
        </section>

        <section>
          <h2>Moving to a new iPhone</h2>
          <p>
            Your diary is stored on your iPhone, so move it with Apple&apos;s iPhone transfer or a backup. Deleting the
            app deletes the diary.
          </p>
        </section>

        <p>
          <a href="/application/daydoodle/privacy-policy">Privacy policy</a>
        </p>
      </div>
    </main>
  );
}
