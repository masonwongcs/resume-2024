import type { Metadata } from 'next';

import { PenLine } from '../PenLine';
import styles from '../page.module.scss';

import { BASE_URL, SITE_NAME } from '@/lib/site';

const title = 'Daydoodle Privacy Policy';
const description =
  'Privacy policy for Daydoodle, the one line photo diary for iPhone. No account, no ads, no analytics and no tracking in the app.';
const canonical = `${BASE_URL}/application/daydoodle/privacy-policy`;
const image = `${BASE_URL}/images/application/daydoodle/logo.png`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical, siteName: SITE_NAME, images: image, type: 'website' },
  twitter: { card: 'summary', title, description, images: image }
};

export default function Page() {
  return (
    <main className={styles.main}>
      <div className={styles.wrapper}>
        <img className={styles.logo} src="/images/application/daydoodle/logo.png" alt="" />
        <h1>Daydoodle privacy policy</h1>
        <PenLine />
        <p className={styles.lastUpdated}>Last updated: 22 December 2026</p>
        <p>
          Daydoodle is made by Ching Seong Wong. We do not collect any data from the app. It has no account, no ads, no
          analytics and no tracking.
        </p>

        <section>
          <h2>Your diary</h2>
          <p>
            Your photos, doodles and words are stored on your iPhone. We never receive them. If you back up your iPhone,
            for example with iCloud, your diary may be part of that backup, which Apple handles.
          </p>
        </section>

        <section>
          <h2>Photos</h2>
          <p>
            Daydoodle only sees the photos you choose. It asks to add to your photo library only when you save something
            you made, and it cannot read the rest of your library.
          </p>
        </section>

        <section>
          <h2>How doodles are made</h2>
          <p>
            If you use Image Playground, your photo is given to Apple&apos;s Image Playground screen. On iOS 27 this
            needs an internet connection, and Apple creates the picture on its servers using Private Cloud Compute.{' '}
            <a href="https://www.apple.com/legal/privacy/">Apple&apos;s privacy policy</a> applies. The crayon style is
            drawn on your iPhone.
          </p>
        </section>

        <section>
          <h2>Suggested words</h2>
          <p>
            On iPhones that support it, Daydoodle can suggest a line for your doodle. This uses Apple&apos;s model on
            your iPhone.
          </p>
        </section>

        <section>
          <h2>Sharing</h2>
          <p>Pictures and films leave the app only when you save or share them.</p>
        </section>

        <section>
          <h2>Deleting your data</h2>
          <p>You can delete any day in the app. Deleting the app deletes the diary stored on your iPhone.</p>
        </section>

        <section>
          <h2>This website</h2>
          <p>This web page uses Google Analytics to count visits. The app does not.</p>
        </section>

        <section>
          <h2>Changes and contact</h2>
          <p>
            If this policy changes, the new version will be on this page. Questions:{' '}
            <a href="mailto:masonwongcs@gmail.com">masonwongcs@gmail.com</a>.
          </p>
        </section>

        <p>
          <a href="/application/daydoodle/support">Daydoodle support</a>
        </p>
      </div>
    </main>
  );
}
