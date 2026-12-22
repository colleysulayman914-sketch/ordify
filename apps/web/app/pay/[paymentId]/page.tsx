import type { Metadata } from 'next';
import { PayCheckout } from '@/components/pay/PayCheckout';

export const metadata: Metadata = { title: 'Pay · Ordify' };

type PageProps = {
  params: Promise<{ paymentId: string }>;
};

export default async function PayPage({ params }: PageProps) {
  const { paymentId } = await params;
  return <PayCheckout paymentId={paymentId} />;
}
