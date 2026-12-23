import { Mail, Plain, plainMetadata } from '../Plain';

export const metadata = plainMetadata(
  'support',
  'Meowtop support',
  'Help with Meowtop, the lifelike cat for your Mac: finding the menu, hiding the cat, sounds and purchases.'
);

export default function Page() {
  return (
    <Plain title="Meowtop support">
      <p>
        Stuck, or found something odd? Write to <Mail />.
      </p>

      <h2>Where is the menu?</h2>
      <p>Right-click the cat, or click the Meowtop icon in the menu bar. There is no icon in the Dock.</p>

      <h2>How do I hide the cat or quit?</h2>
      <p>
        Both are at the bottom of the menu. Control + Option + Command + C also hides the cat and brings it back.
      </p>

      <h2>The cat is in my way</h2>
      <p>
        Turn on &quot;Let clicks pass through the cat&quot; in the menu. To keep it off your windows, turn off &quot;Climb and scratch
        my windows&quot;.
      </p>

      <h2>The cat is stuck or missing</h2>
      <p>Choose &quot;Restart the cat&quot; in the menu. Your saved cat stays as it is.</p>

      <h2>How do I turn off the sounds?</h2>
      <p>Untick &quot;Sounds&quot; in the menu.</p>

      <h2>I paid for the cat maker, but it is locked</h2>
      <p>
        Choose &quot;Make your own cat…&quot; in the menu, then &quot;Restore purchase&quot;. Use the same Apple Account you bought it with.
      </p>

      <h2>Can I get a refund?</h2>
      <p>
        Apple handles payments and refunds. Ask at{' '}
        <a href="https://reportaproblem.apple.com">reportaproblem.apple.com</a>.
      </p>

      <h2>Which Macs does it run on?</h2>
      <p>Macs with Apple silicon and macOS 14 or later.</p>

      <p>
        <a href="/application/meowtop/privacy-policy">Privacy policy</a>
      </p>
    </Plain>
  );
}
