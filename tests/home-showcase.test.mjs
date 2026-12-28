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
const modules = {
  react: React,
  'lucide-react': { ArrowLeft: icon, ArrowRight: icon, Pause: icon, Play: icon, Search: icon },
  'next/navigation': { useRouter: () => ({}) },
  '@/lib/languageContext': { useLanguage: () => ({ localePath: path => path }) },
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

test('home presents a server-rendered watch, controls and two real editorial destinations', () => {
  const hero = render('HeroSection');
  const promos = render('CollectionBanners');
  assert.match(hero, /Royal Oak/);
  assert.match(hero, /href="\/audemars-piguet\/royal-oak"/);
  assert.match(hero, /href="\/shop"/);
  assert.match(hero, /Diashow pausieren/);
  assert.match(hero, /Nächstes Modell/);
  assert.match(hero, /Vorheriges Modell/);
  assert.doesNotMatch(hero, /Bestellanfragen sind unverbindlich|Finden Sie Ihre nächste Uhr/);
  assert.match(promos, /href="\/brands\/grand-seiko"/);
  assert.match(promos, /href="\/rolex\/daytona"/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(read(home+'HeroSection.jsx'), /document.hidden/);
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
