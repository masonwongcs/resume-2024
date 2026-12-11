import type { Metadata } from 'next';

import styles from './page.module.scss';

import { StickerCarouselCSR } from '@/components/ClientDynamicComponent';
import { ALL_STICKERS } from '@/fixture/Stickers.fixture';

// Playground page: out of search
export const metadata: Metadata = {
  title: 'Stickers | Mason Wong',
  robots: { index: false, follow: true }
};

export default function StickersPage() {
  return (
    <main className={styles.main}>
      <StickerCarouselCSR stickers={ALL_STICKERS} />
    </main>
  );
}
