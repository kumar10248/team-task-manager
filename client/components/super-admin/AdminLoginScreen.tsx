'use client';
import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Crown, Eye, EyeOff, Lock, LogOut, ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';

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
      if (!isAuthorizedSuperAdminAccount(loggedInUser)) {
        const msg = 'This account does not have authorized Super Admin privileges.';
        setErrorMsg(msg);
        toast(msg, 'error');
        logout('/admin/login');
        return;
      }

      toast('Welcome to the Super Admin Control Center', 'success');
      if (onSuccess) {
        onSuccess();
      } else {
        router.replace('/admin');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid Super Admin credentials';
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (user && !isAuthorizedSuperAdminAccount(user)) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050507] p-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(circle at 50% 15%, rgba(239, 68, 68, 0.12) 0%, transparent 55%)' }}
        />
        <Card className="relative z-10 w-full max-w-[480px] rounded-2xl border border-red-500/35 bg-card/70 text-center backdrop-blur-2xl">
          <CardContent className="p-9">
            <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl border border-red-500/35 bg-red-500/15">
              <ShieldAlert size={28} color="#f87171" />
            </div>
            <h1 className="mb-2.5 font-display text-2xl text-foreground">
              Restricted Super Admin Portal
            </h1>
            <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
              You are signed in as <strong className="text-foreground">{user.email}</strong>. This account does not have permission to open the Super Admin panel.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button render={<Link href="/dashboard" />} variant="outline" size="lg">
                <ArrowLeft className="size-3.5" /> Return to Workspace
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={() => logout('/admin/login')}
                className="bg-amber-500 font-semibold text-zinc-950 hover:bg-amber-400"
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050507] p-4">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(circle at 50% 15%, rgba(251, 191, 36, 0.1) 0%, transparent 55%)' }}
      />

      <div className="animate-slide-up relative z-10 w-full max-w-[440px]">
        <div className="mb-8 text-center">
          <div
            className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl border border-amber-400/45"
            style={{
              background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.25), rgba(217, 119, 6, 0.2))',
              boxShadow: '0 0 32px rgba(251, 191, 36, 0.25)',
            }}
          >
            <Crown size={28} color="#fbbf24" />
          </div>
          <Badge
            variant="outline"
            className="mb-3 gap-1.5 border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-400"
          >
            <Lock className="size-3" /> Standalone Admin Portal
          </Badge>
          <h1 className="mb-2 font-display text-3xl font-normal text-foreground">
            Super Admin Sign In
          </h1>
          <p className="text-[13.5px] text-muted-foreground">
            Restricted platform governance console for TaskForge
          </p>
        </div>

        <Card className="auth-glass-card rounded-[22px] border border-amber-400/20 bg-card/70 shadow-2xl backdrop-blur-2xl">
          <CardContent className="p-9">
            {errorMsg && (
              <Alert variant="destructive" className="mb-5 border-red-500/35 bg-red-500/10 text-red-300">
                <AlertDescription className="text-xs leading-relaxed text-red-200">{errorMsg}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="admin-email" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Super Admin Email
                </Label>
                <Input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="admin@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 bg-black/25 px-4 text-[14.5px]"
                />
              </div>

              <div className="space-y-2 pb-1">
                <Label htmlFor="admin-password" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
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
                    className="h-12 bg-black/25 px-4 pr-11 text-[14.5px]"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowPass((p) => !p)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="h-12 w-full bg-amber-500 text-sm font-semibold text-zinc-950 shadow-[0_6px_20px_rgba(245,158,11,0.35)] hover:bg-amber-400"
              >
                {submitting ? 'Verifying Admin Credentials…' : 'Sign In to Admin Panel'}
              </Button>
            </form>

            <div className="mt-5 border-t border-white/5 pt-4 text-center">
              <Link href="/login" className="text-xs text-muted-foreground hover:text-foreground">
                Looking for team workspace? Go to regular Login →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
