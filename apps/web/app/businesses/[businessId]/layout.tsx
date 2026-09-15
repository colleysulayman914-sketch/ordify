import { AdminShell } from '@/components/dashboard/AdminShell';
import { apiFetch } from '@/lib/api';
import type { Business, UserMe } from '@/lib/types';

type LayoutProps = {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
};

export default async function BusinessLayout({ children, params }: LayoutProps) {
  const { businessId } = await params;
  const [user, business] = await Promise.all([
    apiFetch<UserMe>('/auth/me'),
    apiFetch<Business>(`/businesses/${businessId}`),
  ]);

  return (
    <AdminShell
      businessId={businessId}
      businessName={business.name}
      userName={user.name ?? user.email}
      avatarUrl={user.avatarUrl}
    >
      {children}
    </AdminShell>
  );
}
