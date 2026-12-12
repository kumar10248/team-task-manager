'use client';
import { useState, useEffect, Suspense, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { isAdminPanelAccount } from '@/lib/adminConfig';
import { getDefaultHomeRoute } from '@/lib/pageAccess';
import { authApi, tokenHelpers } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { Eye, EyeOff, Mail, RefreshCw, ArrowLeft } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';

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
  { key: 'email', label: 'Email address', type: 'email', placeholder: 'you@gmail.com' },
];

function SignupContent() {
  const { user, loading: authLoading, signup, verifySignupOtp } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialVerifyEmail = searchParams.get('email') || '';
  const initialVerifyMode = searchParams.get('verify') === '1' && Boolean(initialVerifyEmail.trim());

  const [step, setStep] = useState<'form' | 'verify'>(initialVerifyMode ? 'verify' : 'form');
  const [form, setForm] = useState<SignupForm>({
    name: '',
    email: initialVerifyEmail,
    password: '',
    confirmPassword: '',
  });
  const [pendingEmail, setPendingEmail] = useState(initialVerifyEmail.trim());
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(isAdminPanelAccount(user) ? '/admin' : getDefaultHomeRoute(user));
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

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
      const res = await signup(form.name.trim(), form.email.trim(), form.password);
      if (res.requiresVerification) {
        setPendingEmail((res.email || form.email).trim());
        setOtp('');
        setStep('verify');
        setCountdown(60);
        toast(res.message || 'Verification OTP sent to your email!', 'success');
        return;
      }
      router.push('/dashboard');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Signup failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      toast('Please enter the 6-digit verification OTP', 'error');
      return;
    }

    setVerifying(true);
    try {
      const verifiedUser = await verifySignupOtp(pendingEmail, cleanOtp);
      toast('Email verified! Welcome to Karyoflow.', 'success');
      router.replace(isAdminPanelAccount(verifiedUser) ? '/admin' : getDefaultHomeRoute(verifiedUser));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'OTP verification failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || resending || !pendingEmail) return;
    setResending(true);
    try {
      const res = await authApi.resendSignupOtp({ email: pendingEmail });
      toast(res.message || 'A new verification OTP has been sent to your email.', 'success');
      setCountdown(60);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to resend OTP', 'error');
    } finally {
      setResending(false);
    }
  };

  if (user || (authLoading && tokenHelpers.get())) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <div className="text-center">
          <LogoMark size={40} className="mx-auto mb-4" />
          <h2 className="mb-2 text-2xl font-semibold text-heading">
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
          <h1 className="mb-2 text-2xl font-semibold text-heading">
            {step === 'form' ? 'Create account' : 'Verify your email'}
          </h1>
          <p className="text-sm text-ink-muted">
            {step === 'form'
              ? 'Join Karyoflow today and verify your email with an OTP'
              : 'Enter the 6-digit OTP sent to your email to activate your account'}
          </p>
        </div>

        <Card className="rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="p-6 sm:p-8">
            {step === 'form' ? (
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
                      className="h-[2.7143rem]"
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
                      className="h-[2.7143rem] pr-11"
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
                  {loading ? 'Sending Verification OTP…' : 'Continue & Send OTP'}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <Alert className="border-0 bg-[var(--color-primary-soft)] text-ink-muted">
                  <Mail className="size-4 text-brand" />
                  <AlertDescription className="text-sm leading-relaxed text-ink-muted">
                    A 6-digit OTP was sent to <strong className="font-medium text-ink">{pendingEmail}</strong>. Check your Gmail/inbox and spam folder.
                  </AlertDescription>
                </Alert>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="signup-otp" className="text-sm font-medium text-ink">
                      Verification OTP
                    </Label>
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => {
                        setStep('form');
                        setOtp('');
                      }}
                      className="h-auto gap-1 p-0 text-xs"
                    >
                      <ArrowLeft className="size-3" /> Change email
                    </Button>
                  </div>

                  <div className="flex justify-center">
                    <InputOTP
                      id="signup-otp"
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otp}
                      onChange={(val) => setOtp(val.replace(/\D/g, '').slice(0, 6))}
                    >
                      <InputOTPGroup>
                        {[0, 1, 2, 3, 4, 5].map((index) => (
                          <InputOTPSlot
                            key={index}
                            index={index}
                            className="h-11 w-11 text-base font-semibold"
                          />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={handleResendOtp}
                      disabled={countdown > 0 || resending}
                      className="h-auto gap-1 p-0 text-xs text-brand disabled:text-ink-muted"
                    >
                      <RefreshCw className={`size-3 ${resending ? 'animate-spin' : ''}`} />
                      {countdown > 0 ? `Resend OTP in ${countdown}s` : resending ? 'Resending…' : 'Resend OTP'}
                    </Button>
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  disabled={verifying || otp.length !== 6}
                  className="w-full"
                >
                  {verifying ? 'Verifying OTP…' : 'Verify & Activate Account'}
                </Button>
              </form>
            )}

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

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-page">
          <Spinner className="size-8 text-brand" />
        </div>
      }
    >
      <SignupContent />
    </Suspense>
  );
}
