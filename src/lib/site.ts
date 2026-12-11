import type { Metadata } from 'next';

import { calculateYearDifference } from '@/utils/calculateYearDifference';

export const BASE_URL = 'https://www.masonwongcs.com';

/** Short brand name — og:site_name and the WebSite schema name Google shows in results */
export const SITE_NAME = 'Mason Wong';

export const HOME_TITLE = 'Mason Wong | Front-End Engineer in Singapore';

export const getHomeDescription = () =>
  `Front-end engineer based in Singapore with over ${calculateYearDifference('2017-01-01')} years of experience, specializing in UI and UX design for web and mobile applications, drawing on my background as a self-taught graphic and UI designer.`;

/** Headshot used for the Person schema (Google pairs it with the name) */
export const PERSON_IMAGE = `${BASE_URL}/images/work/me.webp`;

/** Stable ids so every page's JSON-LD points at the same Person / WebSite entities */
export const PERSON_ID = `${BASE_URL}/#person`;
export const WEBSITE_ID = `${BASE_URL}/#website`;

/**
 * Home-page canonical + og:url. Set per page, not in the root layout: a root
 * canonical is inherited by every page without its own, telling Google they're
 * all copies of the homepage.
 */
export const homeMetadata = (): Metadata => {
  const description = getHomeDescription();
  return {
    alternates: { canonical: BASE_URL },
    openGraph: {
      title: HOME_TITLE,
      description,
      url: BASE_URL,
      siteName: SITE_NAME,
      images: `${BASE_URL}/banner-og.jpg`,
      locale: 'en_SG',
      type: 'website'
    }
  };
};
