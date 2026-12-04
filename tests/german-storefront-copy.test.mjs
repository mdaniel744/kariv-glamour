import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as authCopy from '../src/lib/authCopy.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const dictionary = JSON.parse(read('src/locales/de/common.json'));

test('German sign-in, registration and password forms render their own headings and labels', () => {
  const element = React.createElement;
  const empty = () => null;
  const imports = {
    react: React, 'lucide-react': new Proxy({}, { get: () => empty }),
    '@clerk/nextjs/legacy': { useSignIn: () => ({}), useSignUp: () => ({}) },
    '@/lib/authCopy': authCopy, '@/lib/authRedirect': {}, '@/lib/AuthContext': { useAuth: () => ({}) },
    '@/lib/languageContext': { useLanguage: () => ({ locale: 'de' }) },
    '@/hooks/useUrlSearchParams': { useUrlSearchParams: () => [new URLSearchParams('email=a%40example.com')] },
    '@/components/ui/button': { Button: 'button' }, '@/components/ui/input': { Input: 'input' },
    '@/components/ui/label': { Label: 'label' }, '@/components/ui/input-otp': {},
    '@/components/ui/use-toast': {}, '@/components/GoogleIcon': empty, '@/components/shared/KarivLogo': empty,
    '@/components/LocalizedLink': ({ children, to }) => element('a', { href: to }, children),
  };
  function load(path) {
    const { outputText } = ts.transpileModule(read(path), {
      fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    });
    const exports = {};
    compileFunction(outputText, ['require', 'exports'])((name) => {
      assert.ok(name in imports, name);
      return imports[name];
    }, exports);
    return exports.default;
  }
  imports['@/components/AuthLayout'] = load('src/components/AuthLayout.jsx');
  for (const [page, heading, label] of [
    ['Login', 'Willkommen zurück', 'Passwort vergessen?'],
    ['Register', 'Konto erstellen', 'Passwort bestätigen'],
    ['ForgotPassword', 'Passwort zurücksetzen', 'Code anfordern'],
    ['ResetPassword', 'Neues Passwort', 'Bestätigungscode'],
  ]) {
    const path = 'src/page-content/' + page + '.jsx';
    const html = renderToStaticMarkup(element(load(path)));
    assert.ok(html.includes(heading) && html.includes(label), page);
    for (const [, key] of read(path).matchAll(/\btext\("([^"]+)"\)/g)) {
      assert.notEqual(authCopy.getAuthText('de', key), key, key);
    }
  }
});

test('shopping recovery, basket guidance and authentication errors remain German', () => {
  assert.ok(dictionary.shop.noWatchesFound.includes('Keine Uhren'));
  assert.ok(dictionary.shop.loadError.includes('geladen'));
  assert.equal(dictionary.retry, 'Erneut versuchen');
  assert.ok(dictionary.pages.cart.checkoutFirstItemNote.includes('einzeln bestellt'));
  const providerError = { errors: [{ code: 'form_code_incorrect', message: 'Incorrect code' }] };
  assert.ok(authCopy.getAuthError('de', providerError, 'Registration failed').includes('Bestätigungscode'));
  assert.ok(authCopy.getAuthError('de', {}, 'Registration failed').includes('Konto'));
});
