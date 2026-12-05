import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = { title: 'Super admin' };

export default function LegacySuperAdminRedirect() {
  redirect('/admin');
}
