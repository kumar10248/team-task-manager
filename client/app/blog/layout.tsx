import type { ReactNode } from 'react';
import PublicSiteShell from '@/components/blog/PublicSiteShell';

export default function BlogLayout({ children }: { children: ReactNode }) {
  return <PublicSiteShell>{children}</PublicSiteShell>;
}
