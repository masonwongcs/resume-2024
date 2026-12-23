import type { ReactNode } from 'react';

import styles from './plain.module.scss';

import cx from 'classnames';
import type { Metadata } from 'next';
import { Gaegu } from 'next/font/google';

import { BASE_URL } from '@/lib/site';

const gaegu = Gaegu({ subsets: ['latin'], weight: ['700'] });

export const CONTACT = 'hello@masonwongcs.com';

export function plainMetadata(path: string, title: string, description: string): Metadata {
  const canonical = `${BASE_URL}/application/meowtop/${path}`;
  const image = `${BASE_URL}/images/application/meowtop/share.jpg`;
  return {
    title,
    description,
    authors: null,
    creator: null,
    keywords: null,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, siteName: 'Meowtop', images: image, type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images: image }
  };
}

/** The support and privacy pages: Meowtop's look, for reading. Use straight quotes: Gaegu draws curly ones far too wide. */
export function Plain({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={cx(gaegu.className, styles.page)}>
      <a href="/application/meowtop" className={styles.brand}>
        <img src="/images/application/meowtop/icon.webp" alt="" width={44} height={44} />
        Meowtop
      </a>
      <article className={styles.text}>
        <h1>{title}</h1>
        {children}
      </article>
    </main>
  );
}

export const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
