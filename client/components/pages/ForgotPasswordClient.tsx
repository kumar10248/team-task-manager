'use client';
import { useState, useEffect, Suspense, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi, tokenHelpers } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import { Zap, Eye, EyeOff, ArrowLeft, KeyRound, Mail, RefreshCw } from 'lucide-react';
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
          <h2 className="mb-2 font-display text-2xl text-foreground">Redirecting to Dashboard…</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050505] p-4">
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{ background: 'radial-gradient(circle at 50% 10%, rgba(129, 140, 248, 0.08) 0%, transparent 60%)' }}
      />
      <div className="animate-orb-1 pointer-events-none absolute left-[25%] top-[15%] z-0 size-[300px] rounded-full bg-indigo-400/15 blur-[100px]" />
      <div className="animate-orb-2 pointer-events-none absolute right-[20%] top-[55%] z-0 size-[400px] rounded-full bg-purple-400/10 blur-[120px]" />

      <div className="animate-slide-up relative z-10 w-full max-w-[440px]">
        <div className="mb-9 text-center">
          <div
            className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              boxShadow: '0 0 30px rgba(129, 140, 248, 0.4)',
            }}
          >
            <KeyRound size={26} color="#ffffff" />
          </div>
          <h1 className="mb-2 font-display text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
            {step === 'request' ? 'Reset your password' : 'Create new password'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {step === 'request'
              ? 'Enter your account email to receive a password reset code'
              : 'Enter the 6-digit code sent to your email and set a new password'}
          </p>
        </div>

        <Card className="auth-glass-card rounded-3xl border border-white/10 bg-card/70 shadow-2xl backdrop-blur-2xl">
          <CardContent className="p-8 sm:p-10">
            {step === 'request' ? (
              <form onSubmit={handleRequestCode} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="forgot-email" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Registered Email Address
                  </Label>
                  <Input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-12 bg-black/25 px-4 text-[15px]"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="h-12 w-full text-[15px] font-medium shadow-[0_0_20px_rgba(129,140,248,0.35)]"
                  style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                >
                  {submitting ? 'Sending Code…' : 'Send Verification Code'}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-5">
                <Alert className="border-indigo-400/25 bg-indigo-500/10 text-muted-foreground">
                  <Mail className="size-4 text-indigo-400" />
                  <AlertDescription className="text-[13px] leading-relaxed text-muted-foreground">
                    A verification code was sent to <strong className="text-foreground">{email}</strong>. Check your inbox and spam folder.
                  </AlertDescription>
                </Alert>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="reset-code" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      6-Digit Verification Code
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
                    className="h-12 bg-black/25 px-4 text-center text-xl font-semibold tracking-[0.25em]"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={handleResendCode}
                      disabled={countdown > 0 || resending}
                      className="h-auto gap-1 p-0 text-xs text-primary disabled:text-muted-foreground"
                    >
                      <RefreshCw className={`size-3 ${resending ? 'animate-spin' : ''}`} />
                      {countdown > 0 ? `Resend code in ${countdown}s` : resending ? 'Resending…' : 'Resend code'}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reset-password" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    New Password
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
                      className="h-12 bg-black/25 px-4 pr-12 text-[15px]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 pb-2">
                  <Label htmlFor="reset-confirm" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Confirm New Password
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
                      className="h-12 bg-black/25 px-4 pr-12 text-[15px]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowConfirm(!showConfirm)}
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
                  disabled={submitting}
                  className="h-12 w-full text-[15px] font-medium shadow-[0_0_20px_rgba(129,140,248,0.35)]"
                  style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                >
                  {submitting ? 'Resetting Password…' : 'Reset Password'}
                </Button>
              </form>
            )}

            <div className="mt-6 text-center text-sm text-muted-foreground">
              <Link href="/login" className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground">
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
        <div className="flex min-h-screen items-center justify-center bg-[#050505]">
          <Spinner className="size-8 text-primary" />
        </div>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
