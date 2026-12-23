import { Mail, Plain, plainMetadata } from '../Plain';

export const metadata = plainMetadata(
  'privacy-policy',
  'Meowtop privacy policy',
  'Meowtop, the lifelike cat for your Mac, does not collect, store or share any personal data.'
);

export default function Page() {
  return (
    <Plain title="Privacy policy">
      <p>The Meowtop app does not collect or share any personal data.</p>

      <h2>Nothing is sent to us</h2>
      <p>The app has no accounts, analytics, ads or trackers, and it sends nothing to us.</p>

      <h2>Your windows</h2>
      <p>
        To let the cat walk on your windows, the app reads their position and size. It does not read their titles or
        contents, and it saves nothing about them.
      </p>

      <h2>Your pointer</h2>
      <p>To let the cat follow and play with your pointer, the app reads where the pointer is. It does not save this.</p>

      <h2>Your cat</h2>
      <p>
        Your cat&apos;s name, look and settings are saved in a file on your Mac. We never see it. Deleting the app&apos;s data
        removes it.
      </p>

      <h2>Purchases</h2>
      <p>
        If you buy the cat maker, Apple handles the payment. The app only learns from Apple whether it was bought.
      </p>

      <h2>If you write to us</h2>
      <p>We use your email address and message only to answer you.</p>

      <h2>Changes and questions</h2>
      <p>
        If this policy changes, the new version will be on this page. Questions: <Mail />.
      </p>
      <p>Last updated: 23 December 2026</p>
    </Plain>
  );
}
