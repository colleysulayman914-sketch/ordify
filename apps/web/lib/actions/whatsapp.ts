'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, apiFetch } from '../api';
import type { WhatsAppConnection } from '../types';

export type WhatsAppActionState = { error: string | null };

async function run(
  businessId: string,
  path: string,
  init: RequestInit,
): Promise<WhatsAppActionState> {
  try {
    await apiFetch<WhatsAppConnection>(
      `/businesses/${businessId}/whatsapp${path}`,
      init,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        error:
          error.status === 429
            ? 'Too many attempts. Please wait a few minutes and try again.'
            : error.message,
      };
    }
    throw error;
  }
  revalidatePath(`/businesses/${businessId}/whatsapp`);
  revalidatePath(`/businesses/${businessId}`);
  return { error: null };
}

export async function saveWhatsAppNumber(
  businessId: string,
  _prev: WhatsAppActionState,
  formData: FormData,
): Promise<WhatsAppActionState> {
  const displayName = String(formData.get('displayName') ?? '').trim();
  return run(businessId, '/number', {
    method: 'PUT',
    body: JSON.stringify({
      countryCode: String(formData.get('countryCode') ?? ''),
      phoneNumber: String(formData.get('phoneNumber') ?? ''),
      ...(displayName.length > 0 ? { displayName } : {}),
    }),
  });
}

export async function requestWhatsAppCode(
  businessId: string,
  _prev: WhatsAppActionState,
  formData: FormData,
): Promise<WhatsAppActionState> {
  const method = formData.get('method') === 'VOICE' ? 'VOICE' : 'SMS';
  return run(businessId, '/request-code', {
    method: 'POST',
    body: JSON.stringify({ method }),
  });
}

export async function startTwilioSandbox(
  businessId: string,
): Promise<WhatsAppActionState> {
  return run(businessId, '/twilio-sandbox', { method: 'POST' });
}

export async function stopTwilioSandbox(
  businessId: string,
): Promise<WhatsAppActionState> {
  return run(businessId, '/twilio-sandbox', { method: 'DELETE' });
}

export async function verifyWhatsAppCode(
  businessId: string,
  _prev: WhatsAppActionState,
  formData: FormData,
): Promise<WhatsAppActionState> {
  const code = String(formData.get('code') ?? '').replace(/\D/g, '');
  return run(businessId, '/verify-code', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}
