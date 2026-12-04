'use client';
import { useState, useMemo } from 'react';
import { AdminUser } from '@/lib/api';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto border border-border/80 bg-[#0f1018]/95 p-6 shadow-2xl backdrop-blur-2xl sm:max-w-[520px]">
        <DialogHeader className="pr-8">
          <DialogTitle className="font-display text-[21px] text-foreground">
            Customize User Access
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            Grant a custom subscription of N days for <strong className="text-foreground">{editingUser.name}</strong> ({editingUser.email}). Logged in history as a Super Admin custom grant (₹0 — does not increase Estimated MRR) and unlocks all pages automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            1. Plan Tier
          </Label>
          <div className="tf-grid-3 gap-2">
            {[
              { id: 'free', name: 'Free Trial', price: '₹0' },
              { id: 'standard', name: 'Standard', price: '₹2,000/mo' },
              { id: 'pro', name: 'Pro Plan', price: '₹3,000/mo' },
            ].map((p) => (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                onClick={() => setCustomPlan(p.id as 'free' | 'standard' | 'pro')}
                className={`h-auto cursor-pointer flex-col items-start justify-start gap-0 whitespace-normal rounded-xl border p-2.5 text-left font-normal transition-colors ${
                  customPlan === p.id
                    ? 'border-2 border-primary bg-indigo-400/15'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                }`}
              >
                <div className="text-[13px] font-semibold text-foreground">{p.name}</div>
                <div className="mt-0.5 text-[11px] text-primary">{p.price}</div>
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            2. Access Status
          </Label>
          <div className="tf-grid-2 gap-2">
            {[
              { id: 'active', label: 'Active Subscription' },
              { id: 'trialing', label: 'Trialing Access' },
              { id: 'lifetime', label: '👑 Lifetime VIP (No Expiry)' },
              { id: 'expired', label: 'Force Expire Now' },
            ].map((s) => (
              <Button
                key={s.id}
                type="button"
                variant="ghost"
                onClick={() => setCustomStatus(s.id as typeof customStatus)}
                className={`h-auto cursor-pointer justify-start whitespace-normal rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  customStatus === s.id
                    ? 'border-2 border-amber-400 bg-amber-400/15 text-amber-400'
                    : 'border-white/10 bg-white/[0.02] text-muted-foreground hover:border-white/20'
                }`}
              >
                {s.label}
              </Button>
            ))}
          </div>
        </div>

        {customStatus !== 'lifetime' && customStatus !== 'expired' && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              3. Custom Duration (Number of Days)
            </Label>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCustomMode('set_from_now')}
                className={`flex-1 basis-[160px] ${
                  customMode === 'set_from_now'
                    ? 'border-primary bg-indigo-400/15 text-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                Set N days from today
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCustomMode('add_days')}
                className={`flex-1 basis-[160px] ${
                  customMode === 'add_days'
                    ? 'border-primary bg-indigo-400/15 text-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                Add N days to current expiry
              </Button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[7, 14, 30, 45, 60, 90, 180, 365].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setCustomDays(preset)}
                  className={
                    customDays === preset
                      ? 'border-amber-400 bg-amber-400/20 font-semibold text-amber-400'
                      : 'border-white/10 bg-white/[0.03] text-muted-foreground'
                  }
                >
                  {preset}d
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="number"
                min={1}
                max={36500}
                value={customDays}
                onChange={(e) => setCustomDays(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="h-9 w-28 bg-black/35 font-semibold"
              />
              <span className="text-xs text-muted-foreground">
                days → Expires on <strong className="text-emerald-400">{customExpiryPreview}</strong>
              </span>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="custom-sub-note" className="text-xs font-semibold text-muted-foreground">
            Admin Note (optional audit reason)
          </Label>
          <Input
            id="custom-sub-note"
            type="text"
            placeholder="e.g. Custom 45-day enterprise trial / Partner grant"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            className="h-9 bg-white/[0.03] text-[13px]"
          />
        </div>

        <DialogFooter className="mt-2 bg-transparent border-t-0 p-0 mx-0 mb-0">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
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
            style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
          >
            Apply Access Update
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
