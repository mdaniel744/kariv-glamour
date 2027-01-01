import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORTED_LOCALES, languagePath, languageUrls } from '../src/lib/locales.js';
import { localizedMetadata } from '../src/lib/seo.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import { sanitizeHtml } from '../src/lib/sanitize.js';
import { sitemapUrlsetXml } from '../src/lib/sitemapXml.js';
import { EDITORIAL_GUIDES } from '../src/lib/editorialGuides.js';
import { indexableGuideLocales } from '../src/lib/guideIndexing.js';

test('all indexable editions reference themselves and one another in the head and sitemap', () => {
  for (const path of ['', 'shop?page=2', 'brands/rolex', 'product/datejust-41', 'guides/buying']) {
    const xml = sitemapUrlsetXml([{path}]);
    const entries = [...xml.matchAll(/<url>(.*?)<\/url>/g)].map(m => m[1]);
    assert.equal(entries.length, 5);
    for (const lang of SUPPORTED_LOCALES) {
      const metadata = localizedMetadata({ path, locale: lang });
      const own = languagePath(path, lang);
      assert.equal(metadata.alternates.canonical, own);
      assert.equal(metadata.openGraph.url, own);
      assert.equal(metadata.robots.index, true);
      assert.equal(metadata.alternates.languages[lang], own);
      assert.equal(metadata.alternates.languages['x-default'], '/' + path);
      assert.deepEqual(metadata.alternates.languages, languageUrls(path));
      const entry = entries.find(row => row.includes('<loc>https://24kariv.com' + own + '</loc>'));
      assert.ok(entry);
      assert.equal(entry.match(/hreflang=/g).length, 6);
      for (const [key, url] of Object.entries(metadata.alternates.languages)) {
        assert.ok(entry.includes('hreflang="' + key + '" href="https://24kariv.com' + url + '"'));
      }
    }
  }
});

test('store links keep the selected language, search terms and anchor without localizing assets', () => {
  for (const lang of SUPPORTED_LOCALES) {
    const target = languagePath('/shop?q=a&q=b#results', lang);
    assert.equal(localizedHref('https://24kariv.com/cz/shop?q=a&q=b#results', lang), target);
    assert.equal(localizedHref(target, lang), target);
    assert.ok(sanitizeHtml('<a href="/en/shop?q=a&amp;q=b#results">Link</a>', lang).includes(target.replace('&','&amp;')));
    assert.equal(localizedHref('/media/photo.webp', lang), '/media/photo.webp');
    assert.equal(localizedHref('https://example.org/about', lang), 'https://example.org/about');
    const filtered = localizedMetadata({locale: lang, path: 'shop?brand=Rolex', index:false});
    assert.equal(filtered.robots.index, false);
    assert.equal(filtered.alternates.languages, undefined);
  }
});

test('editorial editions have matching section links, but missing CMS translations are excluded', () => {
  for (const guide of EDITORIAL_GUIDES) {
    const ids = a => a.sections.map(s => s.id);
    assert.equal(new Set(SUPPORTED_LOCALES.map(lang => guide.translations[lang].title)).size, 5);
    for (const locale of SUPPORTED_LOCALES) {
      assert.deepEqual(ids(guide.translations[locale]), ids(guide.translations.en));
    }
  }
  const langs = indexableGuideLocales({slug:'example',title_de:'Uhren',content_de:'Beschreibung',
    title_fr:'Montres',content_fr:'Texte',title_es:'Relojes',content_es:'Beschreibung'});
  assert.deepEqual(langs,['de','fr']);
  assert.deepEqual(languageUrls('guides/example',langs),{
    de:'/guides/example',fr:'/fr/guides/example','x-default':'/guides/example',
  });
});
