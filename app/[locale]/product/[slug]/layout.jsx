import { getPublicProductAtRoute } from '@/lib/publicProductRoute';

export default async function ProductLayout({ children, params }) {
  const { locale, slug } = await params;
  // Resolve 404s and redirects before this segment's loading UI can send a
  // 200 response. The page and metadata reuse the request-cached product read.
  await getPublicProductAtRoute(locale, slug);
  return children;
}
