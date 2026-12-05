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

  const accentColor = isDanger ? 'var(--color-danger)' : isWarning ? 'var(--color-warning)' : 'var(--color-primary)';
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
        className="w-[calc(100%-2rem)] overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-0 shadow-[var(--shadow-popover)] sm:max-w-none"
        style={{ maxWidth: width }}
      >

        <div className="p-6">
          <AlertDialogHeader className="flex-row items-start gap-4 text-left sm:place-items-start sm:text-left">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: isDanger
                  ? 'var(--color-danger-bg)'
                  : isWarning
                  ? 'var(--color-warning-bg)'
                  : 'var(--color-primary-soft)',
              }}
            >
              <IconComponent size={20} color={accentColor} />
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <AlertDialogTitle className="text-base font-semibold text-[var(--color-text)]">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm leading-relaxed text-[var(--color-text-muted)]">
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
                    ? 'var(--color-danger-bg)'
                    : 'var(--color-primary-soft)',
                  borderColor: 'transparent',
                  color: user?.isSuperAdmin ? 'var(--color-danger-text)' : 'var(--color-primary)',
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

          <AlertDialogFooter className="mt-6 -mx-6 -mb-6 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-6 py-4">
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
