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
  { key: 'name', label: 'Full name', type: 'text', placeholder: 'Jane Smith' },
  { key: 'email', label: 'Email address', type: 'email', placeholder: 'you@company.com' },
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
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <div className="text-center">
          <LogoMark size={40} className="mx-auto mb-4" />
          <h2 className="mb-2 text-2xl font-semibold text-navy">
            {user ? 'Redirecting to Dashboard…' : 'Validating session…'}
          </h2>
          <p className="text-sm text-ink-muted">
            You are already logged in. Taking you to your workspace.
          </p>
        </div>
      </div>
    );
  }

  const isMismatch = form.confirmPassword.length > 0 && form.password !== form.confirmPassword;

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4">
      <div className="animate-slide-up w-full max-w-[440px]">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-block" title="Karyoflow Home">
            <LogoMark size={40} className="mx-auto mb-4" />
          </Link>
          <h1 className="mb-2 text-2xl font-semibold text-navy">Create account</h1>
          <p className="text-sm text-ink-muted">Join Karyoflow today and get started</p>
        </div>

        <Card className="rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="p-6 sm:p-8">
            <form onSubmit={submit} className="space-y-4">
              {fields.map(({ key, label, type, placeholder }) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`signup-${key}`} className="text-sm font-medium text-ink">
                    {label}
                  </Label>
                  <Input
                    id={`signup-${key}`}
                    type={type}
                    required
                    placeholder={placeholder}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="h-[38px]"
                  />
                </div>
              ))}

              <div className="space-y-2">
                <Label htmlFor="signup-password" className="text-sm font-medium text-ink">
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

              <div className="space-y-2">
                <Label htmlFor="signup-confirm" className="text-sm font-medium text-ink">
                  Confirm password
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
                    className="h-[38px] pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowConfirm(!showConfirm)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                  >
                    {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
                {isMismatch && (
                  <p className="text-xs text-danger">Passwords do not match</p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={loading}
                className="w-full"
              >
                {loading ? 'Creating account…' : 'Create Account'}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm text-ink-muted">
              Already have one?{' '}
              <Link href="/login" className="font-medium text-brand hover:underline">
                Sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
