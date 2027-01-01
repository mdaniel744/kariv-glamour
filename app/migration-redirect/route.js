import { localizedHref } from '@/lib/localizedHref';
import { getProductBySlug, getLegalPageBySlug, getBrandPageData, getDealerPageData } from '@/lib/base44Server';
import { getPublishedGuide } from '@/lib/publishedGuides';
import { resolveLegacyDestination, migrationLocation } from '@/lib/legacyStorefront';

export const dynamic = 'force-dynamic';
const data = { getProductBySlug, getLegalPageBySlug, getBrandPageData, getDealerPageData, getPublishedGuide };
const missingPage = '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Seite nicht gefunden | Kariv Glamour</title><main><h1>Seite nicht gefunden</h1><p>Diese Seite ist nicht verfügbar.</p><a href="/shop">Aktuelle Uhrenangebote ansehen</a></main></html>';

function missing() {
  return new Response(missingPage, {
    status: 404, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(request) {
  const path = request.headers.get('x-kariv-legacy-path');
  const headers = { 'Cache-Control': 'no-store' };
  if (!path?.startsWith('/')) return missing();
  try {
    const destination = await resolveLegacyDestination(path, data);
    if (!destination) return missing();
    headers.Location = migrationLocation(localizedHref(destination, request.headers.get('x-kariv-legacy-locale')), new URL(request.url).searchParams,
      request.headers.get('x-kariv-legacy-origin'));
    return new Response(null, { status: 308, headers });
  } catch (error) {
    console.error('German storefront redirect lookup failed:', error?.message || error);
    return new Response(null, { status: 503, headers: { ...headers, 'Retry-After': '60' } });
  }
}

// Existing bookmarked forms and sign-in callbacks retain their HTTP method.
export const POST = GET;
