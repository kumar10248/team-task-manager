import type { Metadata } from 'next';
import SignupClient from '@/components/pages/SignupClient';

export const metadata: Metadata = { title: 'Create account' };

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  return <SignupClient />;
}
