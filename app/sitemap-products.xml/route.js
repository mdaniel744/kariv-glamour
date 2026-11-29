import { catalogSitemap } from '@/lib/sitemapCatalog';

export function GET() {
  return catalogSitemap('products');
}
