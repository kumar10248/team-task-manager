import { cache } from 'react';
import { cookies } from 'next/headers';
import type { Subscription, User } from './api';

const RAW_BASE_URL = (
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  ''
).trim();
const BASE_URL = RAW_BASE_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '');

export interface ServerSessionPayload {
  user: User;
  subscription: Subscription | null;
  isCoveredByAdmin: boolean;
  coveringAdminName: string | null;
  ownedProjectsCount: number;
  isImpersonating: boolean;
  impersonator: { _id: string; name: string; email: string } | null;
}

export async function getServerAuthToken(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token || token === 'null' || token === 'undefined') return null;
    return token;
  } catch {
    return null;
  }
}

export async function serverFetch<T>(path: string, explicitToken?: string | null): Promise<T | null> {
  if (!BASE_URL) {
    console.error('[serverApi] API URL is not configured (set INTERNAL_API_URL or NEXT_PUBLIC_API_URL in .env).');
    return null;
  }
  const token = explicitToken !== undefined ? explicitToken : await getServerAuthToken();
  if (!token) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${BASE_URL}/api${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `token=${token}`,
      },
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as T & { success?: boolean };
    if (data && data.success === false) return null;
    return data;
  } catch {
    return null;
  }
}

export const getServerSession = cache(async (): Promise<ServerSessionPayload | null> => {
  const token = await getServerAuthToken();
  if (!token) return null;

  const data = await serverFetch<{
    success: boolean;
    user: User;
    subscription?: Subscription;
    isCoveredByAdmin?: boolean;
    coveringAdminName?: string | null;
    ownedProjectsCount?: number;
    isImpersonating?: boolean;
    impersonator?: { _id: string; name: string; email: string } | null;
  }>('/auth/me', token);

  if (!data?.success || !data.user) return null;

  return {
    user: data.user,
    subscription: data.subscription || null,
    isCoveredByAdmin: Boolean(data.isCoveredByAdmin),
    coveringAdminName: data.coveringAdminName || null,
    ownedProjectsCount: data.ownedProjectsCount || 0,
    isImpersonating: Boolean(data.isImpersonating),
    impersonator: data.impersonator || null,
  };
});
