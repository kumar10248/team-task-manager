'use client';
import { useState } from 'react';
import { Eye, ArrowLeft, Loader2, Shield } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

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
      className="sticky top-0 z-[1200] flex flex-wrap items-center justify-between gap-3 border-b px-6 py-2 text-[var(--color-warning-text)] backdrop-blur-md"
      style={{
        background: 'var(--color-warning-bg)',
        borderBottomColor: 'rgba(217, 119, 6, 0.3)',
      }}
    >
      <div className="flex items-center gap-3 text-sm">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface text-warning-strong">
          <Eye className="size-4" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">LIVE USER VIEW:</span>
          <span>
            Viewing Karyoflow exactly as <strong className="font-semibold">{user.name}</strong> ({user.email})
          </span>
          {user.isActive === false && (
            <Badge variant="danger">
              ACCOUNT SUSPENDED
            </Badge>
          )}
          {impersonator && (
            <span className="text-xs">
              • Signed in via Super Admin ({impersonator.name})
            </span>
          )}
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleExit}
        disabled={exiting}
      >
        {exiting ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowLeft className="size-3.5" />}
        <Shield className="size-3" />
        <span>{exiting ? 'Returning…' : 'Exit View & Return to Super Admin'}</span>
      </Button>
    </div>
  );
}
