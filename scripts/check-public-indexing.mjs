import { readFileSync } from 'node:fs';
import { isSearchIndexingEnabled } from '../src/lib/seo.js';

const { headers } = JSON.parse(readFileSync('.next/routes-manifest.json', 'utf8'));
const blocked = headers.filter(rule => rule.headers.some(h =>
  h.key.toLowerCase() === 'x-robots-tag' && /\b(noindex|none)\b/i.test(h.value)
));
const paths = ['', '/en', '/cs', '/fr', '/es'].flatMap(prefix =>
  [prefix || '/', prefix + '/shop', prefix + '/brands/omega', prefix + '/product/watch']);
for (const path of [...paths, '/sitemap.xml']) {
  if (!isSearchIndexingEnabled() || blocked.some(rule => new RegExp(rule.regex).test(path))) {
    throw new Error('Refusing to publish a build with indexing disabled for ' + path);
  }
}
console.log('Public build passed indexing checks.');
