import BrandCollectionRoute, { buildBrandCollectionMetadata } from '@/components/next-pages/BrandCollectionRoute';
export const dynamic = 'force-dynamic';
export const generateMetadata = (props) => buildBrandCollectionMetadata(props, 'jaegerLeCoultre');
export default function Page({ params }) { return <BrandCollectionRoute params={params} routeKey="jaegerLeCoultre" />; }
