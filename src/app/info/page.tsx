import type { Metadata } from 'next';

import styles from '../page.module.scss';

import { Blob } from '@/components/Background';
import { FlyoutCSR } from '@/components/ClientDynamicComponent';
import { Contact } from '@/components/Contact';

// Older contact page: out of search so it doesn't compete with / and /about
export const metadata: Metadata = {
  title: 'Info | Mason Wong',
  robots: { index: false, follow: true }
};

export default function Home() {
  return (
    <main className={styles.main}>
      <Contact />
      <Blob />
      <FlyoutCSR />
    </main>
  );
}
