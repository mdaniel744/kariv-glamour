import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { SUPPORTED_LOCALES } from '../src/lib/locales.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import * as indexing from '../src/lib/contentIndexing.js';
import * as policies from '../src/lib/legalPageFallbacks.js';

const { getLegalPageFallback, getAllLegalPageFallbacks } = policies;

function legalRoute() {
  const source = readFileSync('app/[locale]/legal/[slug]/page.jsx', 'utf8');
  const modules = {
    'react/jsx-runtime': { jsx: (component, props) => props },
    'next/navigation': {
      notFound: () => { throw new Error('404'); },
      permanentRedirect: path => { throw new Error('308 ' + path); },
    },
    '@/lib/localizedHref': { localizedHref },
    '@/lib/seo': { SUPPORTED_LOCALES, localizedMetadata: fields => fields },
    '@/lib/contentIndexing': indexing,
    '@/lib/legalPageFallbacks': policies,
    '@/lib/base44Server': { getLegalPageBySlug: getLegalPageFallback },
    '@/components/next-pages/LegalPageClient': {},
  };
  const { outputText } = ts.transpileModule(source, {
    fileName: 'page.jsx',
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const route = {};
  compileFunction(outputText, ['require', 'exports'])(key => modules[key], route);
  return route;
}

test('legal routes publish localized metadata and send only the requested policy to the browser', async () => {
  const route = legalRoute();
  const pages = getAllLegalPageFallbacks();
  assert.equal(pages.length, 9);
  for (const policy of pages) {
    const { slug } = policy;
    assert.equal(new Set(SUPPORTED_LOCALES.map(lang => policy['content_' + lang])).size, 5);
    for (const locale of SUPPORTED_LOCALES) {
      const params = Promise.resolve({ locale, slug });
      const metadata = await route.generateMetadata({ params });
      assert.deepEqual(metadata.availableLocales, SUPPORTED_LOCALES);
      assert.equal(metadata.title, policy['seoTitle_' + locale]);
      assert.equal(metadata.description, policy['seoDescription_' + locale]);
      assert.ok(metadata.description?.length > 30);
      const { page } = await route.default({ params });
      assert.deepEqual(page, { locale, title: policy['title_' + locale], content: policy['content_' + locale] });
      assert.match(page.content, /mailto:info@24kariv\.com/);
      for (const [,dest] of page.content.matchAll(/\]\(\/legal\/([a-z-]+)\)/g)) {
        assert.ok(dest === 'widerruf' || getLegalPageFallback(dest), slug + ' links to ' + dest);
        assert.equal(localizedHref('/legal/' + dest, locale), (locale === 'de' ? '' : '/' + locale) + '/legal/' + dest);
      }
    }
  }
});

test('legacy legal links reach the terms in the visitor’s language and missing pages are not indexed', async () => {
  const route = legalRoute();
  for (const locale of SUPPORTED_LOCALES) {
    for (const slug of ['agb','podminky']) {
      const destination = localizedHref('/legal/terms-and-conditions', locale);
      const params = Promise.resolve({ locale, slug });
      for (const handler of [route.default, route.generateMetadata]) {
        await assert.rejects(handler({ params }), { message: '308 ' + destination });
      }
    }
    const missing = { params: Promise.resolve({ locale, slug: 'missing' }) };
    assert.equal((await route.generateMetadata(missing)).index, false);
    await assert.rejects(route.default(missing), /404/);
  }
});

test('terms, shipping and returns align with invoice release, payment receipt and legal withdrawal', () => {
  for (const [locale, order, invoice, germany] of [
    ['de', 'Zahlungspflichtig bestellen', 'Rechnungsfreigabe', 'Deutschland'],
    ['en', 'Place order with obligation to pay', 'invoice is released', 'Germany'],
    ['cs', 'Objednávka zavazující k platbě', 'uvolněním faktury', 'Německu'],
    ['fr', 'Commande avec obligation de paiement', 'facture validée', 'Allemagne'],
    ['es', 'Pedido con obligación de pago', 'factura autorizada', 'Alemania'],
  ]) {
    const terms = getLegalPageFallback('terms-and-conditions')['content_' + locale];
    assert.ok(terms.includes(order) && terms.includes(invoice) && terms.includes('24'));
    assert.ok(terms.includes('/buyer-protection'));
    const shipping = getLegalPageFallback('shipping-policy')['content_' + locale];
    assert.ok(shipping.includes(germany) && shipping.includes('14') && /berl[ií]n/i.test(shipping));
    const returns = getLegalPageFallback('returns-refund-policy')['content_' + locale];
    assert.ok(returns.includes('/legal/widerruf') && returns.includes('14'));
  }
});
