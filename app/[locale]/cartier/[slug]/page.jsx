import BrandCollectionRoute, { buildBrandCollectionMetadata } from '@/components/next-pages/BrandCollectionRoute';
export const dynamic = 'force-dynamic';
export const generateMetadata = (props) => buildBrandCollectionMetadata(props, 'cartier');
export default function Page({ params }) { return <BrandCollectionRoute params={params} routeKey="cartier" />; }
