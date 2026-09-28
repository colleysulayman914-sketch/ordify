import { AdminShell } from '@/components/dashboard/AdminShell';
import { apiFetch } from '@/lib/api';
import type { UserMe } from '@/lib/types';

type LayoutProps = {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
};

export default async function BusinessLayout({ children, params }: LayoutProps) {
  const { businessId } = await params;
  const user = await apiFetch<UserMe>('/auth/me');

  return (
    <AdminShell
      businessId={businessId}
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
