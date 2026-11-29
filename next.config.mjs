import { SEO_LANDING_ROUTES } from './src/lib/brandSeoRegistry.js';
import { canonicalSeoSlug } from './src/lib/watchResearch/articles.js';

const legacyRoutes = {
  'authentication-process': '/authentication',
  'certified-pre-owned': '/shop?isCertifiedPreOwned=true',
  'condition-grading': '/guides/how-to-safely-buy-a-pre-owned-luxury-watch#condition-service',
  contact: '/customer-service',
  'mens-watches': '/shop?gender=Men',
  'returns-and-refunds': '/legal/returns-refund-policy',
  'shipping-policy': '/legal/shipping-policy',
  'vintage-watches': '/shop?isVintage=true',
  'womens-watches': '/shop?gender=Women',
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  serverExternalPackages: ['sharp'],
  // Resolve the language entry point before Clerk middleware runs. This keeps
  // a first visit to / from entering the auth handshake before its /de redirect.
  async redirects() {
    const wwwHost = [{ type: 'host', value: 'www\\.24kariv\\.com' }];
    const aliases = new Map(Object.entries(legacyRoutes));
    for (const route of SEO_LANDING_ROUTES) {
      const slug = canonicalSeoSlug(route, SEO_LANDING_ROUTES);
      if (slug !== route.slug) aliases.set(route.slug, '/' + slug);
    }
    return [
      { source: '/', has: wwwHost, destination: 'https://24kariv.com/de', permanent: true },
      { source: '/:path*', has: wwwHost, destination: 'https://24kariv.com/:path*', permanent: true },
      { source: '/', destination: '/de', permanent: true },
      ...Array.from(aliases, ([slug, destination]) => ({
        source: '/:locale(de|en|cs)/' + slug, destination: '/:locale' + destination, statusCode: 301,
      })),
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [320, 360, 390, 430, 640, 768, 1024, 1280, 1440, 1920],
    imageSizes: [48, 64, 96, 128, 160, 256, 320],
    qualities: [70, 76, 80, 82, 84, 88, 90, 92],
    minimumCacheTTL: 86400,
    dangerouslyAllowSVG: false,
    remotePatterns: [
      { protocol: 'https', hostname: 'media.base44.com', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: '**.supabase.co', pathname: '/storage/v1/object/public/**' },
    ],
  },
  async headers() {
    return [
      {
        source: '/fonts/poppins/:font.woff2',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/:folder(brand-assets|media|logos)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ];
  },
};

export default nextConfig;
