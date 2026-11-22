'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, apiFetch } from '../api';

export type InboxActionState = { error: string | null; sentAt: number | null };

function inboxPath(businessId: string) {
  return `/businesses/${businessId}/inbox`;
}

async function run(
  businessId: string,
  path: string,
  init: RequestInit,
): Promise<InboxActionState> {
  try {
    await apiFetch(`/businesses/${businessId}/conversations${path}`, init);
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message, sentAt: null };
    throw error;
  }
  revalidatePath(inboxPath(businessId));
  return { error: null, sentAt: Date.now() };
}

export async function sendStaffReply(
  businessId: string,
  conversationId: string,
  _prev: InboxActionState,
  formData: FormData,
): Promise<InboxActionState> {
  return run(businessId, `/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body: String(formData.get('body') ?? '') }),
  });
}

export async function takeOverConversation(
  businessId: string,
  conversationId: string,
): Promise<InboxActionState> {
  return run(businessId, `/${conversationId}/take-over`, { method: 'POST' });
}

export async function handBackConversation(
  businessId: string,
  conversationId: string,
): Promise<InboxActionState> {
  return run(businessId, `/${conversationId}/hand-back`, { method: 'POST' });
}
