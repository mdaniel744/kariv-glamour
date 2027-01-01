import { languagePath } from '@/lib/locales';
import Link from 'next/link';
import { SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import { canonicalSeoSlug, getResearchArticle } from '@/lib/watchResearch/articles';
import { BRAND_RESEARCH } from '@/lib/watchResearch/brands';
import ResearchSources, { SourceLinks } from './ResearchSources';
import { COMPARISONS } from '@/lib/watchResearch/comparisons';
import { guideCollectionLinks, landingCollectionLink } from '@/lib/watchResearch/guideCollections';
import { getGuideMedia } from '@/lib/watchResearch/media';
import GuideFigure from './GuideFigure';
import { CZECH_BRAND_PROFILES } from '@/lib/watchResearch/czech';

const includedLabel = (value) => value === true ? 'Ja' : value === false ? 'Nein' : '';

function GermanOfferComparison({ products, route, brand }) {
  if (!products.length) return null;
  const rows = products.map(product => {
    const diameter = /^(\d{1,3}(?:[.,]\d{1,2})?)\s*mm$/i.exec(String(product.diameter || '').trim());
    return {
      ...product,
      reference: /^[\p{L}\d][\p{L}\d. _/-]{1,48}$/u.test(product.reference || '') && !/^(?:unknown|unbekannt|n\/a|none)$/i.test(product.reference)
        ? product.reference : '',
      diameter: diameter && Number(diameter[1].replace(',', '.')) > 0 ? diameter[1].replace('.', ',') + ' mm' : '',
      year: /^(?:1[5-9]|20)\d{2}$/.test(product.year || '') ? String(product.year) : '',
      box: includedLabel(product.box),
      papers: includedLabel(product.papers),
    };
  });
  const fields = [
    ['reference', 'Referenz'], ['year', 'Baujahr'], ['diameter', 'Durchmesser'], ['box', 'Box'], ['papers', 'Papiere'],
  ].filter(([key]) => rows.some(row => row[key]));
  const diameters = [...new Set(rows.map(row => row.diameter).filter(Boolean))];
  const references = rows.map(row => row.reference).filter(Boolean);
  const duplicate = references.find((value, index) => references.indexOf(value) !== index);
  const missing = fields.some(([key]) => rows.some(row => !row[key]));
  let note = '';
  if (route.pageData.preOwnedOnly) note = brand.inspect.de;
  else if (duplicate) note = 'Die Referenz ' + duplicate + ' ist mehrfach vertreten. Vergleichen Sie bei diesen Exemplaren die Belege zu Service und Teiletausch und fragen Sie, welche Zubehörteile jeweils mitgeliefert werden.';
  else if (diameters.length > 1) note = 'Die Gehäuse in dieser Auswahl messen ' + new Intl.ListFormat('de').format(diameters) + '. Messen Sie zum Vergleich Ihre eigene Uhr ohne Krone und fragen Sie auch nach dem Abstand zwischen den äußeren Enden der Bandanstöße.';
  else if (route.pageData.filter?.gender || route.pageData.collectionFilter?.gender) note = 'Für den Sitz der Uhr zählt neben der Gehäusegröße auch der geschlossene Innenumfang des Bands. Geben Sie Ihren Handgelenkumfang an und fragen Sie, wie weit sich die Schließe verstellen lässt.';
  else if (rows.some(row => row.papers === 'Ja')) note = 'Welche Papiere sind dabei? Lassen Sie sich vor dem Kauf bestätigen, ob Garantiekarte, ursprüngliche Rechnung oder Werkstattbelege zur angebotenen Referenz vorliegen.';

  return <section className="mt-5 space-y-4">
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="mb-2 text-left text-muted-foreground">Angaben der Anbieter zu den ausgewählten Uhren</caption>
        <thead><tr>
          <th scope="col" className="p-3">Angebot</th>
          {fields.map(([key, label]) => <th key={key} scope="col" className="p-3">{label}</th>)}
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.slug} className="border-t border-border">
          <th scope="row" className="p-3 font-medium">
            <Link href={'/product/' + row.slug} className="text-primary underline underline-offset-4">{row.title}</Link>
          </th>
          {fields.map(([key]) => <td key={key} className="whitespace-nowrap p-3">{row[key] || 'Keine Angabe'}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {missing && <p className="text-sm text-muted-foreground">Fehlende Angaben können Sie direkt beim Anbieter erfragen.</p>}
    {note && <p className="max-w-3xl leading-7">{note}</p>}
  </section>;
}

export default function BrandResearchArticle({ route, locale, compact = false, products = [] }) {
  const article = getResearchArticle(route, locale);
  if (!article) return null;
  const de = locale === 'de';
  const cs = locale === 'cs';
  const media = !compact && getGuideMedia(route, locale);
  const related = SEO_LANDING_ROUTES.filter((item) => item.pageKey === route.pageKey && item.pageData.isGuide && item.slug !== route.slug && canonicalSeoSlug(item, SEO_LANDING_ROUTES) === item.slug);
  const editorialLinks = [
    ['how-to-safely-buy-a-pre-owned-luxury-watch', cs ? 'Jak bezpečně koupit použité luxusní hodinky' : de ? 'Gebrauchte Luxusuhren sicher kaufen' : 'How to buy a pre-owned luxury watch safely'],
    ['what-box-and-papers-mean-for-luxury-watches', cs ? 'Význam krabičky a dokladů' : de ? 'Box und Papiere verstehen' : 'Understanding box and papers'],
    ['are-pre-owned-luxury-watches-a-good-investment', cs ? 'Hodnota a náklady vlastnictví' : de ? 'Werterhalt und Besitzkosten' : 'Value retention and ownership costs'],
  ];
  const brand = BRAND_RESEARCH[route.pageKey];
  const comparison = !compact && COMPARISONS[article.topic];
  const collectionLinks = compact ? [] : guideCollectionLinks(route, article.topic);
  const landingFamily = compact && landingCollectionLink(route);
  const browse = landingFamily || { path: `/brands/${route.brandSlug}`, label: route.brandName };
  const sections = compact && de ? [] : compact ? [
    { id: 'buying-context', title: cs ? 'Vyberte správnou referenci' : 'Find the right reference', paragraphs: [cs ? CZECH_BRAND_PROFILES[route.pageKey].choose : brand.choose[locale]], sources: [] },
    { id: 'buying-checks', title: cs ? 'Porovnejte stav a příslušenství' : 'Compare condition and what is included', paragraphs: [cs ? CZECH_BRAND_PROFILES[route.pageKey].inspect : brand.inspect[locale]], sources: [] },
  ] : article.sections;
  return <article className="bg-background font-body text-foreground">
    <div className="mx-auto max-w-6xl px-5 py-9 sm:px-7 md:py-12">
      {!compact && <header>
        <nav aria-label={cs ? 'Drobečková navigace' : de ? 'Brotkrumennavigation' : 'Breadcrumb'} className="mb-5 flex flex-wrap gap-2 text-sm text-muted-foreground">
          <Link href={languagePath('/', locale)}>{cs ? 'Úvod' : de ? 'Startseite' : 'Home'}</Link><span aria-hidden="true">/</span>
          <Link href={languagePath('/guides', locale)}>{cs ? 'Průvodce hodinkami' : de ? 'Uhren-Guides' : 'Watch guides'}</Link><span aria-hidden="true">/</span>
          <Link href={languagePath(`/brands/${route.brandSlug}`, locale)}>{route.brandName}</Link>
        </nav>
        <div className="grid items-center gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
          <div className="min-w-0">
            <p className="mb-4 text-sm font-medium tracking-wide text-primary">{route.brandName} / {cs ? 'Svět hodinek' : de ? 'Uhrenwissen' : 'Watch journal'}</p>
            <h1 className="break-words text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{article.title}</h1>
            <p className="mt-5 text-base leading-8 text-muted-foreground sm:text-lg">{article.excerpt}</p>
          </div>
          <GuideFigure media={media?.hero} locale={locale} priority />
        </div>
      </header>}
      {compact && <h2 className="text-2xl font-semibold">{cs ? 'Rady k nákupu:' : de ? '' : 'Buying notes:'} {article.title}</h2>}
      {compact && de && <GermanOfferComparison products={products} route={route} brand={brand} />}
      <div className={compact ? 'mt-6 max-w-3xl' : 'mt-10 grid items-start gap-8 border-t border-border pt-9 lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-14'}>
        <div className="min-w-0">
          {comparison && <section className="mb-8">
            <h2 className="text-xl font-semibold">{cs ? 'Hlavní rozdíly na první pohled' : de ? 'Die wichtigsten Unterschiede' : 'Key differences at a glance'}</h2>
            <div className="mt-4 overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[32rem] text-left text-sm leading-6">
                <caption className="sr-only">{comparison.left} / {comparison.right}</caption>
                <thead className="bg-secondary"><tr><th scope="col" className="p-3">{cs ? 'Vlastnost' : de ? 'Merkmal' : 'Consideration'}</th><th scope="col" className="p-3">{comparison.left}</th><th scope="col" className="p-3">{comparison.right}</th></tr></thead>
                <tbody>{comparison.rows.map((row) => <tr key={row.label.en} className="border-t border-border"><th scope="row" className="p-3 font-medium">{row.label[locale]}</th><td className="p-3">{row.left[locale]}</td><td className="p-3">{row.right[locale]}</td></tr>)}</tbody>
              </table>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{comparison.note[locale]}</p>
            <SourceLinks ids={comparison.sources} locale={locale} />
          </section>}
          <div className="space-y-8">
            {sections.map((section, index) => <section id={section.id} key={section.id} className="scroll-mt-36">
              <h2 className="text-xl font-semibold leading-snug sm:text-2xl">{section.title}</h2>
              <div className="mt-4 space-y-4 text-base leading-8 sm:text-lg">
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
              <SourceLinks ids={section.sources} locale={locale} />
              {index === 1 && media?.supporting && <GuideFigure media={media.supporting} locale={locale} className="mt-8" />}
            </section>)}
          </div>
          {collectionLinks.length > 0 && <nav aria-labelledby="guide-models-heading" className="mt-9 border-t border-border pt-6">
            <h2 id="guide-models-heading" className="text-xl font-semibold">{cs ? 'Prohlédnout modely z průvodce' : de ? 'Modelle aus dem Guide ansehen' : 'Browse the models in this guide'}</h2>
            <ul className="mt-3 flex flex-wrap gap-3">
              {collectionLinks.map(({ path, label }) => <li key={path}>
                <Link href={languagePath(path, locale)} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-medium text-primary hover:border-primary">{label}</Link>
              </li>)}
            </ul>
          </nav>}
          <nav aria-label={cs ? 'Další průvodce nákupem' : de ? 'Weiterführende Kaufleitfäden' : 'Further buying guides'} className="mt-9 border-t border-border pt-6">
            <h2 className="text-xl font-semibold">{cs ? 'Před dalším krokem' : de ? 'Für den nächsten Schritt' : 'For your next step'}</h2>
            <ul className="mt-4 space-y-3">{editorialLinks.map(([slug, title]) => <li key={slug}><Link className="text-primary underline underline-offset-4" href={languagePath(`/guides/${slug}`, locale)}>{title}</Link></li>)}</ul>
            <Link href={languagePath(browse.path, locale)} className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-3 font-medium text-primary-foreground">{cs ? `Prohlédnout hodinky ${browse.label}` : de ? `Uhren von ${browse.label} ansehen` : `Browse ${browse.label} watches`}</Link>
          </nav>
          {!compact && <ResearchSources ids={article.sources} locale={locale} />}
        </div>
        {!compact && <aside className="rounded-2xl border border-border p-5 lg:sticky lg:top-32">
          <h2 className="font-semibold">{cs ? 'Obsah průvodce' : de ? 'In diesem Guide' : 'In this guide'}</h2>
          <ul className="mt-4 space-y-3 text-sm leading-6">{sections.map((section) => <li key={section.id}><a href={`#${section.id}`} className="hover:text-primary underline-offset-4 hover:underline">{section.title}</a></li>)}</ul>
          <h2 className="mt-6 border-t border-border pt-5 font-semibold">{cs ? 'Více o značce' : de ? 'Mehr über' : 'More about'} {route.brandName}</h2>
          <ul className="mt-4 space-y-3 text-sm leading-6">{related.map((item) => <li key={item.slug}><Link href={languagePath(`/${item.slug}`, locale)} className="text-primary hover:underline">{getResearchArticle(item, locale).title}</Link></li>)}</ul>
        </aside>}
      </div>
    </div>
  </article>;
}
