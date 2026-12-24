/** @type {import('next').NextConfig} */
const nextConfig = {
  // Meowtop has its own site now. The app and the App Store link to the old support and privacy pages, so keep these.
  async redirects() {
    return [{ source: '/application/meowtop/:path*', destination: 'https://meowtop.app/:path*', permanent: true }];
  },
  // The snell-glass demo is a static Vite build in public/snell-glass (built with base /snell-glass/).
  async rewrites() {
    return [
      { source: '/snell-glass', destination: '/snell-glass/index.html' },
      { source: '/snell-glass/', destination: '/snell-glass/index.html' }
    ];
  },
  webpack(config) {
    // Grab the existing rule that handles SVG imports
    const fileLoaderRule = config.module.rules.find((rule) => rule.test?.test?.('.svg'));

    config.module.rules.push(
      // Reapply the existing rule, but only for svg imports ending in ?url
      {
        ...fileLoaderRule,
        test: /\.svg$/i,
        resourceQuery: /url/ // *.svg?url
      },
      // Convert all other *.svg imports to React components
      {
        test: /\.svg$/i,
        issuer: fileLoaderRule.issuer,
        resourceQuery: { not: [...fileLoaderRule.resourceQuery.not, /url/] }, // exclude if *.svg?url
        use: ['@svgr/webpack']
      }
    );

    // Modify the file loader rule to ignore *.svg, since we have it handled now.
    fileLoaderRule.exclude = /\.svg$/i;

    return config;
  }
};

export default nextConfig;
