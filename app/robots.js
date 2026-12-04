import { getSiteUrl, isSearchIndexingEnabled } from '@/lib/seo';

export default function robots() {
  const siteUrl = getSiteUrl();

  if (!isSearchIndexingEnabled()) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    // Crawlers need access to see the sign-in redirects and page-level noindex.
    // Account and admin access is enforced by Clerk, independently of this file.
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
