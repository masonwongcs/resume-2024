import './globals.scss';
import '@/styles/neat-annotations.css';

import { GoogleAnalytics } from '@next/third-parties/google';
import cx from 'classnames';
import type { Metadata } from 'next';
import { Cormorant_Garamond, Crimson_Text, Poppins } from 'next/font/google';
import localFont from 'next/font/local';

import { Background, Blob } from '@/components/Background';
import { Header } from '@/components/Header';
import { Loader } from '@/components/Loader';
import { Navigation } from '@/components/Navigation';
import {
  BASE_URL,
  HOME_TITLE,
  PERSON_ID,
  PERSON_IMAGE,
  SITE_NAME,
  WEBSITE_ID,
  getHomeDescription
} from '@/lib/site';

//
// const futura = localFont({
//   src: [
//     {
//       path: 'fonts/Futura-Regular.woff',
//       weight: '400',
//       style: 'normal',
//     },
//     {
//       path: 'fonts/Futura-Bold.woff',
//       weight: '700',
//       style: 'normal'
//     }
//   ]
// });

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-cormorantGaramond'
});

const crimsonText = Crimson_Text({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-crimsonText'
});

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-poppins'
});

const title = HOME_TITLE;
const description = getHomeDescription();
export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title,
  description,
  manifest: '/site.webmanifest',
  authors: [{ name: 'Mason Wong', url: BASE_URL }],
  creator: 'Mason Wong',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1
    }
  },
  icons: {
    icon: [
      {
        url: '/favicon-32x32.png',
        type: 'image/png',
        sizes: '32x32'
      },
      {
        url: '/favicon-16x16.png',
        type: 'image/png',
        sizes: '16x16'
      }
    ],
    apple: {
      url: '/apple-touch-icon.png',
      sizes: '180x180'
    }
  },
  keywords: [
    'Mason Wong',
    'masonwongcs',
    'mason wong',
    'UI/UX',
    'frontend',
    'front-end',
    'front-end developer',
    'front-end engineer',
    'ui/ux engineer',
    'front-end engineer Singapore',
    'front-end developer Singapore',
    'ui/ux designer Singapore',
    'web developer Singapore'
  ],
  // No root canonical / og:url: children would inherit them and point at the homepage.
  // The home and /work pages set them (homeMetadata), every other page sets its own.
  openGraph: {
    title: title,
    description: description,
    siteName: SITE_NAME,
    images: `${BASE_URL}/banner-og.jpg`,
    locale: 'en_SG',
    type: 'website'
  },
  twitter: {
    card: 'summary_large_image',
    title: title,
    description: description,
    images: `${BASE_URL}/banner-twitter.jpg`
  }
};

const personJsonLd = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'Mason Wong',
  alternateName: 'masonwongcs',
  url: BASE_URL,
  image: PERSON_IMAGE,
  jobTitle: 'Front-End Engineer',
  worksFor: { '@type': 'Organization', name: "L'Oréal" },
  description,
  email: 'hello@masonwongcs.com',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Singapore',
    addressCountry: 'SG'
  },
  homeLocation: {
    '@type': 'Place',
    name: 'Singapore'
  },
  workLocation: {
    '@type': 'Place',
    name: 'Singapore'
  },
  knowsAbout: [
    'Front-End Development',
    'UI Design',
    'UX Design',
    'React',
    'Next.js',
    'TypeScript',
    'Web Development'
  ],
  sameAs: ['https://github.com/masonwongcs', 'https://www.linkedin.com/in/masonwongcs/']
};

/** WebSite entity: lets Google show "Mason Wong" as the site name in results */
const websiteJsonLd = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: SITE_NAME,
  alternateName: ['masonwongcs', 'Mason Wong Portfolio'],
  url: BASE_URL,
  inLanguage: 'en',
  publisher: { '@id': PERSON_ID }
};

const siteJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [websiteJsonLd, personJsonLd]
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Shantell+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
        {children}
        {/*<Navigation />*/}
      </body>
      <GoogleAnalytics gaId="G-M70FVE23DR" />
    </html>
  );
}
