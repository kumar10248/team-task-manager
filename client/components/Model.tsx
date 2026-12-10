'use client';
import { ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
}

export default function Modal({ title, onClose, children, width = 480 }: ModalProps) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--tf-glass-edge)] bg-popover p-6 shadow-[var(--shadow-popover)] backdrop-blur-2xl sm:max-w-none"
        style={{ maxWidth: width }}
      >
        <DialogHeader className="border-b border-[var(--color-border)] pb-4 pr-8">
          <DialogTitle className="text-lg font-semibold text-[var(--color-text)]">
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="pt-2">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
