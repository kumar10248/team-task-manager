'use client';
import { useState } from 'react';
import { AdminUser, AccessScope, AppPageKey } from '@/lib/api';
import { ALL_APP_PAGES, ALL_PAGE_KEYS, getUserAllowedPages } from '@/lib/pageAccess';
import { getSubBadge } from './adminShared';
import { Sparkles, Layers, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';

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
  const [accessScope, setAccessScope] = useState<AccessScope>(() =>
    editingUser.accessScope === 'custom' ? 'custom' : 'all'
  );
  const [allowedPages, setAllowedPages] = useState<AppPageKey[]>(() =>
    getUserAllowedPages(editingUser)
  );

  const togglePage = (key: AppPageKey) => {
    setAllowedPages((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto p-6 sm:max-w-[37.1429rem]">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <Layers size={18} className="text-primary" />
            Page-Wise Access Control
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Choose which workspace pages <strong className="text-foreground">{editingUser.name}</strong> ({editingUser.email}) can access.
          </DialogDescription>
        </DialogHeader>

        <Alert className="border-primary/20 bg-primary/8 py-2 text-foreground">
          <ShieldCheck className="size-4 text-primary" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground">
            <span>Unlocks selected pages only • Never activates a subscription</span>
            {getSubBadge(editingUser.subscription, editingUser.accessScope)}
          </AlertDescription>
        </Alert>

        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground">
            Access Mode
          </Label>
          <div className="tf-grid-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAccessScope('all');
                setAllowedPages([...ALL_PAGE_KEYS]);
              }}
              className={`h-auto cursor-pointer flex-col items-start justify-start gap-0 whitespace-normal rounded-xl border p-3 text-left font-normal transition-colors ${
                accessScope === 'all'
                  ? 'border-primary bg-primary/8 text-primary ring-1 ring-primary hover:bg-primary/8'
                  : 'border-border bg-surface text-muted-foreground hover:border-[var(--color-border-strong)] hover:bg-page'
              }`}
            >
              <div className="flex items-center gap-1.5 text-sm font-medium">
                <Sparkles size={14} /> Everything (All Pages)
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                Full access to all {ALL_PAGE_KEYS.length} workspace pages
              </div>
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={() => setAccessScope('custom')}
              className={`h-auto cursor-pointer flex-col items-start justify-start gap-0 whitespace-normal rounded-xl border p-3 text-left font-normal transition-colors ${
                accessScope === 'custom'
                  ? 'border-primary bg-primary/8 text-primary ring-1 ring-primary hover:bg-primary/8'
                  : 'border-border bg-surface text-muted-foreground hover:border-[var(--color-border-strong)] hover:bg-page'
              }`}
            >
              <div className="flex items-center gap-1.5 text-sm font-medium">
                <Layers size={14} /> Page-Wise Custom
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {accessScope === 'custom'
                  ? `${allowedPages.length} of ${ALL_PAGE_KEYS.length} pages enabled`
                  : 'Select specific pages individually'}
              </div>
            </Button>
          </div>
        </div>

        {accessScope === 'custom' && (
          <div className="rounded-xl border border-border bg-page p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAccessScope('all');
                    setAllowedPages([...ALL_PAGE_KEYS]);
                  }}
                >
                  Grant Everything
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAllowedPages(['dashboard', 'projects', 'tasks'])}
                >
                  Core Work Only
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAllowedPages([])}
                >
                  Clear All
                </Button>
              </div>
              <span className="text-xs text-muted-foreground">
                {allowedPages.length}/{ALL_PAGE_KEYS.length} selected
              </span>
            </div>

            <div className="tf-grid-2 gap-2">
              {ALL_APP_PAGES.map((page) => {
                const checked = allowedPages.includes(page.key);
                return (
                  <Label
                    key={page.key}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-left font-normal leading-normal transition-colors ${
                      checked
                        ? 'border-primary/30 bg-primary/8 text-foreground'
                        : 'border-border bg-surface text-muted-foreground hover:border-[var(--color-border-strong)] hover:bg-page'
                    }`}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => togglePage(page.key)}
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{page.label}</span>
                      <span className="block text-xs leading-tight text-muted-foreground">{page.href}</span>
                    </span>
                  </Label>
                );
              })}
            </div>

            {allowedPages.length === 0 && (
              <div className="mt-2 text-xs text-warning-strong">
                0 pages selected — user will see the Page Access Restricted notice until you enable pages or select Everything.
              </div>
            )}
          </div>
        )}

        <DialogFooter className="mt-2 bg-transparent border-t-0 p-0 mx-0 mb-0">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() =>
              void onApply({
                accessScope,
                allowedPages: accessScope === 'all' ? [...ALL_PAGE_KEYS] : allowedPages,
              })
            }
            disabled={actionLoading !== null}
          >
            Save Page Access
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
