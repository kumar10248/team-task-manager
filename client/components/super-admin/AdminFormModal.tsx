'use client';
import { FormEvent, useState } from 'react';
import { Eye, EyeOff, KeyRound, UserCog } from 'lucide-react';
import type { AdminAction, AdminPermissions, AdminSection, StaffAdmin } from '@/lib/api';
import {
  ADMIN_ACTIONS,
  ADMIN_ACTION_LABELS,
  ADMIN_SECTIONS,
  emptyAdminPermissions,
  normalizeAdminPermissions,
} from '@/lib/adminConfig';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';

export interface AdminFormValues {
  name: string;
  email: string;
  password: string;
  permissions: AdminPermissions;
}

interface AdminFormModalProps {
  /** Existing admin to edit; omit to create a new one. */
  admin?: StaffAdmin | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: AdminFormValues) => void | Promise<void>;
}

/**
 * Create / edit a staff admin: account details plus a page × action
 * permission grid. Only actions that exist on a page are offered.
 */
export default function AdminFormModal({ admin, saving, onClose, onSubmit }: AdminFormModalProps) {
  const isEdit = Boolean(admin);
  const [name, setName] = useState(admin?.name || '');
  const [email, setEmail] = useState(admin?.email || '');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [permissions, setPermissions] = useState<AdminPermissions>(() =>
    admin ? normalizeAdminPermissions(admin.adminPermissions) : emptyAdminPermissions(),
  );
  const [error, setError] = useState('');

  const setFlag = (section: AdminSection, action: AdminAction, value: boolean) => {
    setPermissions((prev) => {
      const next = { ...prev, [section]: { ...prev[section], [action]: value } };
      const flags = next[section];
      // Any write needs read; turning read off clears the writes.
      if (action !== 'read' && value) flags.read = true;
      if (action === 'read' && !value) {
        flags.create = false;
        flags.update = false;
        flags.delete = false;
      }
      return next;
    });
  };

  const setSectionAll = (section: AdminSection, value: boolean) => {
    const meta = ADMIN_SECTIONS.find((s) => s.key === section);
    setPermissions((prev) => ({
      ...prev,
      [section]: {
        read: value && Boolean(meta?.actions.includes('read')),
        create: value && Boolean(meta?.actions.includes('create')),
        update: value && Boolean(meta?.actions.includes('update')),
        delete: value && Boolean(meta?.actions.includes('delete')),
      },
    }));
  };

  const setEverything = (value: boolean) => {
    setPermissions(() => {
      const next = emptyAdminPermissions();
      if (!value) return next;
      for (const section of ADMIN_SECTIONS) {
        for (const action of section.actions) next[section.key][action] = true;
      }
      return next;
    });
  };

  const sectionFull = (section: AdminSection) => {
    const meta = ADMIN_SECTIONS.find((s) => s.key === section);
    return Boolean(meta?.actions.every((a) => permissions[section][a]));
  };
  const grantedPages = ADMIN_SECTIONS.filter((s) => permissions[s.key].read).length;
  const allFull = ADMIN_SECTIONS.every((s) => sectionFull(s.key));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) return setError('Name must be at least 2 characters.');
    if (!isEdit && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if ((!isEdit || password) && password.length < 8) return setError('Password must be at least 8 characters.');
    if (grantedPages === 0) return setError('Give this admin access to at least one page.');
    await onSubmit({ name: name.trim(), email: email.trim().toLowerCase(), password, permissions });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto p-6 sm:max-w-[46rem]">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <UserCog size={18} className="text-primary" />
            {isEdit ? `Edit admin: ${admin?.name}` : 'Create admin'}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {isEdit
              ? 'Change which admin pages this admin can open and what they can do on each.'
              : 'The admin signs in at /admin/login with this email and password, and only sees the pages you allow.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="admin-name">Full name</Label>
              <Input id="admin-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Priya Sharma" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@company.com"
                disabled={isEdit}
                required={!isEdit}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="admin-password" className="flex items-center gap-1.5">
                <KeyRound size={13} /> {isEdit ? 'New password (leave empty to keep the current one)' : 'Password'}
              </Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEdit ? '••••••••' : 'At least 8 characters'}
                  autoComplete="new-password"
                  className="pr-11"
                  required={!isEdit}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-page p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-foreground">Page &amp; action permissions</div>
                <div className="text-xs text-muted-foreground">
                  {grantedPages} of {ADMIN_SECTIONS.length} pages allowed. Edit, Create or Delete also turns on View.
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <Switch checked={allFull} onCheckedChange={(v) => setEverything(Boolean(v))} aria-label="Grant full access to every page" />
                Full access
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Admin page</th>
                    {ADMIN_ACTIONS.map((action) => (
                      <th key={action} className="w-[4.5rem] pb-2 text-center font-medium">{ADMIN_ACTION_LABELS[action]}</th>
                    ))}
                    <th className="w-[3.5rem] pb-2 text-center font-medium">All</th>
                  </tr>
                </thead>
                <tbody>
                  {ADMIN_SECTIONS.map((section) => (
                    <tr key={section.key} className="align-middle">
                      <td className="border-t border-border py-2.5 pr-3">
                        <div className="font-medium text-foreground">{section.label}</div>
                        <div className="text-xs text-muted-foreground">
                          {section.actions.map((a) => section.actionHints[a]).filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      {ADMIN_ACTIONS.map((action) => {
                        const supported = section.actions.includes(action);
                        return (
                          <td key={action} className="border-t border-border py-2.5 text-center">
                            {supported ? (
                              <Checkbox
                                checked={permissions[section.key][action]}
                                onCheckedChange={(v) => setFlag(section.key, action, Boolean(v))}
                                aria-label={`${ADMIN_ACTION_LABELS[action]} on ${section.label}`}
                                title={section.actionHints[action]}
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground/60" title="Not available on this page">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="border-t border-border py-2.5 text-center">
                        <Switch
                          size="sm"
                          checked={sectionFull(section.key)}
                          onCheckedChange={(v) => setSectionAll(section.key, Boolean(v))}
                          aria-label={`Full access to ${section.label}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {error && <p className="text-sm font-medium text-danger">{error}</p>}

          <DialogFooter className="gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create admin'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
