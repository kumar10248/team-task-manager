'use client';
import { useState, useEffect, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import { getDefaultHomeRoute } from '@/lib/pageAccess';
import { tokenHelpers } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { Zap, Eye, EyeOff } from 'lucide-react';

interface LoginForm { email: string; password: string }

export default function LoginPage() {
  const { user, loading: authLoading, login } = useAuth();
  const toast        = useToast();
  const router       = useRouter();
  const [form, setForm]         = useState<LoginForm>({ email: '', password: '' });
  const [loading, setLoading]   = useState(false);
  const [showPass, setShowPass] = useState(false);

  // Force redirect authenticated users to their appropriate destination
  useEffect(() => {
    if (!authLoading && user) {
      router.replace(isAuthorizedSuperAdminAccount(user) ? '/admin' : getDefaultHomeRoute(user));
    }
  }, [user, authLoading, router]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    try {
      const loggedInUser = await login(form.email, form.password);
      router.replace(isAuthorizedSuperAdminAccount(loggedInUser) ? '/admin' : getDefaultHomeRoute(loggedInUser));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  // If user is already authenticated or validating active token, show redirect state
  if (user || (authLoading && tokenHelpers.get())) {
    return (
      <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#050505', padding:16 }}>
        <div style={{ textAlign:'center' }}>
          <Link href="/" style={{ textDecoration: 'none', display: 'inline-block' }} title="TaskForge Home">
            <div style={{ width:56, height:56, background:'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius:16, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px', boxShadow:'0 0 30px rgba(129, 140, 248, 0.4)', cursor: 'pointer' }}>
              <Zap size={28} color="#ffffff" fill="#ffffff" />
            </div>
          </Link>
          <h2 style={{ fontFamily:'Fraunces, serif', fontSize:24, color:'var(--text-primary)', marginBottom:8 }}>
            {user
              ? (isAuthorizedSuperAdminAccount(user) ? 'Redirecting to Super Admin Panel…' : 'Redirecting to Dashboard…')
              : 'Validating session…'}
          </h2>
          <p style={{ color:'var(--text-secondary)', fontSize:14, fontFamily:'Outfit, sans-serif' }}>
            You are already logged in. Taking you to your workspace.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#050505', padding:16, position:'relative', overflow:'hidden' }}>
      
      {/* Deep Space Gradient & Floating Orbs */}
      <div style={{ position:'absolute', top:0, left:0, right:0, bottom:0, background:'radial-gradient(circle at 50% 10%, rgba(129, 140, 248, 0.08) 0%, transparent 60%)', zIndex: 0 }} />
      <div className="animate-orb-1" style={{ position:'absolute', top:'20%', left:'30%', width:300, height:300, borderRadius:'50%', background:'rgba(129, 140, 248, 0.15)', filter:'blur(100px)', zIndex: 0 }} />
      <div className="animate-orb-2" style={{ position:'absolute', top:'50%', right:'25%', width:400, height:400, borderRadius:'50%', background:'rgba(192, 132, 252, 0.1)', filter:'blur(120px)', zIndex: 0 }} />
      <div className="animate-orb-3" style={{ position:'absolute', bottom:'10%', left:'40%', width:250, height:250, borderRadius:'50%', background:'rgba(245, 158, 11, 0.1)', filter:'blur(80px)', zIndex: 0 }} />

      <div className="animate-slide-up" style={{ width:'100%', maxWidth:440, position: 'relative', zIndex: 10 }}>
        <div style={{ textAlign:'center', marginBottom:40 }}>
          <Link href="/" style={{ textDecoration: 'none', display: 'inline-block' }} title="TaskForge Home">
            <div style={{ width:56, height:56, background:'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius:16, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px', boxShadow:'0 0 30px rgba(129, 140, 248, 0.4)', cursor: 'pointer' }}>
              <Zap size={28} color="#ffffff" fill="#ffffff" />
            </div>
          </Link>
          <h1 style={{ fontFamily:'Fraunces, serif', fontSize:36, fontWeight:400, color:'var(--text-primary)', marginBottom:8, letterSpacing:'-0.01em' }}>Welcome back</h1>
          <p style={{ color:'var(--text-secondary)', fontSize:14, fontFamily:'Outfit, sans-serif' }}>Sign in to continue to TaskForge</p>
        </div>

        <div className="glass-panel auth-glass-card" style={{ padding:40, borderRadius:24, boxShadow:'0 20px 40px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)' }}>
          <form onSubmit={submit}>
            <div style={{ marginBottom:24 }}>
              <label style={{ display:'block', fontSize:12, fontFamily:'Outfit, sans-serif', fontWeight:500, letterSpacing:'0.06em', color:'var(--text-secondary)', textTransform:'uppercase', marginBottom:8 }}>
                Email Address
              </label>
              <input
                type="email" required autoComplete="email"
                placeholder="you@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                style={{ fontSize:15, padding:'14px 16px', background:'rgba(0,0,0,0.2)' }}
              />
            </div>

            <div style={{ marginBottom:32 }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8 }}>
                <label style={{ display:'block', fontSize:12, fontFamily:'Outfit, sans-serif', fontWeight:500, letterSpacing:'0.06em', color:'var(--text-secondary)', textTransform:'uppercase' }}>
                  Password
                </label>
                <Link
                  href={form.email ? `/forgot-password?email=${encodeURIComponent(form.email)}` : '/forgot-password'}
                  style={{
                    fontSize:12,
                    fontFamily:'Outfit, sans-serif',
                    color:'var(--accent-primary)',
                    textDecoration:'none',
                    fontWeight:500,
                    transition:'opacity 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.textDecoration = 'underline')}
                  onMouseLeave={(e) => (e.currentTarget.style.textDecoration = 'none')}
                >
                  Forgot password?
                </Link>
              </div>
              <div style={{ position:'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'} required autoComplete="current-password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  style={{ paddingRight:48, fontSize:15, padding:'14px 16px', background:'rgba(0,0,0,0.2)' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  style={{ position:'absolute', right:16, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', display:'flex' }}
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={loading} style={{ width:'100%', justifyContent:'center', padding:'14px', fontSize:15, fontWeight:500, boxShadow:'0 0 20px rgba(129, 140, 248, 0.4)' }}>
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <div style={{ textAlign:'center', marginTop:24, fontSize:14, color:'var(--text-secondary)', fontFamily:'Outfit, sans-serif' }}>
            Don&apos;t have an account?{' '}
            <Link href="/signup" style={{ color:'var(--accent-primary)', textDecoration:'none', fontWeight:500 }}>Create one</Link>
          </div>
        </div>
      </div>
    </div>
  );
}