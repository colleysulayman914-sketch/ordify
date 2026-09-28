import { ProfileRouteModal } from '@/components/profile/ProfileEditDialog';
import { apiFetch } from '@/lib/api';
import type { UserMe } from '@/lib/types';

export default async function ProfilePage() {
  const user = await apiFetch<UserMe>('/auth/me');
  return <ProfileRouteModal user={user} />;
}
