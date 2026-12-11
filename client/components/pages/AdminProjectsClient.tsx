'use client';
import { useEffect, useState, useCallback } from 'react';
import { adminApi, AdminProject } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/lib/auth-context';
import { useAdminCan } from '@/lib/useAdminCan';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import ProjectsTab from '@/components/super-admin/ProjectsTab';

export default function AdminProjectsClient({
  initialProjects = null,
}: {
  initialProjects?: AdminProject[] | null;
} = {}) {
  const toast = useToast();
  const { user } = useAuth();
  const can = useAdminCan();
  const [projects, setProjects] = useState<AdminProject[]>(initialProjects || []);
  const [loading, setLoading] = useState(!initialProjects);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminProject | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getProjects();
      if (res.success) setProjects(res.projects || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load workspaces', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProjects();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  const confirmDeleteProject = async () => {
    if (!deleteTarget) return;
    setActionLoading(deleteTarget._id);
    try {
      const res = await adminApi.deleteProject(deleteTarget._id);
      if (res.success) {
        toast(res.message, 'success');
        setDeleteTarget(null);
        await loadProjects();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete workspace', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="Workspaces"
        title={`Platform Workspaces (${projects.length})`}
        description="Inspect every active project workspace, owner attribution, member headcount, and task totals."
        onRefresh={() => void loadProjects()}
        refreshing={loading}
      />

      <ProjectsTab
        projects={projects}
        actionLoading={actionLoading}
        onDeleteProject={can('projects', 'delete') ? setDeleteTarget : undefined}
        canOpenProject={Boolean(user?.isSuperAdmin)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Permanently Delete Workspace"
        confirmText="Delete Forever"
        variant="danger"
        iconType="trash"
        isLoading={Boolean(actionLoading)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteProject}
        message={
          <>
            Permanently delete <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{deleteTarget?.name}</strong>?
            All tasks, docs, sprint cycles, modules, meetings, and tickets inside it will be permanently erased.
          </>
        }
      />
    </div>
  );
}
