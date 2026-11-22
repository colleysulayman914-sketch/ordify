import { AdminShell } from '@/components/dashboard/AdminShell';
import { apiFetch } from '@/lib/api';
import { isServiceCategory } from '@/lib/business-categories';
import type { SidebarBusiness } from '@/components/dashboard/Sidebar';
import type { Business, UserMe } from '@/lib/types';

type LayoutProps = {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
};

export default async function BusinessLayout({
  children,
  params,
}: LayoutProps) {
  const { businessId } = await params;
  const [user, business] = await Promise.all([
    apiFetch<UserMe>('/auth/me'),
    apiFetch<Business>(`/businesses/${businessId}`),
  ]);
  const businesses =
    user.platformRole === 'SUPER_ADMIN'
      ? await apiFetch<SidebarBusiness[]>('/businesses')
      : null;

  return (
    <AdminShell
      businessId={businessId}
      businesses={businesses}
      serviceBusiness={isServiceCategory(business.category)}
      user={{
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      }}
    >
      {children}
    </AdminShell>
  );
}
