'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';
import Logo from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';

const LINKS: Array<[string, string]> = [
  ['Features', '/#features'],
  ['Pricing', '/#pricing'],
  ['Blog', '/blog'],
  ['FAQ', '/faq'],
];

/** Header for public content pages (blog), styled like the landing page header. */
export default function PublicSiteHeader() {
  const { user } = useAuth();
  const pathname = usePathname() || '';
  const [menuOpen, setMenuOpen] = useState(false);
  const signedIn = Boolean(user);
  const isActive = (href: string) => href.startsWith('/') && !href.includes('#') && pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-[100] px-3 pt-2.5 sm:px-4 sm:pt-3">
      <nav className="tf-header-island is-floating relative mx-auto flex h-[4.1429rem] max-w-5xl items-center justify-between gap-4 rounded-[1.2857rem] pl-3 pr-2 sm:pl-4">
        <Link href="/" className="flex items-center rounded-full px-1 py-1 no-underline transition-opacity hover:opacity-85" title="Karyoflow home">
          <Logo size={28} />
        </Link>

        <div className="tf-apple-glass-pill absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full p-1 md:flex">
          {LINKS.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? 'page' : undefined}
              className={cn(
                'relative rounded-full px-4 py-1.5 text-[1rem] font-medium no-underline transition-colors duration-200',
                isActive(href)
                  ? 'tf-nav-glider text-ink dark:text-white'
                  : 'text-ink-muted hover:text-ink dark:hover:text-white',
              )}
            >
              {label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {signedIn ? (
            <Button render={<Link href="/dashboard" />} className="hidden h-auto justify-center px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline sm:inline-flex">
              Go to dashboard <ArrowRight size={16} />
            </Button>
          ) : (
            <>
              <Button render={<Link href="/login" />} variant="outline" className="hidden h-auto justify-center px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline sm:inline-flex">
                Sign in
              </Button>
              <Button render={<Link href="/signup" />} className="hidden h-auto justify-center px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline sm:inline-flex">
                Get started
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="icon"
            className="tf-apple-glass-btn rounded-full md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </Button>
        </div>
      </nav>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="top" className="tf-apple-glass-header-scrolled gap-0 border-b px-4 pb-6 sm:px-6" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="mb-2 flex items-center justify-between py-4">
            <Link href="/" onClick={() => setMenuOpen(false)} className="flex items-center no-underline" title="Karyoflow home">
              <Logo size={28} />
            </Link>
            <Button variant="ghost" size="icon" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <X size={20} />
            </Button>
          </div>
          <div className="flex flex-col">
            {LINKS.map(([label, href]) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className="border-b border-line py-3 text-[1rem] font-medium text-ink no-underline">
                {label}
              </Link>
            ))}
          </div>
          <div className="mt-6 grid gap-3">
            {signedIn ? (
              <Button render={<Link href="/dashboard" />} size="lg" className="h-auto w-full justify-center py-[0.7857rem] no-underline">
                Go to dashboard <ArrowRight size={16} />
              </Button>
            ) : (
              <>
                <Button render={<Link href="/signup" />} size="lg" className="h-auto w-full justify-center py-[0.7857rem] no-underline">
                  Start for free <ArrowRight size={16} />
                </Button>
                <Button render={<Link href="/login" />} variant="outline" size="lg" className="h-auto w-full justify-center py-[0.7857rem] no-underline">
                  Sign in
                </Button>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
