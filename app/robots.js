import { getSiteUrl } from '@/lib/seo';

export default function robots() {
  const siteUrl = getSiteUrl();

  return {
    // Crawlers need access to see the sign-in redirects and page-level noindex.
    // Account and admin access is enforced by Clerk, independently of this file.
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
