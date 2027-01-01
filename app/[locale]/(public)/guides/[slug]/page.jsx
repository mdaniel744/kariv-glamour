import { languagePath } from '@/lib/locales';
import { browseCopy } from '@/lib/browseCopy';
import { notFound, permanentRedirect } from 'next/navigation';
import GuideArticle from '@/components/guides/GuideArticle';
import PublishedGuideArticle from '@/components/guides/PublishedGuideArticle';
import { getPublishedGuide } from '@/lib/publishedGuides';
import { germanEditorialField } from '@/lib/contentIndexing';
import { indexableGuideLocales } from '@/lib/guideIndexing';
import { EDITORIAL_GUIDES, getEditorialGuide, localizeEditorialGuide } from '@/lib/editorialGuides';
import {
  getSiteUrl,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export function generateStaticParams() {
  return EDITORIAL_GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const guide = getEditorialGuide(slug);

  if (!guide && SUPPORTED_LOCALES.includes(locale)) {
    const published = await getPublishedGuide(slug);
    if (indexableGuideLocales(published).includes(locale)) {
      return localizedMetadata({
        locale, path: `guides/${published.slug || published.id}`,
        availableLocales: indexableGuideLocales(published),
        title: published['title_' + locale] || germanEditorialField(published, 'title'),
        description: published['excerpt_' + locale] || (locale === 'de' ? germanEditorialField(published, 'excerpt') : published['title_' + locale]), type: 'article',
      });
    }
  }

  if (!SUPPORTED_LOCALES.includes(locale) || !guide) {
    return localizedMetadata({
      locale,
      path: `guides/${slug}`,
      title: 'Guide nicht gefunden',
      description: '',
      index: false,
    });
  }

  const article = localizeEditorialGuide(guide, locale);
  return localizedMetadata({
    locale,
    path: `guides/${slug}`,
    title: article.title,
    description: article.excerpt,
    image: guide.image,
    type: 'article',
  });
}

export default async function EditorialGuidePage({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();

  const guide = getEditorialGuide(slug);
  if (!guide) {
    const published = await getPublishedGuide(slug);
    if (!indexableGuideLocales(published).includes(locale)) notFound();
    if (published.slug && published.slug !== slug) permanentRedirect(languagePath('guides/' + encodeURIComponent(published.slug), locale));
    return <PublishedGuideArticle guide={published} locale={locale} />;
  }

  const article = localizeEditorialGuide(guide, locale);
  const siteUrl = getSiteUrl() + (locale === 'de' ? '' : '/' + locale);
  const url = `${siteUrl}/guides/${guide.slug}`;
  const image = guide.image.startsWith('http') ? guide.image : `${getSiteUrl()}${guide.image}`;
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.title,
      description: article.excerpt,
      image,
      datePublished: guide.datePublished,
      dateModified: guide.dateModified,
      inLanguage: locale,
      mainEntityOfPage: url,
      author: { '@type': 'Organization', name: 'Kariv Glamour' },
      publisher: { '@type': 'Organization', name: 'Kariv Glamour', url: siteUrl },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: browseCopy[locale].home, item: getSiteUrl() + languagePath('/', locale) },
        { '@type': 'ListItem', position: 2, name: browseCopy[locale].guides, item: `${siteUrl}/guides` },
        { '@type': 'ListItem', position: 3, name: article.title, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: article.faq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <GuideArticle guide={guide} locale={locale} />
    </>
  );
}
