import { notFound } from 'next/navigation';
import { isOrderId } from '@/lib/orderBuyer';
import GuestOrder from '@/page-content/GuestOrder';

export const dynamic = 'force-dynamic';

export default async function GuestOrderPage({ params }) {
  const { id } = await params;
  if (!isOrderId(id)) notFound();
  return <GuestOrder id={id} />;
}
