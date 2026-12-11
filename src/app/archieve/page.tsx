import type { Metadata } from 'next';

import styles from '../page.module.scss';

import { DisplacementOrb } from '@/components/DisplacementOrb';
import { Hero } from '@/components/Hero';

// Old homepage kept for reference: out of search so it doesn't compete with /
export const metadata: Metadata = {
  title: 'Archive | Mason Wong',
  robots: { index: false, follow: true }
};

export default function Home() {
  return (
    <DisplacementOrb>
      <main className={styles.main}>
        <Hero />
      </main>
    </DisplacementOrb>
  );
}
