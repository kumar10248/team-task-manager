'use client';
import { useCallback, useEffect, useState } from 'react';
import { Ban, Pencil, Plus, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { adminApi, type StaffAdmin } from '@/lib/api';
import { ADMIN_ACTION_LABELS, ADMIN_SECTIONS, normalizeAdminPermissions } from '@/lib/adminConfig';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import AdminFormModal, { type AdminFormValues } from '@/components/super-admin/AdminFormModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function formatDate(value?: string) {
  if (!value) return 'Never';
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Short per-page summary like "Users: View, Edit". */
function PermissionChips({ admin }: { admin: StaffAdmin }) {
  const perms = normalizeAdminPermissions(admin.adminPermissions);
  const granted = ADMIN_SECTIONS.filter((s) => perms[s.key].read);
  if (!granted.length) {
    return <span className="text-xs text-danger">No pages yet</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {granted.map((s) => {
        const actions = s.actions.filter((a) => perms[s.key][a]);
        const full = actions.length === s.actions.length;
        return (
          <span
            key={s.key}
            title={actions.map((a) => ADMIN_ACTION_LABELS[a]).join(', ')}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-xs text-foreground"
          >
            {s.label}
            <span className="text-muted-foreground">
              {full ? '· Full' : `· ${actions.map((a) => ADMIN_ACTION_LABELS[a]).join(', ')}`}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export default function AdminAdminsClient({ initialAdmins = null }: { initialAdmins?: StaffAdmin[] | null }) {
  const toast = useToast();
  const [admins, setAdmins] = useState<StaffAdmin[]>(initialAdmins || []);
  const [loading, setLoading] = useState(!initialAdmins);
  const [formTarget, setFormTarget] = useState<StaffAdmin | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffAdmin | null>(null);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getAdmins();
      if (res.success) setAdmins(res.admins || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load admins', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (initialAdmins) return;
    const timer = setTimeout(() => void loadAdmins(), 0);
    return () => clearTimeout(timer);
  }, [initialAdmins, loadAdmins]);

  const handleSubmit = async (values: AdminFormValues) => {
    setSaving(true);
    try {
      if (formTarget === 'new') {
        const res = await adminApi.createAdmin(values);
        setAdmins((prev) => [res.admin, ...prev]);
        toast(res.message || 'Admin created', 'success');
      } else if (formTarget) {
        const res = await adminApi.updateAdmin(formTarget._id, {
          name: values.name,
          permissions: values.permissions,
          ...(values.password ? { password: values.password } : {}),
        });
        setAdmins((prev) => prev.map((a) => (a._id === res.admin._id ? res.admin : a)));
        toast(res.message || 'Admin updated', 'success');
      }
      setFormTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save admin', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (admin: StaffAdmin) => {
    setBusyId(admin._id);
    try {
      const res = await adminApi.updateAdmin(admin._id, { isActive: !admin.isActive });
      setAdmins((prev) => prev.map((a) => (a._id === res.admin._id ? res.admin : a)));
      toast(res.admin.isActive ? `${admin.name} can sign in again` : `${admin.name} is deactivated`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update admin', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    try {
      const res = await adminApi.deleteAdmin(deleteTarget._id);
      setAdmins((prev) => prev.filter((a) => a._id !== deleteTarget._id));
      toast(res.message || 'Admin deleted', 'success');
      setDeleteTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete admin', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[97.1429rem]">
      <AdminPageHeader
        section="Admins & Roles"
        title="Admins & Roles"
        description="Create admin accounts and choose, page by page, what each admin can view, create, edit and delete."
        onRefresh={() => void loadAdmins()}
        refreshing={loading}
        actions={
          <Button type="button" onClick={() => setFormTarget('new')}>
            <Plus className="size-3.5" /> Create admin
          </Button>
        }
      />

      <Card>
        <CardContent className="tf-card-pad">
          {admins.length === 0 && !loading ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10">
                <ShieldCheck size={22} className="text-primary" />
              </div>
              <div className="text-base font-semibold text-foreground">No admins yet</div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Create an admin to share the work: give them only the pages and actions they need.
              </p>
              <Button type="button" onClick={() => setFormTarget('new')}>
                <Plus className="size-3.5" /> Create admin
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Admin</TableHead>
                  <TableHead className="px-4">Access</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4">Last sign-in</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {admins.map((admin) => (
                  <TableRow key={admin._id}>
                    <TableCell className="px-4 py-3">
                      <div className="font-medium text-foreground">{admin.name}</div>
                      <div className="text-xs text-muted-foreground">{admin.email}</div>
                    </TableCell>
                    <TableCell className="max-w-[30rem] whitespace-normal px-4 py-3">
                      <PermissionChips admin={admin} />
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {admin.isActive ? (
                        <Badge className="bg-success-soft text-xs font-medium text-success-strong">Active</Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs font-medium text-muted-foreground">Deactivated</Badge>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-muted-foreground">{formatDate(admin.lastLogin)}</TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button type="button" size="xs" variant="outline" onClick={() => setFormTarget(admin)}>
                          <Pencil className="size-3" /> Edit access
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          onClick={() => void toggleActive(admin)}
                          disabled={busyId === admin._id}
                          title={admin.isActive ? 'Deactivate (blocks sign-in)' : 'Activate'}
                          aria-label={admin.isActive ? `Deactivate ${admin.name}` : `Activate ${admin.name}`}
                        >
                          {admin.isActive ? <Ban className="size-3" /> : <UserCheck className="size-3 text-success-strong" />}
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(admin)}
                          disabled={busyId === admin._id}
                          title="Delete admin"
                          aria-label={`Delete ${admin.name}`}
                          className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {formTarget && (
        <AdminFormModal
          admin={formTarget === 'new' ? null : formTarget}
          saving={saving}
          onClose={() => setFormTarget(null)}
          onSubmit={handleSubmit}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete admin?"
        message={
          <>
            <strong>{deleteTarget?.name}</strong> ({deleteTarget?.email}) will lose admin access and their account will be removed. This cannot be undone.
          </>
        }
        confirmText="Delete admin"
        variant="danger"
        isLoading={busyId === deleteTarget?._id}
        hideDeletePolicyHint
      />
    </div>
  );
}
