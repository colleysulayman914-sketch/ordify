import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { MobileDashboardNav } from '@/components/dashboard/MobileDashboardNav';
import { Sidebar } from '@/components/dashboard/Sidebar';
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
    <div className="flex min-h-screen flex-col" style={{ background: 'var(--bg-light)' }}>
      <DashboardHeader userName={user.name} />
      <MobileDashboardNav businessId={businessId} businessName={business.name} />
      <div className="flex flex-1 flex-col md:flex-row">
        <Sidebar businessId={businessId} businessName={business.name} />
        <main className="dashboard-main">{children}</main>
      </div>
    </div>
  );
}
