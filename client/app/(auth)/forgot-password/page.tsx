import type { Metadata } from 'next';
import ForgotPasswordClient from '@/components/pages/ForgotPasswordClient';

export const metadata: Metadata = { title: 'Reset password' };

export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage() {
  return <ForgotPasswordClient />;
}
