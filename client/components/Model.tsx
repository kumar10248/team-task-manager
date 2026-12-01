'use client';
import { useId, useRef, ReactNode } from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '@/lib/useFocusTrap';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
}

export default function Modal({ title, onClose, children, width = 480 }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useFocusTrap({
    containerRef: dialogRef,
    isOpen: true,
    onClose,
  });

  return (
    <div onClick={onClose} className="tf-modal-backdrop">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="tf-modal-card animate-slide-up"
        style={{ maxWidth: width }}
      >
        <div className="tf-modal-header">
          <h2 id={titleId} className="tf-modal-title">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="tf-modal-close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="tf-modal-body">{children}</div>
      </div>
    </div>
  );
}
