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
      className="sticky top-0 z-[1200] flex flex-wrap items-center justify-between gap-3 border-b border-white/25 px-5 py-2.5 text-[#0b0b12] shadow-lg"
      style={{
        background: 'linear-gradient(90deg, rgba(245, 158, 11, 0.95), rgba(217, 119, 6, 0.95))',
      }}
    >
      <div className="flex items-center gap-2.5 text-[13px]">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#0b0b12]/15">
          <Eye className="size-4" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold">LIVE USER VIEW:</span>
          <span>
            Viewing TaskForge exactly as <strong>{user.name}</strong> ({user.email})
          </span>
          {user.isActive === false && (
            <Badge variant="destructive" className="bg-[#7f1d1d] text-[#fecaca] font-bold">
              ACCOUNT SUSPENDED
            </Badge>
          )}
          {impersonator && (
            <span className="text-xs opacity-85">
              • Signed in via Super Admin ({impersonator.name})
            </span>
          )}
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        onClick={handleExit}
        disabled={exiting}
        className="border border-amber-400/45 bg-[#0b0b12] font-bold text-amber-400 hover:bg-[#0b0b12]/90"
      >
        {exiting ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowLeft className="size-3.5" />}
        <Shield className="size-3" />
        <span>{exiting ? 'Returning…' : 'Exit View & Return to Super Admin'}</span>
      </Button>
    </div>
  );
}
