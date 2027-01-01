import 'server-only';
import { notFound, permanentRedirect } from 'next/navigation';
import { getProductBySlug } from '@/lib/base44Server';
import { SUPPORTED_LOCALES } from '@/lib/seo';
import { localizedHref } from '@/lib/localizedHref';
import { productSlug } from '@/lib/slug';

export async function getPublicProductAtRoute(locale, slug) {
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();
  const product = await getProductBySlug(slug);
  if (product?.isPublished !== true) notFound();
  const canonicalSlug = productSlug(product);
  if (slug !== canonicalSlug) permanentRedirect(localizedHref(`/product/${encodeURIComponent(canonicalSlug)}`, locale));
  return product;
}
