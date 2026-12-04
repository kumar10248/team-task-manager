'use client';
import { ReactNode } from 'react';
import { AlertTriangle, Trash2, UserMinus, Loader2, ShieldAlert, ArchiveRestore } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
  iconType?: 'trash' | 'alert' | 'user-minus';
  isLoading?: boolean;
  width?: number;
  hideDeletePolicyHint?: boolean;
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  iconType = 'trash',
  isLoading = false,
  width = 440,
  hideDeletePolicyHint = false,
}: ConfirmModalProps) {
  const { user } = useAuth();

  const isDanger = variant === 'danger';
  const isWarning = variant === 'warning';

  const accentColor = isDanger ? '#ef4444' : isWarning ? '#f59e0b' : 'var(--accent-primary)';
  const IconComponent =
    iconType === 'user-minus' ? UserMinus : iconType === 'alert' ? AlertTriangle : Trash2;

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
    >
      <AlertDialogContent
        className="w-[calc(100%-2rem)] overflow-hidden border border-border/80 bg-[#0f0f16]/95 p-0 shadow-2xl backdrop-blur-2xl sm:max-w-none"
        style={{
          maxWidth: width,
          borderColor: isDanger
            ? 'rgba(239, 68, 68, 0.35)'
            : isWarning
            ? 'rgba(245, 158, 11, 0.35)'
            : undefined,
        }}
      >
        <div style={{ height: 3, background: accentColor, boxShadow: `0 0 10px ${accentColor}` }} />

        <div className="p-6">
          <AlertDialogHeader className="flex-row items-start gap-4 text-left sm:place-items-start sm:text-left">
            <div
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border"
              style={{
                background: isDanger
                  ? 'rgba(239, 68, 68, 0.12)'
                  : isWarning
                  ? 'rgba(245, 158, 11, 0.12)'
                  : 'rgba(129, 140, 248, 0.12)',
                borderColor: isDanger
                  ? 'rgba(239, 68, 68, 0.3)'
                  : isWarning
                  ? 'rgba(245, 158, 11, 0.3)'
                  : 'rgba(129, 140, 248, 0.3)',
              }}
            >
              <IconComponent size={20} color={accentColor} />
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <AlertDialogTitle className="font-display text-lg font-semibold text-foreground">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
                {message}
              </AlertDialogDescription>
            </div>
          </AlertDialogHeader>

          {!hideDeletePolicyHint &&
            variant === 'danger' &&
            (iconType === 'trash' || iconType === 'user-minus') && (
              <Alert
                className="mt-4 border"
                style={{
                  background: user?.isSuperAdmin
                    ? 'rgba(239, 68, 68, 0.1)'
                    : 'rgba(99, 102, 241, 0.1)',
                  borderColor: user?.isSuperAdmin
                    ? 'rgba(239, 68, 68, 0.25)'
                    : 'rgba(99, 102, 241, 0.25)',
                  color: user?.isSuperAdmin ? '#fca5a5' : '#c7d2fe',
                }}
              >
                {user?.isSuperAdmin ? <ShieldAlert className="size-4" /> : <ArchiveRestore className="size-4" />}
                <AlertDescription className="text-xs leading-relaxed text-current">
                  {user?.isSuperAdmin ? (
                    <span>
                      <strong>Super Admin Action:</strong> Deleting as Super Admin will{' '}
                      <strong>permanently delete</strong> this item and it cannot be restored.
                    </span>
                  ) : (
                    <span>
                      <strong>Soft Delete:</strong> This item will be moved to Trash. Only a{' '}
                      <strong>Super Admin</strong> can restore it later.
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}

          <AlertDialogFooter className="mt-6 -mx-6 -mb-6 bg-muted/40 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
            >
              {cancelText}
            </Button>
            <Button
              type="button"
              variant={isDanger ? 'destructive' : 'default'}
              onClick={onConfirm}
              disabled={isLoading}
              className={
                isDanger
                  ? 'bg-red-600 text-white hover:bg-red-500 dark:bg-red-600 dark:hover:bg-red-500'
                  : isWarning
                  ? 'bg-amber-600 text-white hover:bg-amber-500'
                  : ''
              }
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Processing…</span>
                </>
              ) : (
                confirmText
              )}
            </Button>
          </AlertDialogFooter>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
