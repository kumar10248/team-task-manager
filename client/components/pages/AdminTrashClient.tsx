'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { adminApi, TrashItem, TrashSummary } from '@/lib/api';
import { buildUrlWithParams } from '@/lib/urlNav';
import { useToast } from '@/components/Toast';
import { useAdminCan } from '@/lib/useAdminCan';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import TrashTab from '@/components/super-admin/TrashTab';
import { TRASH_TYPE_LABELS } from '@/components/super-admin/adminShared';

export default function AdminTrashClient({
  initialItems,
  initialSummary = null,
  initialTypeFilter = 'all',
}: {
  initialItems?: TrashItem[] | null;
  initialSummary?: TrashSummary | null;
  initialTypeFilter?: string;
} = {}) {
  const searchParams = useSearchParams();
  const toast = useToast();
  const can = useAdminCan();
  const [trashItems, setTrashItems] = useState<TrashItem[]>(initialItems || []);
  const [trashSummary, setTrashSummary] = useState<TrashSummary | null>(initialSummary);
  const trashTypeFilter = searchParams?.get('type') || initialTypeFilter || 'all';
  const [trashSearch, setTrashSearch] = useState('');
  const [loading, setLoading] = useState(!initialItems);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [permanentTarget, setPermanentTarget] = useState<TrashItem | null>(null);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getTrash('all');
      if (res.success) {
        setTrashItems(res.items || []);
        setTrashSummary(res.summary || null);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load trash records', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadTrash();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadTrash]);

  const handleRestore = async (item: TrashItem) => {
    setActionLoading(item._id);
    try {
      const res = await adminApi.restoreTrashItem(item.type, item._id);
      if (res.success) {
        toast(res.message || 'Item restored successfully!', 'success');
        await loadTrash();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to restore item', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const confirmPermanentDelete = async () => {
    if (!permanentTarget) return;
    setActionLoading(permanentTarget._id);
    try {
      const res = await adminApi.permanentDeleteTrashItem(permanentTarget.type, permanentTarget._id);
      if (res.success) {
        toast(res.message, 'success');
        setPermanentTarget(null);
        await loadTrash();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to permanently delete item', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredTrash = useMemo(() => {
    return trashItems.filter((item) => {
      // Soft-deleted user accounts live in their own special Deleted Accounts tab (?type=user)
      if (trashTypeFilter === 'all' && item.type === 'user') return false;
      if (trashTypeFilter !== 'all' && item.type !== trashTypeFilter) return false;
      if (trashSearch.trim()) {
        const q = trashSearch.trim().toLowerCase();
        const hay = `${item.title} ${item.subtitle} ${item.projectName} ${item.deletedBy?.name || ''} ${item.deletedBy?.email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trashItems, trashTypeFilter, trashSearch]);

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="Trash & Recovery"
        title={`Trash & Recovery (${trashSummary?.total ?? trashItems.length})`}
        description="Restore soft-deleted workspaces, tasks, comments, docs, and accounts — or permanently purge them."
        onRefresh={() => void loadTrash()}
        refreshing={loading}
      />

      <TrashTab
        trashItems={trashItems}
        filteredTrash={filteredTrash}
        trashSummary={trashSummary}
        trashTypeFilter={trashTypeFilter}
        trashSearch={trashSearch}
        actionLoading={actionLoading}
        buildTrashTypeHref={(type) =>
          buildUrlWithParams('/admin/trash', searchParams?.toString() || '', {
            type: type === 'all' ? null : type,
          })
        }
        onTrashSearchChange={setTrashSearch}
        onRestoreItem={can('trash', 'update') ? handleRestore : undefined}
        onPermanentDeleteItem={can('trash', 'delete') ? setPermanentTarget : undefined}
      />

      <ConfirmModal
        isOpen={Boolean(permanentTarget)}
        title={permanentTarget?.type === 'user' ? 'Permanently Delete User Account' : 'Permanently Delete Item'}
        confirmText="Delete Forever"
        variant="danger"
        iconType="trash"
        isLoading={Boolean(actionLoading)}
        onClose={() => setPermanentTarget(null)}
        onConfirm={confirmPermanentDelete}
        message={
          permanentTarget?.type === 'user' ? (
            <>
              Permanently delete <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{permanentTarget.title}</strong> ({permanentTarget.subtitle})?
              Their account, attendance logs, check-ins, kudos, subscriptions, and solo projects will be permanently erased from the database.
            </>
          ) : (
            <>
              Permanently delete <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{permanentTarget?.title}</strong> (
              {permanentTarget ? TRASH_TYPE_LABELS[permanentTarget.type]?.label || permanentTarget.type : ''})?
              This action is irreversible and removes it from the database forever.
            </>
          )
        }
      />
    </div>
  );
}
