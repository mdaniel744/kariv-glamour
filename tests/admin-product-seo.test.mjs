import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { PRODUCT_SOURCE_LOCALE, SUPPORTED_LOCALES } from '../src/lib/locales.js';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const field = ts.transpileModule(source('../src/components/admin/BilingualField.jsx'), {
  fileName: 'BilingualField.jsx',
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
});
const exports = {};
compileFunction(field.outputText, ['require', 'exports'])(createRequire(import.meta.url), exports);
const LocalizedField = exports.default;

test('the product editor exposes translated SEO controls wired to the catalog field names', () => {
  const editor = source('../src/page-content/admin/AdminProducts.jsx');
  for (const name of ['metaTitle', 'metaDescription']) {
    assert.match(editor, new RegExp(`<BilingualField [^>]*\\.\\.\\.translationFields[^>]*name="${name}"`));
  }
  assert.match(editor, /locales: SUPPORTED_LOCALES, fallbackLocale: PRODUCT_SOURCE_LOCALE/);
});

test('SEO fields label each language, preserve legacy English and only edit the chosen translation', () => {
  for (const [name, type] of [['metaTitle', 'text'], ['metaDescription', 'textarea']]) {
    let form = { [name]: 'Legacy English', [`${name}_de`]: 'Deutsch', untouched: 'original' };
    const label = name === 'metaTitle' ? 'SEO title' : 'SEO description';
    const element = LocalizedField({
      name, type, label, form, setForm: (update) => { form = update(form); },
      locales: SUPPORTED_LOCALES, fallbackLocale: PRODUCT_SOURCE_LOCALE,
    });
    const labels = element.props.children[1].props.children;
    const tag = type === 'textarea' ? 'textarea' : 'input';
    for (const locale of SUPPORTED_LOCALES) {
      const languageLabel = labels.find((item) => item.key === `${name}_${locale}`);
      const html = renderToStaticMarkup(languageLabel);
      assert.match(html, new RegExp(`<label[^>]*>.*>${label} </span>.*>${locale.toUpperCase()}</span><${tag}[^>]*name="${name}_${locale}"[^>]*lang="${locale}"`));
      const input = languageLabel.props.children[2];
      assert.equal(input.props.value, locale === 'de' ? 'Deutsch' : locale === 'en' ? 'Legacy English' : '');
      if (locale === 'cs') input.props.onChange({ target: { value: 'Český text' } });
    }
    assert.deepEqual(form, { [name]: 'Legacy English', [`${name}_de`]: 'Deutsch', [`${name}_cs`]: 'Český text', untouched: 'original' });
  }
});
