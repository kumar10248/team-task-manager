'use client';
import { useState } from 'react';
import { Eye, ArrowLeft, Loader2, Shield } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';

export default function ImpersonationBanner() {
  const { user, isImpersonating, impersonator, exitImpersonation } = useAuth();
  const toast = useToast();
  const [exiting, setExiting] = useState(false);

  if (!isImpersonating || !user) return null;

  const handleExit = async () => {
    setExiting(true);
    try {
      await exitImpersonation();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to exit user view', 'error');
      setExiting(false);
    }
  };

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 1200,
        background: 'linear-gradient(90deg, rgba(245, 158, 11, 0.95), rgba(217, 119, 6, 0.95))',
        color: '#0b0b12',
        padding: '9px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
        borderBottom: '1px solid rgba(255, 255, 255, 0.25)',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)',
        fontFamily: 'Outfit, sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            background: 'rgba(11, 11, 18, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Eye size={16} />
        </div>
        <div>
          <span style={{ fontWeight: 700 }}>LIVE USER VIEW:</span>{' '}
          Viewing TaskForge exactly as <strong>{user.name}</strong> ({user.email})
          {user.isActive === false && (
            <span style={{ marginLeft: 8, padding: '2px 7px', borderRadius: 6, background: '#7f1d1d', color: '#fecaca', fontSize: 11, fontWeight: 700 }}>
              ACCOUNT SUSPENDED
            </span>
          )}
          {impersonator && (
            <span style={{ marginLeft: 8, opacity: 0.85, fontSize: 12 }}>
              • Signed in via Super Admin ({impersonator.name})
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleExit}
        disabled={exiting}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          background: '#0b0b12',
          color: '#fbbf24',
          border: '1px solid rgba(251, 191, 36, 0.45)',
          borderRadius: 8,
          padding: '6px 14px',
          fontSize: 12,
          fontWeight: 700,
          cursor: exiting ? 'not-allowed' : 'pointer',
          boxShadow: '0 2px 10px rgba(0,0,0,0.25)',
        }}
      >
        {exiting ? <Loader2 size={14} className="animate-spin" /> : <ArrowLeft size={14} />}
        <Shield size={13} />
        <span>{exiting ? 'Returning…' : 'Exit View & Return to Super Admin'}</span>
      </button>
    </div>
  );
}
