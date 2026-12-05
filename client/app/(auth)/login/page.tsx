import type { Metadata } from 'next';
import LoginClient from '@/components/pages/LoginClient';

export const metadata: Metadata = { title: 'Sign in' };

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  return <LoginClient />;
}
