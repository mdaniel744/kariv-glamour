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
    const publicHost = { type: 'host', value: '(?:www[.])?24kariv[.]com' };
    // Config redirects run before middleware. Upgrade even marketing aliases and
    // static assets on the first response from the Hostinger reverse proxy.
    const upgrade = {
      source: '/:path*', destination: 'https://24kariv.com/:path*', statusCode: 301,
      has: [publicHost, { type: 'header', key: 'x-forwarded-proto', value: 'http' }],
    };
    return [upgrade, {
      source: '/:locale(de|en|cs|cz|fr|es)/guest-order/:path*', destination: '/guest-order/:path*', permanent: true,
    }, ...Array.from(staticStorefrontAliases(), ([slug, destination]) => ({
      source: '/:locale(en|cs|fr|es)/' + slug, destination: '/:locale' + destination, permanent: true,
    })), ...Array.from(staticStorefrontAliases()).flatMap(([slug, destination]) => [
      { source: '/' + slug, has: [publicHost],
        destination: 'https://24kariv.com' + destination, statusCode: 301 },
      { source: '/' + slug, destination, permanent: true },
    ])];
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
    // Our reverse proxy can use a loopback Host upstream. Don't ship the
    // localhost matcher to the public VPS, or a preview build to production.
    const deployingPublicSite = process.env.KARIV_PUBLIC_DEPLOYMENT === '1';
    if (deployingPublicSite && noindex) throw new Error('Refusing to deploy a noindex storefront');
    return [
      { source: '/guest-order/:path*', headers: [
        ...noindexHeaders,
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        ...(process.env.NODE_ENV === 'development' ? [] : [{
          key: 'Content-Security-Policy',
          value: "default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        }]),
      ] },
      ...(deployingPublicSite ? [] : [{ source: '/:path*', headers: noindexHeaders, ...(noindex ? {} : {
        has: [{ type: 'host', value: '(?:localhost|127[.]0[.]0[.]1|\[::1\])' }],
      }) }]),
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
