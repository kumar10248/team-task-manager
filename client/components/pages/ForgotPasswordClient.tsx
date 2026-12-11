'use client';
import { useState, useEffect, Suspense, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi, tokenHelpers } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import { Eye, EyeOff, ArrowLeft, Mail, RefreshCw } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';

function ForgotPasswordContent() {
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace('/dashboard');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleRequestCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim()) {
      toast('Please enter your email address', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      toast(res.message || 'Verification code sent! Please check your email.', 'success');
      setStep('reset');
      setCountdown(60);
      setCode('');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to request reset code', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (countdown > 0 || resending) return;
    setResending(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      toast(res.message || 'A new verification code has been sent to your email.', 'success');
      setCountdown(60);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to resend verification code', 'error');
    } finally {
      setResending(false);
    }
  };

  const handleResetPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!code.trim() || code.trim().length !== 6) {
      toast('Please enter the valid 6-digit verification code', 'error');
      return;
    }

    if (newPassword.length < 6) {
      toast('New password must be at least 6 characters', 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast('Passwords do not match. Please verify and try again.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.resetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });

      toast(res.message || 'Password reset successfully! You can now sign in.', 'success');
      router.push('/login');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to reset password', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  if (user || (authLoading && tokenHelpers.get())) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <div className="text-center">
          <LogoMark size={40} className="mx-auto mb-4" />
          <h2 className="mb-2 text-2xl font-semibold text-heading">Redirecting to Dashboard…</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4">
      <div className="animate-slide-up w-full max-w-[31.4286rem]">
        <div className="mb-6 text-center">
          <LogoMark size={40} className="mx-auto mb-4" />
          <h1 className="mb-2 text-2xl font-semibold text-heading">
            {step === 'request' ? 'Reset your password' : 'Create new password'}
          </h1>
          <p className="text-sm text-ink-muted">
            {step === 'request'
              ? 'Enter your account email to receive a password reset code'
              : 'Enter the 6-digit code sent to your email and set a new password'}
          </p>
        </div>

        <Card className="rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="p-6 sm:p-8">
            {step === 'request' ? (
              <form onSubmit={handleRequestCode} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="forgot-email" className="text-sm font-medium text-ink">
                    Registered email address
                  </Label>
                  <Input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-[2.7143rem]"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  size="lg"
                  className="w-full"
                >
                  {submitting ? 'Sending Code…' : 'Send Verification Code'}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <Alert className="border-0 bg-[var(--color-primary-soft)] text-ink-muted">
                  <Mail className="size-4 text-brand" />
                  <AlertDescription className="text-sm leading-relaxed text-ink-muted">
                    A verification code was sent to <strong className="font-medium text-ink">{email}</strong>. Check your inbox and spam folder.
                  </AlertDescription>
                </Alert>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="reset-code" className="text-sm font-medium text-ink">
                      6-digit verification code
                    </Label>
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => setStep('request')}
                      className="h-auto p-0 text-xs"
                    >
                      Change email
                    </Button>
                  </div>
                  <Input
                    id="reset-code"
                    type="text"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="• • • • • •"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    className="h-10 text-center text-xl font-semibold tracking-[0.25em]"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={handleResendCode}
                      disabled={countdown > 0 || resending}
                      className="h-auto gap-1 p-0 text-xs text-brand disabled:text-ink-muted"
                    >
                      <RefreshCw className={`size-3 ${resending ? 'animate-spin' : ''}`} />
                      {countdown > 0 ? `Resend code in ${countdown}s` : resending ? 'Resending…' : 'Resend code'}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reset-password" className="text-sm font-medium text-ink">
                    New password
                  </Label>
                  <div className="relative">
                    <Input
                      id="reset-password"
                      type={showPass ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="Min. 6 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-[2.7143rem] pr-11"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                    >
                      {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reset-confirm" className="text-sm font-medium text-ink">
                    Confirm new password
                  </Label>
                  <div className="relative">
                    <Input
                      id="reset-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      aria-invalid={isMismatch}
                      autoComplete="new-password"
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-[2.7143rem] pr-11"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowConfirm(!showConfirm)}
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
                  disabled={submitting}
                  size="lg"
                  className="w-full"
                >
                  {submitting ? 'Resetting Password…' : 'Reset Password'}
                </Button>
              </form>
            )}

            <div className="mt-6 text-center text-sm text-ink-muted">
              <Link href="/login" className="inline-flex items-center gap-1.5 text-ink-muted transition-colors hover:text-ink">
                <ArrowLeft className="size-4" /> Back to Sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-page">
          <Spinner className="size-8 text-brand" />
        </div>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
