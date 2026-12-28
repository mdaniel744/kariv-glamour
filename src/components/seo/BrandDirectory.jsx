import Link from 'next/link';
import { BRAND_COLLECTION_GROUPS, BRAND_DIRECTORY_LINKS } from '@/lib/brandCollectionRegistry';
import { SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import { canonicalSeoSlug, getResearchArticle } from '@/lib/watchResearch/articles';
import { localizedHref } from '@/lib/localizedHref';

const canonicalTopics = SEO_LANDING_ROUTES.filter(route =>
  canonicalSeoSlug(route, SEO_LANDING_ROUTES) === route.slug
);

export default function BrandDirectory({ slug, guideOnly = false }) {
  const brand = Object.values(BRAND_COLLECTION_GROUPS).find(group => group.brandSlug === slug);
  if (!brand) return null;

  const topics = canonicalTopics.filter(route => route.brandSlug === slug);
  const topicLinks = guide => topics.filter(route => Boolean(route.pageData.isGuide) === guide)
    .map(route => ({ href: '/' + route.slug, label: getResearchArticle(route, 'de').title }));
  const groups = [
    { heading: 'Modellreihen', links: brand.collections.map(collection => ({
      href: `/${brand.pathPrefix}/${collection.slug}`, label: collection.name,
    })) },
    ...(!guideOnly ? [{ heading: 'Kauf nach Modell und Ausstattung', links: topicLinks(false) }] : []),
    { heading: 'Ratgeber', links: topicLinks(true) },
  ];

  const curated = BRAND_DIRECTORY_LINKS[brand.pageKey];
  const savedLinks = Array.isArray(curated) ? curated.flatMap(group => group.links) : Object.values(curated).flat();
  const related = new Map();
  for (const link of savedLinks) {
    const href = localizedHref(link.to || link.link);
    if (href && /^\/(?:brands\/|guides(?:\/|$)|shop(?:\?|$))/.test(href)) {
      related.set(href, { href, label: link.label_de || link.text_de });
    }
  }
  if (!guideOnly) groups.push({ heading: 'Weitere Marken und Themen', links: [...related.values()] });

  const headingId = `verzeichnis-${slug}`;
  return <nav aria-labelledby={headingId} className="bg-secondary py-12 md:py-16">
    <div className="mx-auto max-w-7xl px-6">
      <h2 id={headingId} className="mb-7 font-display text-2xl font-semibold text-foreground sm:text-3xl">
        {brand.brandName} nach Modell und Thema entdecken
      </h2>
      <div className="grid items-start gap-x-8 gap-y-3 md:grid-cols-2">
        {groups.filter(group => group.links.length).map(({ heading, links }) => (
          <details key={heading} open={heading === 'Modellreihen'} className="border-b border-border pb-3">
            <summary className="cursor-pointer py-2 font-medium text-foreground focus-visible:outline-primary">{heading}</summary>
            <ul className="grid gap-x-5 gap-y-2 py-2 text-sm sm:grid-cols-2">
              {links.map(({ href, label }) => <li key={href}>
                <Link href={href} prefetch={false} className="text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-current">{label}</Link>
              </li>)}
            </ul>
          </details>
        ))}
      </div>
    </div>
  </nav>;
}
