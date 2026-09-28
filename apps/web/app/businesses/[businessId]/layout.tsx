import { AdminShell } from '@/components/dashboard/AdminShell';
import { apiFetch } from '@/lib/api';
import type { SidebarBusiness } from '@/components/dashboard/Sidebar';
import type { UserMe } from '@/lib/types';

type LayoutProps = {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
};

export default async function BusinessLayout({
  children,
  params,
}: LayoutProps) {
  const { businessId } = await params;
  const user = await apiFetch<UserMe>('/auth/me');
  const businesses =
    user.platformRole === 'SUPER_ADMIN'
      ? await apiFetch<SidebarBusiness[]>('/businesses')
      : null;

  return (
    <AdminShell
      businessId={businessId}
      businesses={businesses}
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
