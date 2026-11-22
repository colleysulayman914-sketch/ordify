'use server';

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { ApiError, apiFetch } from '../api';
import type { UserMe } from '../types';

export type UpdateProfileResult =
  | { ok: true; user: UserMe }
  | { ok: false; message: string };

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

async function saveAvatar(userId: string, file: File): Promise<string> {
  const ext = ALLOWED_TYPES[file.type];
  if (ext === undefined) {
    throw new Error('Avatar must be a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error('Avatar must be 2MB or smaller.');
  }

  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}-${Date.now()}.${ext}`;
  const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'avatars');
  await mkdir(uploadDir, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(uploadDir, filename), buffer);
  return `/uploads/avatars/${filename}`;
}

export async function updateProfile(
  formData: FormData,
): Promise<UpdateProfileResult> {
  const currentPassword = String(formData.get('currentPassword') || '');
  const newPassword = String(formData.get('newPassword') || '');
  const avatar = formData.get('avatar');

  const body: Record<string, string> = {};

  if (currentPassword.length > 0 || newPassword.length > 0) {
    body.currentPassword = currentPassword;
    body.newPassword = newPassword;
  }

  try {
    if (avatar instanceof File && avatar.size > 0) {
      const me = await apiFetch<UserMe>('/auth/me');
      body.avatarUrl = await saveAvatar(me.id, avatar);
    }

    if (Object.keys(body).length === 0) {
      return { ok: false, message: 'Choose a photo or update your password.' };
    }

    const user = await apiFetch<UserMe>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    revalidatePath('/profile');
    revalidatePath('/businesses', 'layout');
    return { ok: true, user };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, message: error.message };
    }
    if (error instanceof Error) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
