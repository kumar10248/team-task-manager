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
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

interface SignupForm {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface FieldConfig {
  key: 'name' | 'email';
  label: string;
  type: string;
  placeholder: string;
}

const fields: FieldConfig[] = [
  { key: 'name', label: 'Full Name', type: 'text', placeholder: 'Jane Smith' },
  { key: 'email', label: 'Email Address', type: 'email', placeholder: 'you@company.com' },
];

export default function SignupPage() {
  const { user, loading: authLoading, signup } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState<SignupForm>({ name: '', email: '', password: '', confirmPassword: '' });
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(isAuthorizedSuperAdminAccount(user) ? '/admin' : getDefaultHomeRoute(user));
    }
  }, [user, authLoading, router]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (form.password.length < 6) {
      toast('Password must be at least 6 characters', 'error');
      return;
    }

    if (form.password !== form.confirmPassword) {
      toast('Passwords do not match. Please verify and try again.', 'error');
      return;
    }

    setLoading(true);
    try {
      await signup(form.name, form.email, form.password);
      router.push('/dashboard');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Signup failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (user || (authLoading && tokenHelpers.get())) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] p-4">
        <div className="text-center">
          <div
            className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              boxShadow: '0 0 30px rgba(129, 140, 248, 0.4)',
            }}
          >
            <Zap size={28} color="#ffffff" fill="#ffffff" />
          </div>
          <h2 className="mb-2 font-display text-2xl text-foreground">
            {user ? 'Redirecting to Dashboard…' : 'Validating session…'}
          </h2>
          <p className="text-sm text-muted-foreground">
            You are already logged in. Taking you to your workspace.
          </p>
        </div>
      </div>
    );
  }

  const isMismatch = form.confirmPassword.length > 0 && form.password !== form.confirmPassword;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050505] p-4">
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{ background: 'radial-gradient(circle at 50% 10%, rgba(129, 140, 248, 0.08) 0%, transparent 60%)' }}
      />
      <div className="animate-orb-1 pointer-events-none absolute left-[20%] top-[10%] z-0 size-[300px] rounded-full bg-indigo-400/15 blur-[100px]" />
      <div className="animate-orb-2 pointer-events-none absolute right-[15%] top-[60%] z-0 size-[400px] rounded-full bg-purple-400/10 blur-[120px]" />
      <div className="animate-orb-3 pointer-events-none absolute bottom-[20%] left-[30%] z-0 size-[250px] rounded-full bg-amber-500/10 blur-[80px]" />

      <div className="animate-slide-up relative z-10 w-full max-w-[440px]">
        <div className="mb-10 text-center">
          <Link href="/" className="inline-block" title="TaskForge Home">
            <div
              className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl"
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                boxShadow: '0 0 30px rgba(129, 140, 248, 0.4)',
              }}
            >
              <Zap size={28} color="#ffffff" fill="#ffffff" />
            </div>
          </Link>
          <h1 className="mb-2 font-display text-4xl font-normal tracking-tight text-foreground">Create account</h1>
          <p className="text-sm text-muted-foreground">Join TaskForge today and get started</p>
        </div>

        <Card className="auth-glass-card rounded-3xl border border-white/10 bg-card/70 shadow-2xl backdrop-blur-2xl">
          <CardContent className="p-8 sm:p-10">
            <form onSubmit={submit} className="space-y-5">
              {fields.map(({ key, label, type, placeholder }) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`signup-${key}`} className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {label}
                  </Label>
                  <Input
                    id={`signup-${key}`}
                    type={type}
                    required
                    placeholder={placeholder}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="h-12 bg-black/25 px-4 text-[15px]"
                  />
                </div>
              ))}

              <div className="space-y-2">
                <Label htmlFor="signup-password" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="signup-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    placeholder="Min. 6 characters"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="h-12 bg-black/25 px-4 pr-12 text-[15px]"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowPass(!showPass)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-2 pb-2">
                <Label htmlFor="signup-confirm" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Confirm Password
                </Label>
                <div className="relative">
                  <Input
                    id="signup-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    aria-invalid={isMismatch}
                    placeholder="Re-enter password"
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                    className="h-12 bg-black/25 px-4 pr-12 text-[15px]"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowConfirm(!showConfirm)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
                {isMismatch && (
                  <p className="text-xs text-destructive">Passwords do not match</p>
                )}
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="h-12 w-full text-[15px] font-medium shadow-[0_0_20px_rgba(129,140,248,0.35)]"
                style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
              >
                {loading ? 'Creating account…' : 'Create Account'}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm text-muted-foreground">
              Already have one?{' '}
              <Link href="/login" className="font-medium text-primary hover:underline">
                Sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
