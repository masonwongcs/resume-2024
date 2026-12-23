import type { MetadataRoute } from 'next';

import { BASE_URL } from '@/lib/site';
import { ALL_WORK_SLUGS } from '@/lib/workSlug';

// No lastModified: stamping every URL with the build date on each deploy teaches
// Google to ignore it. Add real per-page dates here if they're ever tracked.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BASE_URL,
      changeFrequency: 'monthly',
      priority: 1
    },
    {
      url: `${BASE_URL}/about`,
      changeFrequency: 'monthly',
      priority: 0.9
    },
    ...ALL_WORK_SLUGS.map((slug) => ({
      url: `${BASE_URL}/work/${slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.6
    })),
    {
      url: `${BASE_URL}/application/menu-ball/support`,
      changeFrequency: 'yearly',
      priority: 0.4
    },
    {
      url: `${BASE_URL}/application/menu-ball/privacy-policy`,
      changeFrequency: 'yearly',
      priority: 0.2
    },
    {
      url: `${BASE_URL}/application/meowtop`,
      changeFrequency: 'monthly',
      priority: 0.6
    },
    {
      url: `${BASE_URL}/application/meowtop/support`,
      changeFrequency: 'yearly',
      priority: 0.4
    },
    {
      url: `${BASE_URL}/application/meowtop/privacy-policy`,
      changeFrequency: 'yearly',
      priority: 0.2
    },
    {
      url: `${BASE_URL}/application/daydoodle`,
      changeFrequency: 'monthly',
      priority: 0.6
    },
    {
      url: `${BASE_URL}/application/daydoodle/support`,
      changeFrequency: 'yearly',
      priority: 0.4
    },
    {
      url: `${BASE_URL}/application/daydoodle/privacy-policy`,
      changeFrequency: 'yearly',
      priority: 0.2
    }
  ];
}
