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
      <DialogContent className="w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto p-6 sm:max-w-[37.1429rem]">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-xl font-semibold text-foreground">
            Customize User Access
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Grant a custom subscription of N days for <strong className="text-foreground">{editingUser.name}</strong> ({editingUser.email}). Logged in history as a Super Admin custom grant (₹0 — does not increase Estimated MRR) and unlocks all pages automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground">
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
                className={`h-auto cursor-pointer flex-col items-start justify-start gap-0 whitespace-normal rounded-xl border p-3 text-left font-normal transition-colors ${
                  customPlan === p.id
                    ? 'border-primary bg-primary/8 ring-1 ring-primary hover:bg-primary/8'
                    : 'border-border bg-surface text-muted-foreground hover:border-[var(--color-border-strong)] hover:bg-page'
                }`}
              >
                <div className="text-sm font-medium text-foreground">{p.name}</div>
                <div className="mt-1 text-xs text-muted-foreground">{p.price}</div>
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground">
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
                className={`h-auto cursor-pointer justify-start whitespace-normal rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
                  customStatus === s.id
                    ? 'border-primary bg-primary/8 text-primary ring-1 ring-primary hover:bg-primary/8'
                    : 'border-border bg-surface text-muted-foreground hover:border-[var(--color-border-strong)] hover:bg-page'
                }`}
              >
                {s.label}
              </Button>
            ))}
          </div>
        </div>

        {customStatus !== 'lifetime' && customStatus !== 'expired' && (
          <div className="space-y-3 rounded-xl border border-border bg-page p-4">
            <Label className="text-sm font-medium text-foreground">
              3. Custom Duration (Number of Days)
            </Label>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCustomMode('set_from_now')}
                className={`flex-1 basis-[11.4286rem] ${
                  customMode === 'set_from_now'
                    ? 'border-primary bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary'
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
                className={`flex-1 basis-[11.4286rem] ${
                  customMode === 'add_days'
                    ? 'border-primary bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary'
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
                  size="sm"
                  variant="outline"
                  onClick={() => setCustomDays(preset)}
                  className={
                    customDays === preset
                      ? 'border-primary bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary'
                      : 'text-muted-foreground'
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
                className="h-9 w-28 font-medium"
              />
              <span className="text-xs text-muted-foreground">
                days → Expires on <strong className="font-medium text-foreground">{customExpiryPreview}</strong>
              </span>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="custom-sub-note" className="text-sm font-medium text-foreground">
            Admin Note (optional audit reason)
          </Label>
          <Input
            id="custom-sub-note"
            type="text"
            placeholder="e.g. Custom 45-day enterprise trial / Partner grant"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            className="h-9"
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
            
          >
            Apply Access Update
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
