import Link from 'next/link';
import Logo from '@/components/brand/Logo';
import LiquidWordmark from '@/components/brand/LiquidWordmark';

const PRODUCT_LINKS: Array<[string, string]> = [
  ['Features', '/#features'],
  ['How it works', '/#how-it-works'],
  ['Pricing', '/#pricing'],
  ['Blog', '/blog'],
  ['FAQ', '/faq'],
];

const ACCOUNT_LINKS: Array<[string, string]> = [
  ['Sign in', '/login'],
  ['Sign up', '/signup'],
  ['Dashboard', '/dashboard'],
];

/** Full glass footer with the liquid wordmark, shared by the landing page and public pages (blog). */
export default function SiteFooter() {
  return (
    <footer className="tf-footer relative isolate overflow-hidden px-3 pb-3 pt-16 sm:px-5 sm:pb-5 sm:pt-24">
      <div className="tf-glass-panel relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] sm:rounded-[2.5714rem]">
        <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:gap-10 lg:p-10">
          <div className="flex flex-col justify-between gap-6">
            <div>
              <Link href="/" className="inline-flex items-center no-underline" title="Karyoflow home">
                <Logo size={26} />
              </Link>
              <p className="mt-3 max-w-xs text-[16px] leading-relaxed text-ink-muted">
                Co-operative CRM and project management for teams that ship.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:gap-12">
            <div>
              <div className="mb-3 text-[14px] font-medium text-ink-muted">Product</div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {PRODUCT_LINKS.map(([label, href]) => (
                  <li key={href}><Link href={href} className="text-[14px] text-ink no-underline hover:text-brand">{label}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-3 text-[14px] font-medium text-ink-muted">Account</div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {ACCOUNT_LINKS.map(([label, href]) => (
                  <li key={href}><Link href={href} className="text-[14px] text-ink no-underline hover:text-brand">{label}</Link></li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Glass wordmark: see-through letters with lit bevels; melts like liquid under the cursor */}
        <LiquidWordmark text="Karyoflow" />

        <div className="relative border-t border-white/40 px-5 py-4 text-center text-xs text-ink-muted dark:border-white/10 sm:px-8">
          © {new Date().getFullYear()} Karyoflow · karyoflow.com
        </div>
      </div>
    </footer>
  );
}
