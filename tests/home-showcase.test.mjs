import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { selectHomeCards } from '../src/lib/shopCardProduct.js';
import { HOME_CATEGORY_LINKS } from '../src/lib/homeShopLinks.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const home = 'src/components/home/';
const css = read(home + 'Showcase.module.css');
const icon = () => null;
const dictionary = JSON.parse(read('src/locales/de/common.json'));
let language = 'de';
const modules = {
  'react-i18next': { useTranslation: () => ({
    t: key => key.split('.').reduce((entry, part) => entry[part], dictionary),
  }) },
  react: React,
  'lucide-react': { ArrowRight: icon, Search: icon },
  'next/navigation': { useRouter: () => ({}) },
  '@/lib/languageContext': { useLanguage: () => ({ locale: language, localePath: path => path }) },
  '@/components/LocalizedLink': ({to, children}) => React.createElement('a', {href:to}, children),
  '@/components/shared/MediaImage': ({src, alt}) => React.createElement('img', {src, alt}),
  './Showcase.module.css': {},
};

function render(name) {
  const source = read(home + name + '.jsx');
  const result = ts.transpileModule(source, {
    fileName: name + '.jsx', reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  assert.deepEqual(result.diagnostics, []);
  const exports = {};
  compileFunction(result.outputText, ['require','exports'])(key => modules[key], exports);
  return renderToStaticMarkup(React.createElement(exports.default));
}

test('home opens on the model search and watch trio with both collection banners below', () => {
  const hero = render('HeroSection');
  const promos = render('CollectionBanners');
  assert.match(hero, /Santos, Nautilus.*oder .*Submariner\?/);
  assert.match(hero, /role="search"/);
  assert.match(hero, /name="search"/);
  assert.match(hero, /aria-label="Suchen"/);
  assert.doesNotMatch(hero, /Karussell|Diashow|Finden Sie Ihre nächste Uhr/);
  for (const watch of ['patek-nautilus', 'cartier-santos', 'rolex-submariner']) {
    const image = '/media/home/' + watch + '.webp';
    assert.ok(hero.includes('src="' + image + '"'));
    assert.ok(existsSync(new URL('public' + image, root)));
  }
  for (const href of ['/shop', '/shop?movementType=Automatic', '/shop?isVintage=true', '/shop?priceMax=10000', '/brands']) {
    assert.ok(hero.includes('href="' + href + '"'), href);
  }
  assert.match(promos, /href="\/brands\/grand-seiko"/);
  assert.match(promos, /href="\/rolex\/daytona"/);
});

test('the two banners stay linked to the featured collections in all languages', () => {
  for (const [locale, heading] of Object.entries({
    de: 'Kollektionen im Fokus', en: 'Featured collections', cs: 'Vybrané kolekce', fr: 'Collections à la une', es: 'Colecciones destacadas',
  })) {
    language = locale;
    const html = render('CollectionBanners');
    assert.ok(html.includes(heading));
    assert.match(html, /href="\/brands\/grand-seiko"/);
    assert.match(html, /href="\/rolex\/daytona"/);
    if (locale !== 'de') assert.doesNotMatch(html, /Licht auf dem Zifferblatt|Sekunden im Blick/);
  }
  language = 'de';
});

test('the watch entrance is finite, respects reduced motion and uses no cycling timer', () => {
  assert.match(css, /prefers-reduced-motion: no-preference\)\s*\{\s*\.intro[\s\S]+?\.centerWatch \{ animation: settle/);
  assert.doesNotMatch(css, /infinite/);
  assert.doesNotMatch(read(home+'HeroSection.jsx'), /setTimeout|setInterval/);
});

test('local campaign and category photos exist and use the matching responsive styles', () => {
  for (const component of ['HeroSection','CollectionBanners','EditorialSection','EditorialHero']) {
    const source = read(home + component + '.jsx');
    for (const [,file] of source.matchAll(/'(\/brand-assets\/[^']+)'/g)) {
      assert.ok(existsSync(new URL('public'+file,root)),file);
    }
    for (const [,name] of source.matchAll(/styles\.(\w+)/g)) assert.ok(css.includes('.'+name),name);
  }
  for (const category of HOME_CATEGORY_LINKS) assert.ok(existsSync(new URL('public'+category.image,root)),category.image);
});

test('the featured selection favors different brands and never fills a space with a draft', () => {
  const watches = ['Rolex','Rolex','Omega','Tudor','Tudor'].map((brand,i) =>
    ({ id:'watch-'+i, slug:'watch-'+i, brand, price:1234, currency:'EUR', isPublished:true }));
  watches.unshift({ ...watches[0], brand:'Unpublished', isPublished:false });
  assert.deepEqual(selectHomeCards(watches).map(w=>w.id), ['watch-0','watch-2','watch-3','watch-1']);
});
