'use client';
import { useState, useEffect, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { isAdminPanelAccount } from '@/lib/adminConfig';
import { getDefaultHomeRoute } from '@/lib/pageAccess';
import { tokenHelpers, authApi } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { Eye, EyeOff, Mail, ArrowLeft } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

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
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(isAdminPanelAccount(user) ? '/admin' : getDefaultHomeRoute(user));
    }
  }, [user, authLoading, router]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setUnverifiedEmail(null);
    try {
      const loggedInUser = await login(form.email, form.password);
      router.replace(isAdminPanelAccount(loggedInUser) ? '/admin' : getDefaultHomeRoute(loggedInUser));
    } catch (err: unknown) {
      const authErr = err as Error & { requiresVerification?: boolean; email?: string };
      if (authErr?.requiresVerification) {
        setUnverifiedEmail(authErr.email || form.email.trim());
      }
      toast(authErr instanceof Error ? authErr.message : 'Login failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGoVerify = async () => {
    if (!unverifiedEmail || sendingOtp) return;
    setSendingOtp(true);
    try {
      await authApi.resendSignupOtp({ email: unverifiedEmail });
      toast(`Verification OTP sent to ${unverifiedEmail}`, 'success');
      router.push(`/signup?verify=1&email=${encodeURIComponent(unverifiedEmail)}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to send verification OTP', 'error');
    } finally {
      setSendingOtp(false);
    }
  };

  if (user || (authLoading && tokenHelpers.get())) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <div className="text-center">
          <Link href="/" className="inline-block" title="Karyoflow Home">
            <LogoMark size={40} className="mx-auto mb-4" />
          </Link>
          <h2 className="mb-2 text-2xl font-semibold text-heading">
            {user
              ? isAdminPanelAccount(user)
                ? 'Redirecting to Admin Panel…'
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
    <div className="relative flex min-h-screen items-center justify-center bg-page p-4 pt-16 sm:pt-4">
      <Button
        render={<Link href="/" />}
        variant="outline"
        className="tf-apple-glass-btn absolute top-4 left-4 z-20 h-auto gap-1.5 rounded-full px-3.5 py-2 text-[14px] no-underline sm:top-6 sm:left-6"
      >
        <ArrowLeft className="size-4" />
        <span>Back</span>
      </Button>
      <div className="animate-slide-up w-full max-w-[31.4286rem]">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-block" title="Karyoflow Home">
            <LogoMark size={40} className="mx-auto mb-4" />
          </Link>
          <h1 className="mb-2 text-2xl font-semibold text-heading">Welcome back</h1>
          <p className="text-sm text-ink-muted">Sign in to continue to Karyoflow</p>
        </div>

        <Card className="rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="p-6 sm:p-8">
            {unverifiedEmail && (
              <Alert className="mb-4 border-amber-500/30 bg-amber-500/10">
                <Mail className="size-4 text-amber-600" />
                <AlertDescription className="flex flex-col gap-2 text-sm text-ink">
                  <span>
                    <strong>{unverifiedEmail}</strong> is not verified yet.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sendingOtp}
                    onClick={handleGoVerify}
                    className="w-fit"
                  >
                    {sendingOtp ? 'Sending OTP…' : 'Send OTP & Verify Email'}
                  </Button>
                </AlertDescription>
              </Alert>
            )}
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
                  className="h-[2.7143rem]"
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
                    className="h-[2.7143rem] pr-11"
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
