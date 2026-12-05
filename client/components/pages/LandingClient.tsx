'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import Logo, { LogoMark } from '@/components/brand/Logo';
import { CheckCircle2, Users, BarChart3, ArrowRight, Layers, Shield, Clock, LucideIcon, Check, Sparkles, CreditCard } from 'lucide-react';

interface Feature { icon: LucideIcon; title: string; desc: string }

const features: Feature[] = [
  { icon: Layers,       title: 'Kanban Boards',    desc: 'Visual task boards with To Do, In Progress, and Done columns. Drag-and-drop clarity at a glance.' },
  { icon: Users,        title: 'Team Roles',       desc: 'Admins manage everything. Members update their own tasks. Role-based access keeps projects clean.' },
  { icon: BarChart3,    title: 'Live Dashboard',   desc: 'Real-time stats on task completion, overdue items, and workload per team member.' },
  { icon: Shield,       title: 'Secure Auth',      desc: 'JWT-based authentication with encrypted passwords. Your data stays yours.' },
  { icon: Clock,        title: 'Due Date Tracking',desc: 'Never miss a deadline. Overdue tasks are surfaced automatically across all views.' },
  { icon: CheckCircle2, title: 'Priority Levels',  desc: 'Low, medium, high, or urgent — color-coded priorities so teams always know what matters most.' },
];

const stats: Array<{ value: string; label: string }> = [
  { value: '3', label: 'Task Statuses' },
  { value: '4', label: 'Priority Levels' },
  { value: '2', label: 'Role Types' },
  { value: '∞', label: 'Projects' },
];

const steps = [
  { step: '01', title: 'Create a project', desc: 'You become the Admin. Set a name, color, and description.' },
  { step: '02', title: 'Invite your team', desc: 'Add members by email. Assign Admin or Member roles.' },
  { step: '03', title: 'Ship tasks',       desc: 'Create tasks, set priorities, assign people, track progress.' },
];

export default function HomePage() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const eyebrow: CSSProperties = { fontSize:14, fontWeight:500, color:'var(--color-primary)', marginBottom:12 };
  const sectionTitle: CSSProperties = { fontSize:'clamp(24px, 3vw, 32px)', fontWeight:600, color:'var(--color-navy)', letterSpacing:'-0.01em', lineHeight:1.25 };
  const card: CSSProperties = { background:'var(--color-surface)', border:'1px solid var(--color-border)', borderRadius:12, boxShadow:'var(--shadow-card)' };
  const planCard: CSSProperties = { ...card, padding:32, display:'flex', flexDirection:'column', position:'relative' };
  const planName: CSSProperties = { fontSize:16, fontWeight:600, color:'var(--color-text)' };
  const planPrice: CSSProperties = { fontSize:40, fontWeight:600, color:'var(--color-navy)', letterSpacing:'-0.01em', lineHeight:1.1 };
  const planListLabel: CSSProperties = { fontSize:12, fontWeight:500, color:'var(--color-text-muted)', marginBottom:12 };
  const checkDot: CSSProperties = { width:16, height:16, borderRadius:'50%', background:'var(--color-primary-soft)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 };

  return (
    <div style={{ minHeight:'100vh', position: 'relative', overflowX:'hidden', background:'var(--color-bg)' }}>

      {/* ── Navbar ── */}
      <nav className="tf-landing-nav" style={{
        position:'fixed', top:0, left:0, right:0, zIndex:100,
        padding:'0 48px', height:64, display:'flex', alignItems:'center', justifyContent:'space-between',
        background: scrolled ? 'var(--color-surface)' : 'transparent',
        borderBottom: scrolled ? '1px solid var(--color-border)' : '1px solid transparent',
        transition:'background-color 0.2s ease, border-color 0.2s ease',
      }}>
        <Link href="/" className="no-underline hover:opacity-85" style={{ display:'flex', alignItems:'center' }} title="Karyoflow Home">
          <Logo size={28} />
        </Link>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          <a href="#features" className="tf-hide-mobile no-underline text-ink-muted hover:text-ink" style={{ fontSize:14, fontWeight:500, transition:'color 0.15s' }}>
            Features
          </a>
          <a href="#pricing" className="tf-hide-mobile no-underline text-ink-muted hover:text-ink" style={{ fontSize:14, fontWeight:500, transition:'color 0.15s' }}>
            Pricing
          </a>
          {user ? (
            <Button render={<Link href="/dashboard" />} variant="outline" className="no-underline">Go to Dashboard <ArrowRight size={14} /></Button>
          ) : (
            <>
              <Button render={<Link href="/login" />} variant="ghost" className="no-underline">Sign In</Button>
              <Button render={<Link href="/signup" />} variant="outline" className="no-underline">Get Started</Button>
            </>
          )}
        </div>
      </nav>

      {/* ── Hero ── */}
      <section style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'160px 24px 96px', textAlign:'center', position:'relative' }}>
        <div className="animate-slide-up" style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
          <div className="badge badge-info" style={{ marginBottom:24 }}>
            Introducing Karyoflow 2.0
          </div>

          <h1 style={{ fontSize:'clamp(32px, 5vw, 48px)', fontWeight:600, color:'var(--color-navy)', lineHeight:1.15, marginBottom:24, maxWidth:760, letterSpacing:'-0.02em' }}>
            Where teams turn{' '}
            <span style={{ color:'var(--color-primary)' }}>chaos</span>{' '}
            into execution
          </h1>

          <p style={{ fontSize:16, color:'var(--color-text-muted)', maxWidth:560, margin:'0 auto 32px', lineHeight:1.6, fontWeight:400 }}>
            Manage projects, assign tasks, and track progress — all in one breathtakingly fast, focused workspace built for modern teams.
          </p>

          <div style={{ display:'flex', gap:12, justifyContent:'center', flexWrap:'wrap' }}>
            <Button render={<Link href="/signup" />} size="lg" className="no-underline px-6">
              Start for free <ArrowRight size={16} />
            </Button>
            <Button render={<Link href="/login" />} variant="outline" size="lg" className="no-underline px-6">Sign in →</Button>
          </div>
        </div>
      </section>

      {/* ── Stats bar ── */}
      <section className="tf-landing-section" style={{ borderTop:'1px solid var(--color-border)', borderBottom:'1px solid var(--color-border)', padding:'32px 48px', background:'var(--color-surface)' }}>
        <div className="tf-landing-stats" style={{ maxWidth:1000, margin:'0 auto', gap: 16 }}>
          {stats.map(({ value, label }) => (
            <div key={label} className="tf-landing-stat" style={{ textAlign:'center', padding:'8px 0' }}>
              <div style={{ fontSize:32, fontWeight:600, color:'var(--color-navy)', lineHeight:1, marginBottom:8 }}>{value}</div>
              <div style={{ fontSize:14, color:'var(--color-text-muted)' }}>{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Dashboard mockup ── */}
      <section style={{ padding:'96px 48px', maxWidth:1200, margin:'0 auto' }}>
        <div style={{ textAlign:'center', marginBottom:48 }}>
          <p style={eyebrow}>The Interface</p>
          <h2 style={sectionTitle}>Immersive focus.</h2>
        </div>

        <div style={{ ...card, overflow:'hidden', padding:0, boxShadow:'var(--shadow-popover)' }}>
          {/* Window chrome */}
          <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--color-border)', display:'flex', alignItems:'center', gap:8, background:'var(--color-surface)' }}>
            {(['a','b','c'] as const).map((c) => (
              <div key={c} style={{ width:12, height:12, borderRadius:'50%', background:'#CBD5E1' }} />
            ))}
            <div style={{ flex:1, margin:'0 16px', background:'var(--color-bg)', borderRadius:8, height:28, display:'flex', alignItems:'center', paddingLeft:16, border:'1px solid var(--color-border)' }}>
              <span style={{ fontSize:12, color:'var(--color-text-muted)' }}>karyoflow.com/dashboard</span>
            </div>
          </div>

          <div style={{ display:'flex', background:'var(--color-bg)' }}>
            {/* Fake sidebar */}
            <div className="tf-landing-mockup-sidebar" style={{ padding:'24px 16px', background:'var(--color-navy)' }}>
              <div style={{ display:'flex', alignItems:'center', padding:'8px 12px', marginBottom:24 }}>
                <Logo size={24} tone="dark" />
              </div>
              {(['Dashboard', 'Projects', 'My Tasks', 'Settings'] as const).map((label, i) => (
                <div key={label} style={{ padding:'8px 12px', borderRadius:8, marginBottom:4, background: i===0 ? 'rgba(255,255,255,0.10)' : 'transparent', display:'flex', alignItems:'center' }}>
                  <span style={{ fontSize:14, fontWeight: i===0 ? 500:400, color: i===0 ? '#FFFFFF' : 'rgba(255,255,255,0.7)' }}>{label}</span>
                </div>
              ))}
            </div>

            {/* Fake content */}
            <div style={{ flex:1, padding:32 }}>
              <div style={{ marginBottom:24 }}>
                <div style={{ height:12, width:100, background:'var(--color-border)', borderRadius:4, marginBottom:12 }} />
                <div style={{ height:24, width:240, background:'#CBD5E1', borderRadius:4 }} />
              </div>
              <div className="tf-grid-4" style={{ marginBottom:32 }}>
                {[24,18,4,2].map((n, i) => (
                  <div key={i} className="tf-stat">
                    <div style={{ height:8, width:60, background:'var(--color-border)', borderRadius:4, marginBottom:16 }} />
                    <div style={{ fontSize:24, fontWeight:600, color: i===3 ? 'var(--color-danger)' : 'var(--color-text)', lineHeight:1 }}>{n}</div>
                  </div>
                ))}
              </div>
              <div className="tf-grid-3">
                {([['To Do',['Design mockups','Write tests'],'#94A3B8'],['In Progress',['API integration','Auth flow'],'var(--color-primary)'],['Done',['DB schema'],'var(--color-success)']] as Array<[string, string[], string]>).map(([col, items, color]) => (
                  <div key={col}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:16 }}>
                      <div style={{ width:8, height:8, borderRadius:'50%', background:color }} />
                      <span style={{ fontSize:12, fontWeight:500, color:'var(--color-text-muted)' }}>{col}</span>
                    </div>
                    {items.map((item) => (
                      <div key={item} style={{ ...card, padding:'12px 16px', marginBottom:12 }}>
                        <div style={{ height:8, width:'70%', background:'var(--color-border)', borderRadius:4, marginBottom:12 }} />
                        <div style={{ fontSize:14, color:'var(--color-text)' }}>{item}</div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" style={{ padding:'48px 48px 96px', maxWidth:1200, margin:'0 auto', position:'relative' }}>
        <div style={{ textAlign:'center', marginBottom:48 }}>
          <p style={eyebrow}>Powerful Features</p>
          <h2 style={sectionTitle}>Crafted for perfection.</h2>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap:24 }}>
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card" style={{ padding:24, cursor:'default' }}>
              <div style={{ width:32, height:32, borderRadius:8, background:'var(--color-primary-soft)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16 }}>
                <Icon size={16} color="var(--color-primary)" />
              </div>
              <h3 style={{ fontSize:16, fontWeight:600, color:'var(--color-text)', marginBottom:8 }}>{title}</h3>
              <p style={{ fontSize:14, color:'var(--color-text-muted)', lineHeight:1.6 }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Pricing & Subscription Plans ── */}
      <section id="pricing" style={{ padding:'48px 24px 96px', maxWidth:1200, margin:'0 auto', position:'relative' }}>
        <div style={{ textAlign:'center', marginBottom:48 }}>
          <div className="badge badge-info" style={{ marginBottom:16 }}>
            <Sparkles size={12} />
            Transparent Pricing
          </div>
          <h2 style={{ ...sectionTitle, marginBottom:12 }}>
            Simple plans for ambitious teams.
          </h2>
          <p style={{ fontSize:16, color:'var(--color-text-muted)', maxWidth:580, margin:'0 auto', lineHeight:1.6 }}>
            Every plan includes our 14-day free trial. Instant setup with Razorpay — UPI, Cards, and Netbanking supported.
          </p>
        </div>

        {/* 3 Tier Cards Grid */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap:24, alignItems:'stretch' }}>

          {/* Card 1: 14-Day Free Trial */}
          <div style={planCard}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <span style={planName}>
                Starter
              </span>
              <span className="badge badge-neutral">
                14-Day Free
              </span>
            </div>

            <div style={{ marginBottom:24 }}>
              <div style={{ display:'flex', alignItems:'baseline', gap:8 }}>
                <span style={planPrice}>₹0</span>
                <span style={{ fontSize:14, color:'var(--color-text-muted)' }}>/ 14 days</span>
              </div>
              <p style={{ fontSize:14, color:'var(--color-text-muted)', marginTop:8, lineHeight:1.5 }}>
                Full access to test drive Karyoflow with your core team. No credit card required.
              </p>
            </div>

            <div style={{ borderTop:'1px solid var(--color-border)', paddingTop:24, marginBottom:32, flex:1 }}>
              <div style={planListLabel}>
                Included in trial:
              </div>
              <ul style={{ listStyle:'none', padding:0, margin:0, display:'flex', flexDirection:'column', gap:12 }}>
                {[
                  '14 Days Full Workspace Access',
                  'Up to 3 Active Projects',
                  'Up to 5 Team Members',
                  'Kanban Boards & Due Dates',
                  'Team Attendance Clock-In/Out',
                  'Video Meetings (MiroTalk & Jitsi)',
                  'No Credit Card Required',
                ].map((item, idx) => (
                  <li key={idx} style={{ display:'flex', alignItems:'center', gap:8, fontSize:14, color:'var(--color-text)' }}>
                    <div style={checkDot}>
                      <Check size={12} color="var(--color-primary)" />
                    </div>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Button render={<Link href={user ? '/dashboard' : '/signup'} />} variant="outline" size="lg" className="w-full justify-center no-underline">
              {user ? 'Go to Dashboard' : 'Start 14-Day Free Trial'}
            </Button>
          </div>

          {/* Card 2: Standard Plan (2,000 / mo) */}
          <div style={{ ...planCard, border:'1px solid var(--color-primary)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <span style={planName}>
                Standard Tier
              </span>
              <span className="badge badge-info">
                Most Popular
              </span>
            </div>

            <div style={{ marginBottom:24 }}>
              <div style={{ display:'flex', alignItems:'baseline', gap:8 }}>
                <span style={planPrice}>₹2,000</span>
                <span style={{ fontSize:14, color:'var(--color-text-muted)' }}>/ month</span>
              </div>
              <p style={{ fontSize:14, color:'var(--color-text-muted)', marginTop:8, lineHeight:1.5 }}>
                Ideal for growing teams needing full project tracking, subtasks, custom taglines & video meetings.
              </p>
            </div>

            <div style={{ borderTop:'1px solid var(--color-border)', paddingTop:24, marginBottom:32, flex:1 }}>
              <div style={planListLabel}>
                Everything in Starter, plus:
              </div>
              <ul style={{ listStyle:'none', padding:0, margin:0, display:'flex', flexDirection:'column', gap:12 }}>
                {[
                  'Up to 15 Active Projects',
                  'Up to 25 Team Members',
                  'Drag-and-Drop Kanban Boards',
                  'Subtask Checklists & Progress Bar',
                  'Project Custom Taglines with DB sync',
                  'Video Meetings (HD WebRTC & Jitsi)',
                  'Shift & Attendance Clock-In/Out logs',
                  'CSV Task & Shift Exports',
                  'Priority Email Support',
                ].map((item, idx) => (
                  <li key={idx} style={{ display:'flex', alignItems:'center', gap:8, fontSize:14, color:'var(--color-text)' }}>
                    <div style={checkDot}>
                      <Check size={12} color="var(--color-primary)" />
                    </div>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Button render={<Link href={user ? '/billing' : '/signup'} />} size="lg" className="w-full justify-center no-underline">
              {user ? 'Upgrade to Standard' : 'Get Started with Standard'} <ArrowRight size={16} />
            </Button>
          </div>

          {/* Card 3: Pro Plan (3,000 / mo) */}
          <div style={planCard}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <span style={planName}>
                Pro / Enterprise
              </span>
              <span className="badge badge-success">
                ★ Best Value
              </span>
            </div>

            <div style={{ marginBottom:24 }}>
              <div style={{ display:'flex', alignItems:'baseline', gap:8 }}>
                <span style={planPrice}>₹3,000</span>
                <span style={{ fontSize:14, color:'var(--color-text-muted)' }}>/ month</span>
              </div>
              <p style={{ fontSize:14, color:'var(--color-text-muted)', marginTop:8, lineHeight:1.5 }}>
                For high-velocity organizations requiring unlimited capacity, multi-member tasks & VIP support.
              </p>
            </div>

            <div style={{ borderTop:'1px solid var(--color-border)', paddingTop:24, marginBottom:32, flex:1 }}>
              <div style={planListLabel}>
                Everything in Standard, plus:
              </div>
              <ul style={{ listStyle:'none', padding:0, margin:0, display:'flex', flexDirection:'column', gap:12 }}>
                {[
                  'Unlimited Active Projects (No Limits)',
                  'Unlimited Team Members & Collaborators',
                  'Multi-Member Task Assignment & Co-owners',
                  '14-Hour Shift Cap & Real-time Attendance',
                  'Meeting Agendas & Jitsi Conference Sync',
                  'Subtask Progress Tracking & Instant Analytics',
                  'Cloudinary AI Face-Crop Avatars',
                  'Priority 24/7 VIP Customer Support',
                  'Early Access to Upcoming Features & APIs',
                ].map((item, idx) => (
                  <li key={idx} style={{ display:'flex', alignItems:'center', gap:8, fontSize:14, color:'var(--color-text)' }}>
                    <div style={checkDot}>
                      <Check size={12} color="var(--color-primary)" />
                    </div>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Button
              render={<Link href={user ? '/billing' : '/signup'} />}
              variant="outline"
              size="lg"
              className="w-full justify-center no-underline"
            >
              {user ? 'Upgrade to Pro' : 'Get Started with Pro'} <ArrowRight size={16} />
            </Button>
          </div>

        </div>

        {/* Razorpay Trust Badge & Coverage Note */}
        <div style={{
          ...card,
          marginTop:32,
          padding:'16px 24px',
          display:'flex',
          alignItems:'center',
          justifyContent:'center',
          flexWrap:'wrap',
          gap:24,
          textAlign:'center',
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:14, color:'var(--color-text-muted)' }}>
            <Shield size={16} color="var(--color-primary)" />
            <span>Secure Checkout powered by <strong style={{ fontWeight:600, color:'var(--color-text)' }}>Razorpay</strong></span>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:14, color:'var(--color-text-muted)' }}>
            <CreditCard size={16} color="var(--color-primary)" />
            <span>UPI, Credit/Debit Cards, Netbanking</span>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:14, color:'var(--color-text-muted)' }}>
            <Users size={16} color="var(--color-primary)" />
            <span>Invited team members are <strong style={{ fontWeight:600, color:'var(--color-text)' }}>100% free</strong></span>
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="tf-landing-section" style={{ padding:'96px 48px', position:'relative', background:'var(--color-surface)', borderTop:'1px solid var(--color-border)', borderBottom:'1px solid var(--color-border)' }}>
        <div style={{ maxWidth:1000, margin:'0 auto' }}>
          <div style={{ textAlign:'center', marginBottom:48 }}>
            <p style={eyebrow}>Workflow</p>
            <h2 style={sectionTitle}>Three steps to clarity.</h2>
          </div>
          <div className="tf-grid-3" style={{ gap:32 }}>
            {steps.map(({ step, title, desc }, i) => (
              <div key={step} style={{ padding:'16px', position:'relative' }}>
                {i < 2 && <div className="tf-hide-mobile" style={{ position:'absolute', top:32, right:-16, width:32, height:1, background:'var(--color-border)' }} />}
                <div style={{ width:32, height:32, borderRadius:8, background:'var(--color-primary-soft)', color:'var(--color-primary)', fontSize:14, fontWeight:600, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16, userSelect:'none' }}>{step}</div>
                <h3 style={{ fontSize:16, fontWeight:600, color:'var(--color-text)', marginBottom:8 }}>{title}</h3>
                <p style={{ fontSize:14, color:'var(--color-text-muted)', lineHeight:1.6 }}>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section style={{ padding:'96px 24px', textAlign:'center', position:'relative' }}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
          <LogoMark size={40} className="mb-6" />
          <h2 style={{ ...sectionTitle, maxWidth:700, margin:'0 auto 12px' }}>
            Ready to experience clarity?
          </h2>
          <p style={{ color:'var(--color-text-muted)', fontSize:16, marginBottom:32 }}>Start today. No credit card required.</p>
          <Button render={<Link href="/signup" />} size="lg" className="no-underline px-6">
            Create free account <ArrowRight size={16} />
          </Button>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="tf-landing-nav" style={{ borderTop:'1px solid var(--color-border)', padding:'32px 48px', display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:16, background:'var(--color-surface)' }}>
        <Link href="/" className="no-underline" style={{ display:'flex', alignItems:'center' }} title="Karyoflow Home">
          <Logo size={24} />
        </Link>
        <div style={{ display:'flex', gap:32, flexWrap:'wrap' }}>
          {([['Features', '#features'], ['Pricing', '#pricing'], ['Login', '/login'], ['Sign up', '/signup'], ['Dashboard', '/dashboard']] as const).map(([label, href]) => (
            <Link key={label} href={href} className="no-underline text-ink-muted hover:text-ink" style={{ fontSize:14, transition:'color 0.15s' }}>
              {label}
            </Link>
          ))}
        </div>
      </footer>
    </div>
  );
}
