'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import Logo from '@/components/brand/Logo';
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

/** Number of plan items shown on small screens before "Show all". */
const MOBILE_VISIBLE_ITEMS = 5;

/* ───────────────────────── Small pieces ───────────────────────── */

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-sm font-medium text-brand">{children}</p>;
}

function SectionHeading({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-[clamp(24px,3vw,32px)] font-semibold leading-tight tracking-[-0.01em] text-heading" style={{ color: "var(--color-heading)" }}>{title}</h2>
      {desc && <p className="mt-3 text-base leading-relaxed text-ink-muted">{desc}</p>}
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
    <div aria-hidden="true" className="overflow-hidden rounded-[12px] border border-line bg-surface shadow-[0_4px_16px_rgba(15,23,42,0.08)]">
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
              <div key={s.label} className="rounded-[12px] border border-line bg-surface p-3 sm:p-4">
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
                    <div key={card.title} className={cn('rounded-[12px] border border-line bg-surface p-3', i > 0 && 'hidden sm:block')}>
                      <div className="mb-2 text-sm font-medium text-ink">{card.title}</div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', PRIORITY_STYLES[card.priority])}>{card.priority}</span>
                        <span className="flex size-6 items-center justify-center rounded-full bg-navy text-[10px] font-semibold text-white">{card.who}</span>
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
        'relative flex flex-col rounded-[12px] border bg-surface p-6 sm:p-8',
        plan.featured ? 'border-brand ring-1 ring-brand' : 'border-line',
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-ink">{plan.name}</h3>
        <span className={plan.badge.className}>{plan.badge.label}</span>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-[40px] font-semibold leading-none tracking-[-0.01em] text-heading">{plan.price}</span>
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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-page text-ink">

      {/* ── Navbar ── */}
      <header
        className={cn(
          'sticky top-0 z-[100] border-b transition-colors duration-200',
          scrolled || menuOpen ? 'border-line bg-surface' : 'border-transparent bg-page',
        )}
      >
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center no-underline hover:opacity-85" title="Karyoflow home">
            <Logo size={28} />
          </Link>

          <div className="hidden items-center gap-8 md:flex">
            {navLinks.map(([label, href]) => (
              <a key={href} href={href} className="text-sm font-medium text-ink-muted no-underline transition-colors hover:text-ink">
                {label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {signedIn ? (
              <Button render={<Link href="/dashboard" />} variant="outline" className="hidden no-underline sm:inline-flex">
                Go to dashboard <ArrowRight size={14} />
              </Button>
            ) : (
              <>
                <Button render={<Link href="/login" />} variant="ghost" className="hidden no-underline sm:inline-flex">Sign in</Button>
                <Button render={<Link href="/signup" />} variant="outline" className="hidden no-underline sm:inline-flex">Get started</Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </Button>
          </div>
        </nav>
      </header>

      {/* Mobile menu */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="top" className="gap-0 border-b border-line bg-surface px-4 pb-6 sm:px-6" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {/* The sheet sits above the sticky header, so it repeats the logo and a close button */}
          <div className="mb-2 flex h-16 items-center justify-between">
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
                className="border-b border-line py-3 text-base font-medium text-ink no-underline"
              >
                {label}
              </a>
            ))}
          </div>
          <div className="mt-6 grid gap-3">
            {signedIn ? (
              <Button render={<Link href="/dashboard" />} size="lg" className="w-full justify-center no-underline">
                Go to dashboard <ArrowRight size={16} />
              </Button>
            ) : (
              <>
                <Button render={<Link href="/signup" />} size="lg" className="w-full justify-center no-underline">
                  Start for free <ArrowRight size={16} />
                </Button>
                <Button render={<Link href="/login" />} variant="outline" size="lg" className="w-full justify-center no-underline">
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
          <div className="mx-auto max-w-6xl px-4 pb-10 pt-12 text-center sm:px-6 sm:pt-20 lg:px-8">
            <div className="animate-slide-up">
              <span className="badge badge-info mb-6">Co-operative CRM & project management</span>
              <h1 className="mx-auto max-w-3xl text-[clamp(32px,6vw,52px)] font-semibold leading-[1.1] tracking-[-0.02em] text-heading" style={{ color: "var(--color-heading)" }}>
                Where teams turn <span className="text-brand">chaos</span> into execution
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                Projects, tasks, meetings and attendance in one fast, focused workspace, so everyone knows what to do next.
              </p>
              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Button render={<Link href={signedIn ? '/dashboard' : '/signup'} />} size="lg" className="justify-center px-6 no-underline">
                  {signedIn ? 'Go to dashboard' : 'Start for free'} <ArrowRight size={16} />
                </Button>
                <Button render={<a href="#features" />} variant="outline" size="lg" className="justify-center px-6 no-underline">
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
                <div key={title} className="flex gap-4 rounded-[12px] border border-line bg-surface p-5 sm:flex-col sm:gap-0 sm:p-6">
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
                    <p className="text-sm leading-relaxed text-ink-muted md:mx-auto md:max-w-[260px]">{desc}</p>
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

            <div className="mt-8 flex flex-col items-start gap-3 rounded-[12px] border border-line bg-surface px-5 py-4 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-8">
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
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-[12px] bg-navy px-6 py-10 sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-[clamp(22px,3vw,28px)] font-semibold leading-tight text-white" style={{ color: "#FFFFFF" }}>Ready to bring clarity to your team?</h2>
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

      {/* ── Footer ── */}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1.5fr_1fr_1fr] sm:px-6 lg:px-8">
          <div>
            <Link href="/" className="inline-flex items-center no-underline" title="Karyoflow home">
              <Logo size={24} />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-muted">
              Co-operative CRM and project management for teams that ship.
            </p>
          </div>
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
        <div className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-5 text-xs text-ink-muted sm:px-6 lg:px-8">
            © {new Date().getFullYear()} Karyoflow · karyoflow.kumardevashish.in ·
          </div>
        </div>
      </footer>
    </div>
  );
}
