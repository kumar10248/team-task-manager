'use client';
import { useState, createContext, useContext, useCallback, ReactNode } from 'react';
import { CheckCircle, XCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

type ToastType = 'success' | 'error';
type ToastFn   = (message: string, type?: ToastType) => void;

interface ToastItem { id: number; message: string; type: ToastType }

const ToastContext = createContext<ToastFn | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback<ToastFn>((message, type = 'success') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div style={{ position:'fixed', bottom:'calc(24px + var(--tf-bottom-offset, 0px))', right:24, display:'flex', flexDirection:'column', gap:8, zIndex:9998 }}>
        {toasts.map((t) => (
          <div key={t.id} className="animate-slide-up" style={{
            background:'var(--tf-glass-elevated)', border:'1px solid var(--tf-glass-edge)',
            backdropFilter:'blur(20px) saturate(180%)', WebkitBackdropFilter:'blur(20px) saturate(180%)',
            borderRadius:12, padding:'12px 16px', display:'flex', alignItems:'center', gap:12,
            minWidth:260, boxShadow:'var(--shadow-popover)',
          }}>
            {t.type === 'error'
              ? <XCircle size={16} color="var(--color-danger)" className="shrink-0" />
              : <CheckCircle size={16} color="var(--color-success)" className="shrink-0" />}
            <span style={{ fontSize:14, color:'var(--color-text)' }}>{t.message}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Dismiss notification"
              onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
              className="ml-auto text-[var(--color-text-muted)]"
            >
              <X size={14} />
            </Button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}