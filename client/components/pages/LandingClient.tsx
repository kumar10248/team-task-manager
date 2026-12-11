'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import Logo from '@/components/brand/Logo';
import LiquidWordmark from '@/components/brand/LiquidWordmark';
import { cn } from '@/lib/utils';
import {
  ArrowRight, BarChart3, CalendarClock, Check, Clock, CreditCard, Layers, LucideIcon,
  Menu, ShieldCheck, Users, Video, X,
} from 'lucide-react';

/* ───────────────────────── Content ───────────────────────── */

interface Feature { icon: LucideIcon; title: string; desc: string }

const features: Feature[] = [
  { icon: Layers,        title: 'Kanban boards',        desc: 'To Do, In Progress and Done columns with drag-and-drop, subtasks and progress at a glance.' },
  { icon: Users,         title: 'Team roles',           desc: 'Admins manage everything, members update their own work. Role-based access keeps projects clean.' },
  { icon: BarChart3,     title: 'Live dashboard',       desc: 'Real-time completion stats, overdue items and workload per team member.' },
  { icon: Video,         title: 'Video meetings',       desc: 'Schedule meetings with agendas and join HD calls right from your project workspace.' },
  { icon: Clock,         title: 'Attendance & shifts',  desc: 'Clock in and out, review shift logs and export attendance to CSV.' },
  { icon: CalendarClock, title: 'Deadlines & priority', desc: 'Low to urgent priorities and due dates, with overdue tasks surfaced automatically.' },
];

const trustPoints: Array<{ icon: LucideIcon; label: string }> = [
  { icon: Check,       label: '14-day free trial' },
  { icon: CreditCard,  label: 'No credit card required' },
  { icon: Users,       label: 'Invited members are free' },
  { icon: ShieldCheck, label: 'Secure, encrypted sign-in' },
];

const steps = [
  { title: 'Create a project', desc: 'You become the admin. Set a name, colour and description.' },
  { title: 'Invite your team', desc: 'Add members by email and assign Admin or Member roles.' },
  { title: 'Ship tasks',       desc: 'Create tasks, set priorities, assign people and track progress.' },
];

interface Plan {
  name: string;
  badge: { label: string; className: string };
  price: string;
  period: string;
  blurb: string;
  listLabel: string;
  items: string[];
  featured?: boolean;
  cta: (signedIn: boolean) => { href: string; label: string };
}

const plans: Plan[] = [
  {
    name: 'Starter',
    badge: { label: '14-day free', className: 'badge badge-neutral' },
    price: '₹0',
    period: '/ 14 days',
    blurb: 'Full access to test drive Karyoflow with your core team. No credit card required.',
    listLabel: 'Included in trial',
    items: [
      '14 days full workspace access',
      'Up to 3 active projects',
      'Up to 5 team members',
      'Kanban boards & due dates',
      'Team attendance clock-in/out',
      'Video meetings (MiroTalk & Jitsi)',
      'No credit card required',
    ],
    cta: (u) => ({ href: u ? '/dashboard' : '/signup', label: u ? 'Go to dashboard' : 'Start 14-day free trial' }),
  },
  {
    name: 'Standard',
    badge: { label: 'Most popular', className: 'badge badge-info' },
    price: '₹2,000',
    period: '/ month',
    blurb: 'For growing teams that need full project tracking, subtasks, custom taglines and video meetings.',
    listLabel: 'Everything in Starter, plus',
    items: [
      'Up to 15 active projects',
      'Up to 25 team members',
      'Drag-and-drop Kanban boards',
      'Subtask checklists & progress bar',
      'Project custom taglines',
      'Video meetings (HD WebRTC & Jitsi)',
      'Shift & attendance clock-in/out logs',
      'CSV task & shift exports',
      'Priority email support',
    ],
    featured: true,
    cta: (u) => ({ href: u ? '/billing' : '/signup', label: u ? 'Upgrade to Standard' : 'Get started with Standard' }),
  },
  {
    name: 'Pro / Enterprise',
    badge: { label: 'Best value', className: 'badge badge-success' },
    price: '₹3,000',
    period: '/ month',
    blurb: 'For high-velocity organisations that need unlimited capacity, multi-member tasks and VIP support.',
    listLabel: 'Everything in Standard, plus',
    items: [
      'Unlimited active projects',
      'Unlimited team members & collaborators',
      'Multi-member task assignment & co-owners',
      '14-hour shift cap & real-time attendance',
      'Meeting agendas & Jitsi conference sync',
      'Subtask progress tracking & instant analytics',
      'AI face-crop avatars',
      'Priority 24/7 VIP support',
      'Early access to upcoming features & APIs',
    ],
    cta: (u) => ({ href: u ? '/billing' : '/signup', label: u ? 'Upgrade to Pro' : 'Get started with Pro' }),
  },
];

const navLinks: Array<[string, string]> = [
  ['Features', '#features'],
  ['How it works', '#how-it-works'],
  ['Pricing', '#pricing'],
];

/** Project-related words cycled every 2 seconds in the hero headline. */
const HERO_CYCLE_WORDS = ['chaos', 'tasks', 'plans', 'cycles', 'sprints', 'shifts'] as const;

/** Number of plan items shown on small screens before "Show all". */
const MOBILE_VISIBLE_ITEMS = 5;

/* ───────────────────────── Small pieces ───────────────────────── */

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-sm font-medium text-brand">{children}</p>;
}

function SectionHeading({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <div className="mx-auto mb-10 max-w-[51.4286rem] text-center sm:mb-12">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-balance text-[clamp(1.7143rem,3vw,2.2857rem)] font-semibold leading-tight tracking-[-0.01em] text-heading" style={{ color: "var(--color-heading)" }}>{title}</h2>
      {desc && <p className="mt-3 text-balance text-base leading-relaxed text-ink-muted">{desc}</p>}
    </div>
  );
}

const PRIORITY_STYLES: Record<string, string> = {
  High:   'bg-danger-soft text-danger-strong',
  Medium: 'bg-warning-soft text-warning-strong',
  Low:    'bg-[#EEF2F6] text-ink-muted',
};

/** Static product preview shown in the hero. Purely decorative. */
function ProductPreview() {
  const columns: Array<{ name: string; dot: string; cards: Array<{ title: string; project: string; priority: string; who: string }> }> = [
    { name: 'To Do', dot: 'bg-slate-400', cards: [
      { title: 'Design onboarding screens', project: 'Website', priority: 'Medium', who: 'AK' },
      { title: 'Write API tests', project: 'Platform', priority: 'Low', who: 'RS' },
    ] },
    { name: 'In Progress', dot: 'bg-brand', cards: [
      { title: 'Razorpay integration', project: 'Billing', priority: 'High', who: 'PM' },
      { title: 'Member invite flow', project: 'Platform', priority: 'Medium', who: 'AK' },
    ] },
    { name: 'Done', dot: 'bg-success', cards: [
      { title: 'Database schema', project: 'Platform', priority: 'Low', who: 'RS' },
    ] },
  ];
  const stats = [
    { label: 'Total tasks', value: '24' },
    { label: 'Completed', value: '18' },
    { label: 'In progress', value: '4' },
    { label: 'Overdue', value: '2', danger: true },
  ];

  return (
    <div aria-hidden="true" className="overflow-hidden rounded-[0.8571rem] border border-line bg-surface shadow-[0_4px_16px_rgba(15,23,42,0.08)]">
      {/* Window chrome */}
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="size-2.5 rounded-full bg-slate-300" />
        <div className="ml-3 flex h-7 flex-1 items-center rounded-lg border border-line bg-page px-3 text-xs text-ink-muted">
          karyoflow.com/dashboard
        </div>
      </div>

      <div className="flex bg-page">
        {/* Sidebar */}
        <div className="hidden w-52 shrink-0 flex-col gap-1 bg-navy p-4 md:flex">
          <div className="mb-5 px-2 py-1.5"><Logo size={22} tone="dark" /></div>
          {['Dashboard', 'Projects', 'My Tasks', 'Meetings', 'Settings'].map((label, i) => (
            <div
              key={label}
              className={cn(
                'rounded-lg px-3 py-2 text-sm',
                i === 0 ? 'bg-white/10 font-medium text-white' : 'text-slate-300',
              )}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1 p-4 sm:p-6">
          <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
            <div>
              <div className="text-xs text-ink-muted">Good morning, Asha</div>
              <div className="text-lg font-semibold text-ink sm:text-xl">Dashboard</div>
            </div>
            <span className="badge badge-success hidden sm:inline-flex">75% complete</span>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-2 sm:mb-6 sm:grid-cols-4 sm:gap-3">
            {stats.map((s) => (
              <div key={s.label} className="rounded-[0.8571rem] border border-line bg-surface p-3 sm:p-4">
                <div className="mb-1 text-xs text-ink-muted">{s.label}</div>
                <div className={cn('text-xl font-semibold leading-none sm:text-2xl', s.danger ? 'text-danger' : 'text-ink')}>{s.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {columns.map((col, ci) => (
              <div key={col.name} className={cn(ci === 2 && 'hidden sm:block')}>
                <div className="mb-2 flex items-center gap-2">
                  <span className={cn('size-2 rounded-full', col.dot)} />
                  <span className="text-xs font-medium text-ink-muted">{col.name}</span>
                  <span className="text-xs text-ink-muted">· {col.cards.length}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {col.cards.map((card, i) => (
                    <div key={card.title} className={cn('rounded-[0.8571rem] border border-line bg-surface p-3', i > 0 && 'hidden sm:block')}>
                      <div className="mb-2 text-sm font-medium text-ink">{card.title}</div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', PRIORITY_STYLES[card.priority])}>{card.priority}</span>
                        <span className="flex size-6 items-center justify-center rounded-full bg-navy text-[0.7143rem] font-semibold text-white">{card.who}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PlanCard({ plan, signedIn }: { plan: Plan; signedIn: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const cta = plan.cta(signedIn);
  const hiddenCount = Math.max(plan.items.length - MOBILE_VISIBLE_ITEMS, 0);

  return (
    <div
      className={cn(
        'relative flex flex-col rounded-[0.8571rem] border bg-surface p-6 sm:p-8',
        plan.featured ? 'border-brand ring-1 ring-brand' : 'border-line',
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-ink">{plan.name}</h3>
        <span className={plan.badge.className}>{plan.badge.label}</span>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-[2.8571rem] font-semibold leading-none tracking-[-0.01em] text-heading">{plan.price}</span>
        <span className="text-sm text-ink-muted">{plan.period}</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">{plan.blurb}</p>

      <Button
        render={<Link href={cta.href} />}
        variant={plan.featured ? 'default' : 'outline'}
        size="lg"
        className="mt-6 w-full justify-center no-underline"
      >
        {cta.label} {plan.featured && <ArrowRight size={16} />}
      </Button>

      <div className="mt-6 flex-1 border-t border-line pt-6">
        <div className="mb-3 text-xs font-medium text-ink-muted">{plan.listLabel}:</div>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {plan.items.map((item, idx) => (
            <li
              key={item}
              className={cn(
                'flex items-start gap-2 text-sm text-ink',
                !expanded && idx >= MOBILE_VISIBLE_ITEMS && 'max-md:hidden',
              )}
            >
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-brand/10">
                <Check size={11} className="text-brand" strokeWidth={3} />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="mt-4 text-sm font-medium text-brand hover:text-brand-hover md:hidden"
          >
            {expanded ? 'Show less' : `Show all ${plan.items.length} features`}
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export default function HomePage() {
  const { user } = useAuth();
  const signedIn = !!user;
  const [scrolled, setScrolled] = useState(false);
  // Laptops/desktops (>= 1024px) get a regular, non-sticky header that scrolls away with the page.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const headerFloating = (scrolled && !isDesktop) || menuOpen;
  const [wordIndex, setWordIndex] = useState(0);
  const [wordPhase, setWordPhase] = useState<'idle' | 'exiting' | 'entering'>('idle');

  const [activeHref, setActiveHref] = useState<string | null>(null);
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  const navLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const progressRef = useRef<HTMLDivElement | null>(null);

  // Scroll state + reading-progress bar (progress is written straight to the DOM to avoid re-renders).
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 8);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // Scrollspy: highlight the nav link for the section currently in the middle of the viewport.
  useEffect(() => {
    const sections = navLinks
      .map(([, href]) => document.querySelector<HTMLElement>(href))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = `#${entry.target.id}`;
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        });
        const current = navLinks.map(([, href]) => href).find((href) => visible.has(href)) ?? null;
        setActiveHref(current);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Slide the glass highlight under the hovered link, falling back to the active section.
  const indicatorTarget = hoveredHref ?? activeHref;
  useLayoutEffect(() => {
    const el = indicatorTarget ? navLinkRefs.current[indicatorTarget] : null;
    setIndicator(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
  }, [indicatorTarget, headerFloating]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let exitTimer: number | undefined;
    let enterTimer: number | undefined;

    const interval = window.setInterval(() => {
      if (prefersReducedMotion) {
        setWordIndex((i) => (i + 1) % HERO_CYCLE_WORDS.length);
        return;
      }

      setWordPhase('exiting');
      exitTimer = window.setTimeout(() => {
        setWordIndex((i) => (i + 1) % HERO_CYCLE_WORDS.length);
        setWordPhase('entering');
        enterTimer = window.setTimeout(() => {
          setWordPhase('idle');
        }, 20);
      }, 220);
    }, 2000);

    return () => {
      window.clearInterval(interval);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
      if (enterTimer !== undefined) window.clearTimeout(enterTimer);
    };
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-page text-ink">

      {/* ── Navbar ── */}
      <header className="sticky top-0 z-[100] h-[5.1429rem] px-3 sm:h-[6rem] sm:px-4 lg:static">
        <nav
          className={cn(
            'tf-header-island relative mx-auto flex items-center justify-between gap-4',
            headerFloating
              ? 'is-floating mt-2.5 h-[4.1429rem] max-w-5xl rounded-[1.2857rem] pl-3 pr-2 sm:mt-3 sm:pl-4'
              : 'mt-0 h-full max-w-6xl rounded-none px-1 sm:px-2 lg:px-4',
          )}
        >
          <Link
            href="/"
            className="flex items-center rounded-full px-1 py-1 no-underline transition-opacity hover:opacity-85"
            title="Karyoflow home"
          >
            <Logo size={28} />
          </Link>

          <div
            className="tf-apple-glass-pill absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full p-1 md:flex"
            onMouseLeave={() => setHoveredHref(null)}
          >
            <span
              aria-hidden
              className="tf-nav-glider pointer-events-none absolute inset-y-1 rounded-full"
              style={{
                transform: `translateX(${indicator?.left ?? 0}px)`,
                width: indicator?.width ?? 0,
                opacity: indicator ? 1 : 0,
              }}
            />
            {navLinks.map(([label, href]) => (
              <a
                key={href}
                href={href}
                ref={(el) => {
                  navLinkRefs.current[href] = el;
                }}
                onMouseEnter={() => setHoveredHref(href)}
                onFocus={() => setHoveredHref(href)}
                onBlur={() => setHoveredHref(null)}
                aria-current={activeHref === href ? 'location' : undefined}
                className={cn(
                  'relative z-10 rounded-full px-4 py-1.5 text-[1rem] font-medium no-underline transition-colors duration-200',
                  indicatorTarget === href ? 'text-ink dark:text-white' : 'text-ink-muted hover:text-ink dark:hover:text-white',
                )}
              >
                {label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            {signedIn ? (
              <Button
                render={<Link href="/dashboard" />}
                className="hidden h-auto justify-center px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline sm:inline-flex"
              >
                Go to dashboard <ArrowRight size={16} />
              </Button>
            ) : (
              <>
                <Button
                  render={<Link href="/login" />}
                  variant="outline"
                  className="hidden h-auto justify-center px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline sm:inline-flex"
                >
                  Sign in
                </Button>
                <Button
                  render={<Link href="/signup" />}
                  className="hidden h-auto justify-center px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline sm:inline-flex"
                >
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

          <div aria-hidden className="tf-header-progress-track pointer-events-none absolute inset-x-5 bottom-0 h-[2px] overflow-hidden rounded-full">
            <div ref={progressRef} className="tf-header-progress h-full w-full origin-left rounded-full" style={{ transform: 'scaleX(0)' }} />
          </div>
        </nav>
      </header>

      {/* Mobile menu */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="top" className="tf-apple-glass-header-scrolled gap-0 border-b px-4 pb-6 sm:px-6" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {/* The sheet sits above the sticky header, so it repeats the logo and a close button */}
          <div className="mb-2 flex items-center justify-between py-4">
            <Link href="/" onClick={() => setMenuOpen(false)} className="flex items-center no-underline" title="Karyoflow home">
              <Logo size={28} />
            </Link>
            <Button variant="ghost" size="icon" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <X size={20} />
            </Button>
          </div>
          <div className="flex flex-col">
            {navLinks.map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="border-b border-line py-3 text-[1rem] font-medium text-ink no-underline"
              >
                {label}
              </a>
            ))}
          </div>
          <div className="mt-6 grid gap-3">
            {signedIn ? (
              <Button render={<Link href="/dashboard" />} size="lg" className="h-auto w-full justify-center px-[1.4286rem] py-[0.7857rem] text-[1rem] no-underline">
                Go to dashboard <ArrowRight size={16} />
              </Button>
            ) : (
              <>
                <Button render={<Link href="/signup" />} size="lg" className="h-auto w-full justify-center px-[1.4286rem] py-[0.7857rem] text-[1rem] no-underline">
                  Start for free <ArrowRight size={16} />
                </Button>
                <Button render={<Link href="/login" />} variant="outline" size="lg" className="h-auto w-full justify-center px-[1.4286rem] py-[0.7857rem] text-[1rem] no-underline">
                  Sign in
                </Button>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* div with role=main: the app-shell `main` padding rules in globals.css would inset these full-bleed bands */}
      <div role="main">
        {/* ── Hero ── */}
        <section className="relative">
          <div className="mx-auto max-w-6xl px-4 pb-14 pt-8 text-center sm:px-6 sm:pb-18 sm:pt-12 lg:px-8">
            <div className="animate-slide-up">
              <h1 className="mx-auto max-w-3xl text-[clamp(2.2857rem,6vw,3.7143rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-heading" style={{ color: "var(--color-heading)" }}>
                Where teams turn{' '}
                <span
                  aria-live="polite"
                  className="-mx-[0.12em] -my-[0.08em] inline-grid overflow-hidden px-[0.12em] py-[0.08em] align-baseline text-brand"
                >
                  {HERO_CYCLE_WORDS.map((word) => (
                    <span
                      key={`measure-${word}`}
                      aria-hidden="true"
                      className="pointer-events-none invisible col-start-1 row-start-1 select-none whitespace-nowrap"
                    >
                      {word}
                    </span>
                  ))}
                  <span
                    className="col-start-1 row-start-1 inline-block justify-self-center whitespace-nowrap will-change-transform sm:justify-self-start"
                    style={{
                      transform:
                        wordPhase === 'exiting'
                          ? 'translateY(-75%)'
                          : wordPhase === 'entering'
                            ? 'translateY(75%)'
                            : 'translateY(0)',
                      opacity: wordPhase === 'idle' ? 1 : 0,
                      filter: wordPhase === 'idle' ? 'blur(0px)' : 'blur(3px)',
                      transition:
                        wordPhase === 'entering'
                          ? 'none'
                          : wordPhase === 'exiting'
                            ? 'transform 220ms cubic-bezier(0.4, 0, 1, 1), opacity 200ms ease-in, filter 200ms ease-in'
                            : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease-out, filter 300ms ease-out',
                    }}
                  >
                    {HERO_CYCLE_WORDS[wordIndex]}
                  </span>
                </span>{' '}
                into execution
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                Projects, tasks, meetings and attendance in one fast, focused workspace, so everyone knows what to do next.
              </p>
              <div className="mt-7 flex flex-row flex-wrap items-center justify-center gap-2.5 sm:mt-8 sm:gap-3">
                <Button render={<Link href={signedIn ? '/dashboard' : '/signup'} />} className="h-auto justify-center px-4 py-2 text-[0.9286rem] no-underline sm:px-[1.4286rem] sm:py-[0.7143rem] sm:text-[1rem]">
                  {signedIn ? 'Go to dashboard' : 'Start for free'} <ArrowRight size={16} />
                </Button>
                <Button render={<a href="#features" />} variant="outline" className="h-auto justify-center px-4 py-2 text-[0.9286rem] no-underline sm:px-[1.4286rem] sm:py-[0.7143rem] sm:text-[1rem]">
                  See features
                </Button>
              </div>
              <p className="mt-4 text-xs text-ink-muted">14-day free trial · No credit card required</p>
            </div>
          </div>

          {/* Product preview over a navy band */}
          <div className="relative">
            <div className="absolute inset-x-0 bottom-0 top-1/2 bg-navy" />
            <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
              <ProductPreview />
            </div>
          </div>
        </section>

        {/* ── Trust strip (navy) ── */}
        <section className="bg-navy">
          <ul className="mx-auto grid max-w-5xl list-none grid-cols-2 gap-x-4 gap-y-4 px-4 py-10 sm:px-6 lg:grid-cols-4 lg:px-8">
            {trustPoints.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-sm text-slate-200 sm:justify-center">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon size={16} className="text-white" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </section>

        {/* ── Features ── */}
        <section id="features" className="scroll-mt-16 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Features"
              title="Everything your team needs, in one place"
              desc="From the first task to the weekly sync, Karyoflow keeps work, people and time connected."
            />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              {features.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex gap-4 rounded-[0.8571rem] border border-line bg-surface p-5 sm:flex-col sm:gap-0 sm:p-6">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 sm:mb-4">
                    <Icon size={20} className="text-brand" />
                  </span>
                  <div>
                    <h3 className="mb-1.5 text-base font-semibold text-ink">{title}</h3>
                    <p className="text-sm leading-relaxed text-ink-muted">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section id="how-it-works" className="scroll-mt-16 border-y border-line bg-surface px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-5xl">
            <SectionHeading eyebrow="How it works" title="Up and running in three steps" />
            <ol className="relative m-0 grid list-none gap-8 p-0 md:grid-cols-3 md:gap-6">
              {/* connector line: vertical on mobile, horizontal on desktop */}
              <span aria-hidden="true" className="absolute bottom-4 left-5 top-4 w-px bg-line md:bottom-auto md:left-[16.66%] md:right-[16.66%] md:top-5 md:h-px md:w-auto" />
              {steps.map(({ title, desc }, i) => (
                <li key={title} className="relative flex gap-4 md:flex-col md:items-center md:gap-0 md:text-center">
                  <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-sm font-semibold text-brand md:mb-5">
                    {i + 1}
                  </span>
                  <div className="pt-2 md:pt-0">
                    <h3 className="mb-1.5 text-base font-semibold text-ink">{title}</h3>
                    <p className="text-sm leading-relaxed text-ink-muted md:mx-auto md:max-w-[18.5714rem]">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Pricing ── */}
        <section id="pricing" className="scroll-mt-16 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Pricing"
              title="Simple plans for ambitious teams"
              desc="Every plan starts with a 14-day free trial. Pay with UPI, cards or netbanking via Razorpay."
            />
            <div className="mx-auto grid max-w-xl items-stretch gap-4 lg:max-w-none lg:grid-cols-3 lg:gap-6">
              {plans.map((plan) => <PlanCard key={plan.name} plan={plan} signedIn={signedIn} />)}
            </div>

            <div className="mt-8 flex flex-col items-start gap-3 rounded-[0.8571rem] border border-line bg-surface px-5 py-4 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-8">
              <span className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-brand" />
                Secure checkout by <strong className="font-semibold text-ink">Razorpay</strong>
              </span>
              <span className="flex items-center gap-2">
                <CreditCard size={16} className="text-brand" />
                UPI, credit/debit cards, netbanking
              </span>
              <span className="flex items-center gap-2">
                <Users size={16} className="text-brand" />
                Invited team members are <strong className="font-semibold text-ink">100% free</strong>
              </span>
            </div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section className="px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-[0.8571rem] bg-navy px-6 py-10 sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-[clamp(1.5714rem,3vw,2rem)] font-semibold leading-tight text-white" style={{ color: "#FFFFFF" }}>Ready to bring clarity to your team?</h2>
              <p className="mt-2 text-base text-slate-300">Start today. No credit card required.</p>
            </div>
            <Button
              render={<Link href={signedIn ? '/dashboard' : '/signup'} />}
              variant="outline"
              size="lg"
              className="w-full justify-center border-white bg-white px-6 text-navy no-underline hover:bg-slate-100 sm:w-auto"
            >
              {signedIn ? 'Go to dashboard' : 'Create free account'} <ArrowRight size={16} />
            </Button>
          </div>
        </section>
      </div>

      {/* ── Footer: frosted glass panel with a glass wordmark ── */}
      <footer className="tf-footer relative isolate overflow-hidden px-3 pb-3 pt-16 sm:px-5 sm:pb-5 sm:pt-24">
        <div className="tf-glass-panel relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] sm:rounded-[2.5714rem]">
          <div className="relative grid gap-6 p-5 sm:p-8 lg:grid-cols-[1fr_1.6fr] lg:gap-10 lg:p-10">
            <div className="flex flex-col justify-between gap-6">
              <div>
                <Link href="/" className="inline-flex items-center no-underline" title="Karyoflow home">
                  <Logo size={26} />
                </Link>
                <p className="mt-4 max-w-xs text-[1.5714rem] font-medium leading-snug tracking-[-0.01em] text-heading" style={{ color: 'var(--color-heading)' }}>
                  Co-operative CRM and project management for teams that ship.
                </p>
              </div>
            </div>

            <div className="tf-glass-card grid grid-cols-2 gap-6 rounded-[1.5714rem] p-5 sm:p-6">
              <div>
                <div className="mb-3 text-xs font-medium text-ink-muted">Product</div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {navLinks.map(([label, href]) => (
                    <li key={href}><a href={href} className="text-sm text-ink no-underline hover:text-brand">{label}</a></li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-3 text-xs font-medium text-ink-muted">Account</div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {([['Sign in', '/login'], ['Sign up', '/signup'], ['Dashboard', '/dashboard']] as const).map(([label, href]) => (
                    <li key={href}><Link href={href} className="text-sm text-ink no-underline hover:text-brand">{label}</Link></li>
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
    </div>
  );
}
