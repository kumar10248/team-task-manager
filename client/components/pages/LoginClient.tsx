'use client';
import { useState, useEffect, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import { getDefaultHomeRoute } from '@/lib/pageAccess';
import { tokenHelpers } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { Eye, EyeOff } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

interface LoginForm {
  email: string;
  password: string;
}

export default function LoginPage() {
  const { user, loading: authLoading, login } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState<LoginForm>({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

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

  if (user || (authLoading && tokenHelpers.get())) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <div className="text-center">
          <Link href="/" className="inline-block" title="Karyoflow Home">
            <LogoMark size={40} className="mx-auto mb-4" />
          </Link>
          <h2 className="mb-2 text-2xl font-semibold text-navy">
            {user
              ? isAuthorizedSuperAdminAccount(user)
                ? 'Redirecting to Super Admin Panel…'
                : 'Redirecting to Dashboard…'
              : 'Validating session…'}
          </h2>
          <p className="text-sm text-ink-muted">
            You are already logged in. Taking you to your workspace.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4">
      <div className="animate-slide-up w-full max-w-[440px]">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-block" title="Karyoflow Home">
            <LogoMark size={40} className="mx-auto mb-4" />
          </Link>
          <h1 className="mb-2 text-2xl font-semibold text-navy">Welcome back</h1>
          <p className="text-sm text-ink-muted">Sign in to continue to Karyoflow</p>
        </div>

        <Card className="rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="p-6 sm:p-8">
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="login-email" className="text-sm font-medium text-ink">
                  Email address
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="h-[38px]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password" className="text-sm font-medium text-ink">
                    Password
                  </Label>
                  <Link
                    href={form.email ? `/forgot-password?email=${encodeURIComponent(form.email)}` : '/forgot-password'}
                    className="text-sm font-medium text-brand hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="h-[38px] pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowPass(!showPass)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                  >
                    {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={loading}
                className="w-full"
              >
                {loading ? 'Signing in…' : 'Sign In'}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm text-ink-muted">
              Don&apos;t have an account?{' '}
              <Link href="/signup" className="font-medium text-brand hover:underline">
                Create one
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
