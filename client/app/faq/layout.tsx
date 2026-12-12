import type { ReactNode } from 'react';
import PublicSiteShell from '@/components/blog/PublicSiteShell';

export default function FaqLayout({ children }: { children: ReactNode }) {
  return <PublicSiteShell>{children}</PublicSiteShell>;
}
