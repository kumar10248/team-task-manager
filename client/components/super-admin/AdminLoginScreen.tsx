'use client';
import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, LogOut, ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import { getAdminHomeRoute, isAdminPanelAccount } from '@/lib/adminConfig';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LogoMark } from '@/components/brand/Logo';

interface AdminLoginScreenProps {
  onSuccess?: () => void;
}

export default function AdminLoginScreen({ onSuccess }: AdminLoginScreenProps) {
  const { user, login, logout } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg('');

    const normalizedEmail = email.trim().toLowerCase();

    setSubmitting(true);
    try {
      const loggedInUser = await login(normalizedEmail, password);
      if (!isAdminPanelAccount(loggedInUser)) {
        const msg = 'This account does not have admin panel access.';
        setErrorMsg(msg);
        toast(msg, 'error');
        logout('/admin/login');
        return;
      }

      toast(loggedInUser.isSuperAdmin ? 'Welcome to the Super Admin Control Center' : 'Welcome to the Admin Panel', 'success');
      if (onSuccess) {
        onSuccess();
      } else {
        router.replace(getAdminHomeRoute(loggedInUser) || '/admin');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid Super Admin credentials';
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (user && !isAdminPanelAccount(user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <Card className="w-full max-w-[34.2857rem] rounded-xl border border-line bg-surface text-center shadow-[var(--shadow-card)]">
          <CardContent className="p-8">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-danger-soft">
              <ShieldAlert size={24} className="text-danger" />
            </div>
            <h1 className="mb-2 text-2xl font-semibold text-heading">
              Restricted Admin Portal
            </h1>
            <p className="mb-6 text-sm leading-relaxed text-ink-muted">
              You are signed in as <strong className="font-medium text-ink">{user.email}</strong>. This account does not have permission to open the admin panel.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button render={<Link href="/dashboard" />} variant="outline" size="lg">
                <ArrowLeft className="size-3.5" /> Return to Workspace
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={() => logout('/admin/login')}
              >
                <LogOut className="size-3.5" /> Sign Out &amp; Switch Account
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4">
      <div className="animate-slide-up w-full max-w-[31.4286rem]">
        <div className="mb-6 text-center">
          <LogoMark size={40} className="mx-auto mb-4" />
          <Badge
            variant="default"
            className="mb-3 gap-1.5 px-2.5 text-xs font-medium"
          >
            <Lock className="size-3" /> Standalone Admin Portal
          </Badge>
          <h1 className="mb-2 text-2xl font-semibold text-heading">
            Admin Sign In
          </h1>
          <p className="text-sm text-ink-muted">
            Restricted platform governance console for Karyoflow
          </p>
        </div>

        <Card className="rounded-xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="p-6 sm:p-8">
            {errorMsg && (
              <Alert variant="destructive" className="mb-4 border-0 bg-danger-soft">
                <AlertDescription className="text-sm leading-relaxed text-danger-strong">{errorMsg}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-email" className="text-sm font-medium text-ink">
                  Admin email
                </Label>
                <Input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="admin@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-[2.7143rem]"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-password" className="text-sm font-medium text-ink">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-[2.7143rem] pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowPass((p) => !p)}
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
                disabled={submitting}
                className="w-full"
              >
                {submitting ? 'Verifying Admin Credentials…' : 'Sign In to Admin Panel'}
              </Button>
            </form>

            <div className="mt-6 border-t border-line pt-4 text-center">
              <Link href="/login" className="text-sm font-medium text-brand hover:underline">
                Looking for team workspace? Go to regular Login →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
