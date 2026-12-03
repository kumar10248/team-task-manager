'use client';
import { useState, useRef, useId } from 'react';
import { AdminUser, AccessScope, AppPageKey } from '@/lib/api';
import { ALL_APP_PAGES, ALL_PAGE_KEYS, getUserAllowedPages } from '@/lib/pageAccess';
import { useFocusTrap } from '@/lib/useFocusTrap';
import { getSubBadge } from './adminShared';
import { X, CheckSquare, Square, Sparkles, Layers, ShieldCheck } from 'lucide-react';

interface PageAccessModalProps {
  user: AdminUser;
  actionLoading: string | null;
  onClose: () => void;
  onApply: (payload: {
    accessScope: AccessScope;
    allowedPages: AppPageKey[];
  }) => void | Promise<void>;
}

export default function PageAccessModal({
  user: editingUser,
  actionLoading,
  onClose,
  onApply,
}: PageAccessModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const [accessScope, setAccessScope] = useState<AccessScope>(() =>
    editingUser.accessScope === 'custom' ? 'custom' : 'all'
  );
  const [allowedPages, setAllowedPages] = useState<AppPageKey[]>(() =>
    getUserAllowedPages(editingUser)
  );

  useFocusTrap({
    containerRef: dialogRef,
    isOpen: true,
    onClose,
  });

  const togglePage = (key: AppPageKey) => {
    setAllowedPages((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 12,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="tf-card-pad"
        style={{
          background: 'var(--bg-surface)',
          backgroundColor: '#0f1018',
          border: '1px solid var(--bg-border)',
          borderRadius: 20,
          maxWidth: 520,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
          outline: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 id={titleId} style={{ fontFamily: 'Fraunces, serif', fontSize: 21, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={19} color="#38bdf8" />
            Page-Wise Access Control
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', margin: '0 0 12px' }}>
          Choose which workspace pages <strong>{editingUser.name}</strong> ({editingUser.email}) can access.
        </p>

        {/* Subscription non-modification notice */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: '9px 12px',
            borderRadius: 10,
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.22)',
            marginBottom: 18,
            fontSize: 12,
            color: '#bae6fd',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} color="#38bdf8" />
            Unlocks selected pages only • Never activates a subscription
          </span>
          {getSubBadge(editingUser.subscription, editingUser.accessScope)}
        </div>

        {/* Mode Toggle: Everything vs Page-Wise */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Access Mode
          </label>
          <div className="tf-grid-2" style={{ gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                setAccessScope('all');
                setAllowedPages([...ALL_PAGE_KEYS]);
              }}
              style={{
                padding: '11px 12px',
                borderRadius: 10,
                border: accessScope === 'all' ? '2px solid #4ade80' : '1px solid rgba(255,255,255,0.1)',
                background: accessScope === 'all' ? 'rgba(74, 222, 128, 0.12)' : 'rgba(255,255,255,0.02)',
                color: accessScope === 'all' ? '#4ade80' : 'var(--text-secondary)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                <Sparkles size={14} /> Everything (All Pages)
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                Full access to all {ALL_PAGE_KEYS.length} workspace pages
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAccessScope('custom')}
              style={{
                padding: '11px 12px',
                borderRadius: 10,
                border: accessScope === 'custom' ? '2px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
                background: accessScope === 'custom' ? 'rgba(56, 189, 248, 0.12)' : 'rgba(255,255,255,0.02)',
                color: accessScope === 'custom' ? '#38bdf8' : 'var(--text-secondary)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                <Layers size={14} /> Page-Wise Custom
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                {accessScope === 'custom'
                  ? `${allowedPages.length} of ${ALL_PAGE_KEYS.length} pages enabled`
                  : 'Select specific pages individually'}
              </div>
            </button>
          </div>
        </div>

        {/* Page Selector when Page-Wise Custom is chosen */}
        {accessScope === 'custom' && (
          <div style={{ marginBottom: 20, padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    setAccessScope('all');
                    setAllowedPages([...ALL_PAGE_KEYS]);
                  }}
                  style={{
                    padding: '4px 9px',
                    borderRadius: 6,
                    border: '1px solid rgba(74, 222, 128, 0.3)',
                    background: 'rgba(74, 222, 128, 0.1)',
                    color: '#4ade80',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Grant Everything
                </button>
                <button
                  type="button"
                  onClick={() => setAllowedPages(['dashboard', 'projects', 'tasks'])}
                  style={{
                    padding: '4px 9px',
                    borderRadius: 6,
                    border: '1px solid rgba(129, 140, 248, 0.3)',
                    background: 'rgba(129, 140, 248, 0.1)',
                    color: '#a5b4fc',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Core Work Only
                </button>
                <button
                  type="button"
                  onClick={() => setAllowedPages([])}
                  style={{
                    padding: '4px 9px',
                    borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.03)',
                    color: 'var(--text-muted)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Clear All
                </button>
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {allowedPages.length}/{ALL_PAGE_KEYS.length} selected
              </span>
            </div>

            <div className="tf-grid-2" style={{ gap: 8 }}>
              {ALL_APP_PAGES.map((page) => {
                const checked = allowedPages.includes(page.key);
                return (
                  <button
                    key={page.key}
                    type="button"
                    onClick={() => togglePage(page.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '9px 10px',
                      borderRadius: 8,
                      border: checked ? '1px solid rgba(56, 189, 248, 0.4)' : '1px solid rgba(255,255,255,0.08)',
                      background: checked ? 'rgba(56, 189, 248, 0.1)' : 'rgba(255,255,255,0.02)',
                      color: checked ? 'var(--text-primary)' : 'var(--text-muted)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ marginTop: 1, color: checked ? '#38bdf8' : 'var(--text-muted)', flexShrink: 0 }}>
                      {checked ? <CheckSquare size={15} /> : <Square size={15} />}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{page.label}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.3 }}>
                        {page.href}
                      </div>
                    </span>
                  </button>
                );
              })}
            </div>

            {allowedPages.length === 0 && (
              <div style={{ marginTop: 8, fontSize: 11, color: '#fbbf24' }}>
                0 pages selected — user will see the Page Access Restricted notice until you enable pages or select Everything.
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: '9px 16px',
              color: 'var(--text-muted)',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              void onApply({
                accessScope,
                allowedPages: accessScope === 'all' ? [...ALL_PAGE_KEYS] : allowedPages,
              })
            }
            disabled={actionLoading !== null}
            style={{
              background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
              border: 'none',
              borderRadius: 8,
              padding: '9px 20px',
              color: '#fff',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Save Page Access
          </button>
        </div>
      </div>
    </div>
  );
}
