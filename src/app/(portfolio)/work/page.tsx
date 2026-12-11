import type { Metadata } from 'next';

import { PortfolioHubSeo } from '@/components/PortfolioSeo/PortfolioSeo';
import { homeMetadata } from '@/lib/site';

// Same shell as `/`, so it canonicalises to the homepage
export const metadata: Metadata = homeMetadata();

// Bare `/work` is the same home canvas shell as `/`, unfocused (R10) — the shell
// lives in the `(portfolio)` layout; this page adds the crawlable project index.
export default function WorkIndexPage() {
  return <PortfolioHubSeo />;
}
