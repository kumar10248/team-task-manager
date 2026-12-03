'use client';
import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Crown, Eye, EyeOff, Lock, LogOut, ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import {
  SUPER_ADMIN_EMAIL,
  isAuthorizedSuperAdminEmail,
  isAuthorizedSuperAdminAccount,
} from '@/lib/adminConfig';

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
    if (!isAuthorizedSuperAdminEmail(normalizedEmail)) {
      const msg = `Access denied: Only login using ${SUPER_ADMIN_EMAIL} can open the Super Admin panel.`;
      setErrorMsg(msg);
      toast(msg, 'error');
      return;
    }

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
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#050507',
          padding: 20,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(circle at 50% 15%, rgba(239, 68, 68, 0.12) 0%, transparent 55%)',
            pointerEvents: 'none',
          }}
        />
        <div
          className="glass-panel"
          style={{
            maxWidth: 480,
            width: '100%',
            padding: 36,
            borderRadius: 20,
            border: '1px solid rgba(239, 68, 68, 0.35)',
            textAlign: 'center',
            position: 'relative',
            zIndex: 1,
          }}
        >
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 16,
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
            }}
          >
            <ShieldAlert size={28} color="#f87171" />
          </div>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 26, color: 'var(--text-primary)', margin: '0 0 10px' }}>
            Restricted Super Admin Portal
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 24px' }}>
            You are signed in as <strong style={{ color: 'var(--text-primary)' }}>{user.email}</strong>. Only the authorized Super Admin account (<strong style={{ color: '#fbbf24' }}>{SUPER_ADMIN_EMAIL}</strong>) may open this admin panel.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link
              href="/dashboard"
              className="btn-ghost"
              style={{ textDecoration: 'none', padding: '10px 18px', display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <ArrowLeft size={14} /> Return to Workspace
            </Link>
            <button
              type="button"
              onClick={() => logout('/admin/login')}
              className="btn-primary"
              style={{
                padding: '10px 18px',
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#09090b',
                fontWeight: 600,
              }}
            >
              <LogOut size={14} /> Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#050507',
        padding: 16,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(circle at 50% 15%, rgba(251, 191, 36, 0.1) 0%, transparent 55%)',
          pointerEvents: 'none',
        }}
      />

      <div className="animate-slide-up" style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 10 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 16,
              background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.25), rgba(217, 119, 6, 0.2))',
              border: '1px solid rgba(251, 191, 36, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
              boxShadow: '0 0 32px rgba(251, 191, 36, 0.25)',
            }}
          >
            <Crown size={28} color="#fbbf24" />
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 10,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(251, 191, 36, 0.14)',
              border: '1px solid rgba(251, 191, 36, 0.35)',
              color: '#fbbf24',
              fontWeight: 700,
              marginBottom: 12,
            }}
          >
            <Lock size={11} /> Standalone Admin Portal
          </span>
          <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 32, fontWeight: 400, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            Super Admin Sign In
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: 0 }}>
            Restricted platform governance console for TaskForge
          </p>
        </div>

        <div
          className="glass-panel auth-glass-card"
          style={{
            padding: 36,
            borderRadius: 22,
            border: '1px solid rgba(251, 191, 36, 0.2)',
            boxShadow: '0 24px 50px rgba(0, 0, 0, 0.55)',
          }}
        >
          {errorMsg && (
            <div
              role="alert"
              style={{
                marginBottom: 20,
                padding: '10px 14px',
                borderRadius: 10,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                fontSize: 12.5,
                lineHeight: 1.5,
              }}
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 20 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: '0.06em',
                  color: 'var(--text-secondary)',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                Super Admin Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="admin@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ fontSize: 14.5, padding: '13px 15px', background: 'rgba(0,0,0,0.25)' }}
              />
            </div>

            <div style={{ marginBottom: 28 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: '0.06em',
                  color: 'var(--text-secondary)',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ fontSize: 14.5, padding: '13px 44px 13px 15px', background: 'rgba(0,0,0,0.25)' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 4,
                    display: 'flex',
                  }}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '13px 20px',
                fontSize: 14,
                fontWeight: 600,
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#09090b',
                boxShadow: '0 6px 20px rgba(245, 158, 11, 0.35)',
              }}
            >
              {submitting ? 'Verifying Admin Credentials…' : 'Sign In to Admin Panel'}
            </button>
          </form>

          <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
            <Link
              href="/login"
              style={{ fontSize: 12.5, color: 'var(--text-muted)', textDecoration: 'none' }}
            >
              Looking for team workspace? Go to regular Login →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
