import { SEO_LANDING_ROUTES } from './brandSeoRegistry.js';
import { canonicalSeoSlug } from './watchResearch/articles.js';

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

export const GUIDE_ALIASES = {
  'box-and-papers': 'what-box-and-papers-mean-for-luxury-watches',
  'buying-pre-owned-luxury-watch-safely': 'how-to-safely-buy-a-pre-owned-luxury-watch',
  'pre-owned-watches-investment': 'are-pre-owned-luxury-watches-a-good-investment',
  // Older brand pages linked to unpublished guide slugs. Send those readers
  // to the relevant section of the published buying guide, not a 404.
  'mechanical-vs-quartz-watches': 'how-to-safely-buy-a-pre-owned-luxury-watch#identify-watch',
  'watch-case-materials': 'how-to-safely-buy-a-pre-owned-luxury-watch#identify-watch',
  'watch-reference-number-guide': 'how-to-safely-buy-a-pre-owned-luxury-watch#identify-watch',
  'watch-bracelet-guide': 'how-to-safely-buy-a-pre-owned-luxury-watch#condition-service',
  'service-history': 'how-to-safely-buy-a-pre-owned-luxury-watch#condition-service',
  'watch-water-resistance': 'how-to-safely-buy-a-pre-owned-luxury-watch#condition-service',
  'dive-watch-care': 'how-to-safely-buy-a-pre-owned-luxury-watch#condition-service',
};

export function staticStorefrontAliases() {
  const aliases = new Map(Object.entries(legacyRoutes));
  for (const route of SEO_LANDING_ROUTES) {
    const slug = canonicalSeoSlug(route, SEO_LANDING_ROUTES);
    if (slug !== route.slug) aliases.set(route.slug, '/' + slug);
  }
  return aliases;
}
