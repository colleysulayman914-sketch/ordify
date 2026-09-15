import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { ProfileEditForm } from '@/components/profile/ProfileEditForm';
import { apiFetch } from '@/lib/api';
import type { UserMe } from '@/lib/types';

export default async function ProfilePage() {
  const user = await apiFetch<UserMe>('/auth/me');

  return (
    <div className="admin-shell admin-shell--simple">
      <div className="admin-body">
        <DashboardHeader
          userName={user.name ?? user.email}
          avatarUrl={user.avatarUrl}
        />
        <main className="admin-content">
          <PageHeader
            title="Edit Profile"
            crumbs={[{ label: 'Profile' }]}
          />
          <div className="admin-main admin-content--narrow">
            <ProfileEditForm user={user} />
          </div>
        </main>
      </div>
    </div>
  );
}
