import Link from 'next/link';
import LocalizedWatchGrid from '@/components/next-pages/LocalizedWatchGrid';
import RelatedProductLinks from './RelatedProductLinks';
import { browseCopy, browseMetadata } from '@/lib/browseCopy';
import { languagePath } from '@/lib/locales';
import { brandHistory, researchEdition } from '@/lib/watchResearch/editions';
import { BRAND_COLLECTION_GROUPS } from '@/lib/brandCollectionRegistry';
import { SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import { canonicalSeoSlug } from '@/lib/watchResearch/articles';
import { safeJsonLd, getSiteUrl } from '@/lib/seo';
import { BRAND_RESEARCH } from '@/lib/watchResearch/brands';
import { CZECH_BRAND_PROFILES } from '@/lib/watchResearch/czech';

export default function LocalizedCatalog({ locale, name, slug, collection, products, links, description }) {
  const group = Object.values(BRAND_COLLECTION_GROUPS).find(item => item.brandSlug === slug);
  const brand = group?.brandName || name;
  const text = browseCopy[locale];
  const href = path => languagePath(path, locale);
  const to = path => getSiteUrl() + href(path);
  const path = collection ? '/' + group.pathPrefix + '/' + collection.slug : '/brands/' + slug;
  const url = to(path);
  const heading = text.watches.replace('%', name);
  const summary = browseMetadata(locale, name, !products?.length && !links?.length, description);
  const intro = locale === 'en' ? BRAND_RESEARCH[group?.pageKey]?.history.en :
    locale === 'cs' ? CZECH_BRAND_PROFILES[group?.pageKey]?.choose : brandHistory(group?.pageKey, locale);
  const guides = SEO_LANDING_ROUTES.filter(item => item.brandSlug === slug && item.pageData.isGuide &&
    canonicalSeoSlug(item, SEO_LANDING_ROUTES) === item.slug);
  const crumbs = [[text.home, '/'], [text.brands, '/brands'], [brand, '/brands/' + slug]];
  if (collection) crumbs.push([collection.name, path]);
  const schema = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: heading, description: summary.description, url,
      inLanguage: locale, about: { '@type': 'Brand', name: brand }, breadcrumb: { '@id': url + '#breadcrumb' } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', '@id': url + '#breadcrumb',
      itemListElement: crumbs.map(([label, link], index) => ({ '@type': 'ListItem', position: index + 1, name: label, item: to(link) })) },
  ];
  const linkStyle = 'text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-current';
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />
    <div className="mx-auto max-w-7xl px-5 py-10 md:px-8 md:py-16">
      <nav className="flex flex-wrap gap-3 text-sm text-muted-foreground">{crumbs.slice(0, -1).map(([label, link]) =>
        <Link key={link} className={linkStyle} href={href(link)}>{label}</Link>)}</nav>
      <h1 className="mt-6 font-display text-4xl font-semibold tracking-tight md:text-6xl">{heading}</h1>
      <p className="mt-5 max-w-3xl leading-relaxed">{summary.description}</p>
      {intro && <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">{intro}</p>}
      {group && <nav className="my-8 flex flex-wrap gap-x-5 gap-y-3 border-y py-5 text-sm" aria-label={text.models}>
        {group.collections.filter(item => item.slug !== collection?.slug).map(item =>
          <Link key={item.slug} prefetch={false} className={linkStyle} href={href(group.pathPrefix + '/' + item.slug)}>{item.name}</Link>)}
      </nav>}
      {!!products?.length && <section><h2 className="my-6 text-2xl font-semibold">{text.available}</h2>
        <LocalizedWatchGrid items={products} /></section>}
      <RelatedProductLinks locale={locale} products={links} />
      <Link className="mt-8 inline-block bg-primary px-6 py-3 text-primary-foreground" href={href('shop?brand=' + encodeURIComponent(brand))}>{text.shop}</Link>
      {!!guides.length && <nav className="mt-12 border-t pt-8"><h2 className="mb-5 text-2xl font-semibold">{text.guides}</h2>
        <ul className="grid gap-4 sm:grid-cols-2">{guides.map(item => <li key={item.slug}>
          <Link prefetch={false} href={href(item.slug)} className={linkStyle}>{researchEdition(item, locale).title}</Link>
        </li>)}</ul></nav>}
    </div>
  </>;
}
