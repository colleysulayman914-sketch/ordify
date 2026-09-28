import { PayCheckout } from '@/components/pay/PayCheckout';

type PageProps = {
  params: Promise<{ paymentId: string }>;
};

export default async function PayPage({ params }: PageProps) {
  const { paymentId } = await params;
  return (
    <div className="admin-shell" style={{ minHeight: '100vh' }}>
      <PayCheckout paymentId={paymentId} />
    </div>
  );
}
