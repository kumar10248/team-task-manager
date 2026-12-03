'use client';
import { useState, useMemo, useRef, useId } from 'react';
import { AdminUser } from '@/lib/api';
import { useFocusTrap } from '@/lib/useFocusTrap';
import { X } from 'lucide-react';

interface SubscriptionAccessModalProps {
  user: AdminUser;
  actionLoading: string | null;
  onClose: () => void;
  onApply: (payload: {
    plan: 'free' | 'standard' | 'pro';
    status: 'active' | 'trialing' | 'expired';
    days: number;
    mode: 'set_from_now' | 'add_days';
    isLifetime: boolean;
    note: string;
  }) => void | Promise<void>;
}

export default function SubscriptionAccessModal({
  user: editingUser,
  actionLoading,
  onClose,
  onApply,
}: SubscriptionAccessModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const initialPlan = editingUser.subscription?.plan || 'pro';
  const [customPlan, setCustomPlan] = useState<'free' | 'standard' | 'pro'>(initialPlan === 'free' ? 'pro' : initialPlan);
  const [customStatus, setCustomStatus] = useState<'active' | 'trialing' | 'lifetime' | 'expired'>(() => {
    if (editingUser.subscription?.isLifetime) return 'lifetime';
    if (editingUser.subscription?.status === 'trialing') return 'trialing';
    if (editingUser.subscription?.status === 'expired' || editingUser.subscription?.status === 'cancelled') return 'expired';
    return 'active';
  });
  const [customDays, setCustomDays] = useState<number>(30);
  const [customMode, setCustomMode] = useState<'set_from_now' | 'add_days'>('set_from_now');
  const [customNote, setCustomNote] = useState<string>('');
  const [previewBaseMs] = useState<number>(() => Date.now());

  useFocusTrap({
    containerRef: dialogRef,
    isOpen: true,
    onClose,
  });

  const customExpiryPreview = useMemo(() => {
    if (customStatus === 'lifetime') return 'Never expires (Lifetime VIP)';
    if (customStatus === 'expired') return 'Access ends immediately';
    const d = Math.max(1, Number(customDays) || 1);
    const now = previewBaseMs;
    const existingEnd = editingUser.subscription?.currentPeriodEnd
      ? new Date(editingUser.subscription.currentPeriodEnd).getTime()
      : 0;
    const base = customMode === 'add_days' && existingEnd > now ? existingEnd : now;
    const target = new Date(base + d * 24 * 60 * 60 * 1000);
    return target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }, [editingUser, customStatus, customDays, customMode, previewBaseMs]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 12,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="tf-card-pad"
        style={{
          background: 'var(--bg-surface)',
          backgroundColor: '#0f1018',
          border: '1px solid var(--bg-border)',
          borderRadius: 20,
          maxWidth: 520,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
          outline: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 id={titleId} style={{ fontFamily: 'Fraunces, serif', fontSize: 21, color: 'var(--text-primary)', margin: 0 }}>
            Customize User Access
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', margin: '0 0 20px' }}>
          Grant a custom subscription of N days for <strong>{editingUser.name}</strong> ({editingUser.email}). Logged in history as a Super Admin custom grant (₹0 — does not increase Estimated MRR) and unlocks all pages automatically.
        </p>

        {/* Step 1: Plan Tier */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            1. Plan Tier
          </label>
          <div className="tf-grid-3" style={{ gap: 8 }}>
            {[
              { id: 'free', name: 'Free Trial', price: '₹0' },
              { id: 'standard', name: 'Standard', price: '₹2,000/mo' },
              { id: 'pro', name: 'Pro Plan', price: '₹3,000/mo' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCustomPlan(p.id as 'free' | 'standard' | 'pro')}
                style={{
                  padding: '10px 10px',
                  borderRadius: 10,
                  border: customPlan === p.id ? '2px solid var(--accent-primary)' : '1px solid rgba(255,255,255,0.1)',
                  background: customPlan === p.id ? 'rgba(129, 140, 248, 0.14)' : 'rgba(255,255,255,0.02)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: 'var(--accent-primary)', marginTop: 2 }}>{p.price}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Access Mode / Status */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            2. Access Status
          </label>
          <div className="tf-grid-2" style={{ gap: 8 }}>
            {[
              { id: 'active', label: 'Active Subscription' },
              { id: 'trialing', label: 'Trialing Access' },
              { id: 'lifetime', label: '👑 Lifetime VIP (No Expiry)' },
              { id: 'expired', label: 'Force Expire Now' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setCustomStatus(s.id as typeof customStatus)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 10,
                  border: customStatus === s.id ? '2px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                  background: customStatus === s.id ? 'rgba(251, 191, 36, 0.12)' : 'rgba(255,255,255,0.02)',
                  color: customStatus === s.id ? '#fbbf24' : 'var(--text-secondary)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Custom No. of Days */}
        {customStatus !== 'lifetime' && customStatus !== 'expired' && (
          <div style={{ marginBottom: 18, padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              3. Custom Duration (Number of Days)
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <button
                type="button"
                onClick={() => setCustomMode('set_from_now')}
                style={{
                  flex: '1 1 160px',
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: customMode === 'set_from_now' ? '1px solid var(--accent-primary)' : '1px solid rgba(255,255,255,0.1)',
                  background: customMode === 'set_from_now' ? 'rgba(129,140,248,0.15)' : 'transparent',
                  color: customMode === 'set_from_now' ? '#fff' : 'var(--text-muted)',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                Set N days from today
              </button>
              <button
                type="button"
                onClick={() => setCustomMode('add_days')}
                style={{
                  flex: '1 1 160px',
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: customMode === 'add_days' ? '1px solid var(--accent-primary)' : '1px solid rgba(255,255,255,0.1)',
                  background: customMode === 'add_days' ? 'rgba(129,140,248,0.15)' : 'transparent',
                  color: customMode === 'add_days' ? '#fff' : 'var(--text-muted)',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                Add N days to current expiry
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {[7, 14, 30, 45, 60, 90, 180, 365].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomDays(preset)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: customDays === preset ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                    background: customDays === preset ? 'rgba(251,191,36,0.18)' : 'rgba(255,255,255,0.03)',
                    color: customDays === preset ? '#fbbf24' : 'var(--text-secondary)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {preset}d
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <input
                type="number"
                min={1}
                max={36500}
                value={customDays}
                onChange={(e) => setCustomDays(Math.max(1, parseInt(e.target.value || '1', 10)))}
                style={{
                  width: 110,
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.15)',
                  background: 'rgba(0,0,0,0.35)',
                  color: 'var(--text-primary)',
                  fontSize: 14,
                  fontWeight: 600,
                }}
              />
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                days → Expires on <strong style={{ color: '#4ade80' }}>{customExpiryPreview}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Optional Admin Note */}
        <div style={{ marginBottom: 22 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
            Admin Note (optional audit reason)
          </label>
          <input
            type="text"
            placeholder="e.g. Custom 45-day enterprise trial / Partner grant"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.12)',
              background: 'rgba(255,255,255,0.03)',
              color: 'var(--text-primary)',
              fontSize: 13,
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: '9px 16px',
              color: 'var(--text-muted)',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              void onApply({
                plan: customPlan,
                status: customStatus === 'lifetime' ? 'active' : customStatus,
                days: Math.max(1, Number(customDays) || 1),
                mode: customMode,
                isLifetime: customStatus === 'lifetime',
                note: customNote,
              })
            }
            disabled={actionLoading !== null}
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              border: 'none',
              borderRadius: 8,
              padding: '9px 20px',
              color: '#fff',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Apply Access Update
          </button>
        </div>
      </div>
    </div>
  );
}
