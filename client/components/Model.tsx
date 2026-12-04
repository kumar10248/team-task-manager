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
        className="w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto border border-border/80 bg-[#0e0e14]/95 p-6 shadow-2xl backdrop-blur-2xl sm:max-w-none"
        style={{ maxWidth: width }}
      >
        <DialogHeader className="border-b border-border/70 pb-4 pr-8">
          <DialogTitle className="font-display text-lg font-medium tracking-tight text-foreground">
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="pt-2">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
