import { staticStorefrontAliases } from './src/lib/storefrontAliases.js';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  serverExternalPackages: ['sharp'],
  skipTrailingSlashRedirect: true,
  async rewrites() {
    const forRoute = value => [{ type: 'header', key: 'x-kariv-route', value }];
    return {
      beforeFiles: [
        { source: '/:path*', has: forRoute('legacy'), destination: '/migration-redirect' },
        { source: '/:path*', has: forRoute('render'), destination: '/de/:path*' },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return Array.from(staticStorefrontAliases()).flatMap(([slug, destination]) => [
      { source: '/' + slug, has: [{ type: 'host', value: '(?:www[.])?24kariv[.]com' }],
        destination: 'https://24kariv.com' + destination, permanent: true },
      { source: '/' + slug, destination, permanent: true },
    ]);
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
    const noindex = ['1', 'true'].includes(process.env.KARIV_NOINDEX?.toLowerCase()) || process.env.NODE_ENV === 'development' || ['preview', 'development'].includes(process.env.VERCEL_ENV);
    const noindexHeaders = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return [
      { source: '/:path*', headers: noindexHeaders, ...(noindex ? {} : {
        has: [{ type: 'host', value: '(?:localhost|127[.]0[.]0[.]1|\[::1\])' }],
      }) },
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
