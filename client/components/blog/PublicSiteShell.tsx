import type { ReactNode } from 'react';
import PublicSiteHeader from '@/components/blog/PublicSiteHeader';
import SiteFooter from '@/components/brand/SiteFooter';

/** Header + full footer for public content pages (blog, FAQ). */
export default function PublicSiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="tf-blog-page relative min-h-screen overflow-x-clip bg-page text-ink">
      <PublicSiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </div>
  );
}
