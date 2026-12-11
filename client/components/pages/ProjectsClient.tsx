'use client';
import { useEffect, useState, useRef, ReactElement, FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { projectsApi } from '@/lib/api';
import type { CreateProjectPayload, ProjectInvitation } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import Modal from '@/components/Model';
import ConfirmModal from '@/components/ConfirmModal';
import { ProjectsSkeleton } from '@/components/Skeletons';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Plus, FolderKanban, Trash2, ArrowRight, Archive, ArchiveRestore, CheckCircle2, UserPlus, Check, X, Lock, Send, RefreshCw } from 'lucide-react';

interface TaskStats { total: number; done: number }
interface Project {
  _id: string;
  name: string;
  description?: string;
  color?: string;
  status?: 'active' | 'archived' | 'completed';
  createdBy?: { _id: string; name?: string; email?: string } | string;
  myRole: 'admin' | 'member';
  taskStats?: TaskStats;
  hasActiveSubscription?: boolean;
}
interface ProjectForm { name: string; description: string; color: string }
interface FormField { key: keyof Pick<ProjectForm, 'name' | 'description'>; label: string; ph: string }

const COLORS: string[] = ['#f59e0b','#3b82f6','#22c55e','#ec4899','#8b5cf6','#ef4444','#06b6d4','#f97316'];
const FORM_FIELDS: FormField[] = [
  { key: 'name',        label: 'Project Name', ph: 'e.g. Marketing Campaign' },
  { key: 'description', label: 'Description',  ph: 'What is this project about?' },
];

interface ProjectCardProps {
  project: Project;
  currentUserId?: string;
  onDelete: (p: Project) => void;
  onArchive: (p: Project) => void;
  onRestore: (p: Project) => void;
  onComplete: (p: Project) => void;
}

function ProjectCard({ project, currentUserId, onDelete, onArchive, onRestore, onComplete }: ProjectCardProps): ReactElement {
  const total = project.taskStats?.total ?? 0;
  const done  = project.taskStats?.done  ?? 0;
  const pct   = total ? Math.round((done / total) * 100) : 0;
  const baseColor = project.color ?? 'var(--accent-primary)';
  const status = project.status || 'active';
  const ownerId = typeof project.createdBy === 'object' ? project.createdBy?._id : project.createdBy;
  const isOwner = Boolean(ownerId && currentUserId && ownerId === currentUserId);

  return (
    <Card
      className="relative gap-0 overflow-hidden rounded-xl border border-line bg-surface p-0 ring-0 transition-colors duration-150 hover:border-[var(--color-border-strong)]"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      {/* Top accent line (project colour) */}
      <div style={{ height: 4, background: baseColor }} />

      <CardContent className="p-6">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-page">
              <FolderKanban size={16} color={baseColor} />
            </div>
            <span className="truncate text-base font-semibold text-ink">
              {project.name}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {status !== 'active' && (
              <Badge
                variant={status === 'completed' ? 'success' : 'neutral'}
                className="capitalize"
              >
                {status}
              </Badge>
            )}
            <Badge variant="secondary" className={`badge badge-${project.myRole}`}>
              {isOwner ? 'owner' : project.myRole}
            </Badge>
            {project.hasActiveSubscription === false && (
              <Badge variant="danger" className="gap-1">
                <Lock className="w-3 h-3" /> Locked
              </Badge>
            )}
          </div>
        </div>

        {project.description && (
          <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{project.description}</p>
        )}

        <div className="mb-4 space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">{done}/{total} tasks</span>
            <span className="font-medium text-foreground">{pct}%</span>
          </div>
          <Progress value={pct} trackClassName="h-1.5 bg-[var(--color-neutral-soft)]" indicatorStyle={{ background: baseColor }} />
        </div>

        <div className="flex items-center justify-between gap-2">
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/projects/${project._id}`} />}
            className="gap-1.5"
          >
            Open <ArrowRight className="w-3.5 h-3.5" />
          </Button>
          {project.myRole === 'admin' && (
            <div className="flex items-center gap-1">
              {status !== 'completed' && status !== 'archived' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.preventDefault(); onComplete(project); }}
                  className="text-muted-foreground hover:bg-success-soft hover:text-success-strong"
                  title="Mark project completed"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </Button>
              )}
              {status === 'archived' ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.preventDefault(); onRestore(project); }}
                  className="text-muted-foreground hover:bg-primary/10 hover:text-brand"
                  title="Restore project from archive"
                >
                  <ArchiveRestore className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.preventDefault(); onArchive(project); }}
                  className="text-muted-foreground hover:bg-warning-soft hover:text-warning-strong"
                  title="Archive project"
                >
                  <Archive className="w-4 h-4" />
                </Button>
              )}
              {isOwner && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={(e) => { e.preventDefault(); onDelete(project); }}
                  className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
                  title="Delete project"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

type ProjectStatusFilter = 'active' | 'archived' | 'completed' | 'all';
const VALID_STATUS_TABS: ProjectStatusFilter[] = ['active', 'archived', 'completed', 'all'];

export default function ProjectsClient({
  initialProjects,
  initialInvitations,
  initialSentInvitations,
  initialStatusTab = 'active',
}: {
  initialProjects?: Project[] | null;
  initialInvitations?: ProjectInvitation[] | null;
  initialSentInvitations?: ProjectInvitation[] | null;
  initialStatusTab?: ProjectStatusFilter;
}): ReactElement {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast  = useToast();

  const [projects, setProjects]               = useState<Project[]>(initialProjects || []);
  const [invitations, setInvitations]         = useState<ProjectInvitation[]>(initialInvitations || []);
  const [sentInvitations, setSentInvitations] = useState<ProjectInvitation[]>(initialSentInvitations || []);
  const [respondingId, setRespondingId]       = useState<string | null>(null);
  const [respondingSentId, setRespondingSentId] = useState<string | null>(null);
  const [loading, setLoading]                 = useState(!initialProjects);
  const [showModal, setShowModal]             = useState(false);
  const [deleteTarget, setDeleteTarget]       = useState<Project | null>(null);
  const [cancelInviteTarget, setCancelInviteTarget] = useState<ProjectInvitation | null>(null);
  const skipInitialFetchRef                     = useRef<boolean>(Boolean(initialProjects));
  const [isDeleting, setIsDeleting]           = useState(false);
  const [saving, setSaving]                   = useState(false);
  const [form, setForm]                       = useState<ProjectForm>({ name:'', description:'', color: COLORS[0] });

  const rawStatus = searchParams?.get('status') as ProjectStatusFilter | null;
  const statusTab: ProjectStatusFilter = rawStatus && VALID_STATUS_TABS.includes(rawStatus) ? rawStatus : initialStatusTab;

  useEffect(() => { if (!authLoading && !user) router.push('/login'); }, [user, authLoading, router]);

  const load = async () => {
    try {
      const { projects: raw } = await projectsApi.list();
      setProjects(
        raw.map((p) => ({
          ...p,
          status: p.status ?? 'active',
          myRole: (p.myRole ?? 'member') as 'admin' | 'member',
          taskStats: p.taskStats ?? { total: 0, done: 0 },
        }))
      );
    } catch (err) {
      console.error(err);
    }

    try {
      const [invData, sentInvData] = await Promise.all([
        projectsApi.getInvitations().catch(() => ({ invitations: [] })),
        projectsApi.getSentInvitations().catch(() => ({ invitations: [] })),
      ]);
      setInvitations(invData.invitations || []);
      setSentInvitations(sentInvData.invitations || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!user) return;
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }

    Promise.all([
      projectsApi.list().catch((err) => {
        console.error(err);
        return { projects: [] };
      }),
      projectsApi.getInvitations().catch((err) => {
        console.error(err);
        return { invitations: [] };
      }),
      projectsApi.getSentInvitations().catch((err) => {
        console.error(err);
        return { invitations: [] };
      }),
    ]).then(([projData, invData, sentInvData]) => {
      if (!active) return;
      setProjects(
        (projData.projects || []).map((p) => ({
          ...p,
          status: p.status ?? 'active',
          myRole: (p.myRole ?? 'member') as 'admin' | 'member',
          taskStats: p.taskStats ?? { total: 0, done: 0 },
        }))
      );
      setInvitations(invData.invitations || []);
      setSentInvitations(sentInvData.invitations || []);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [user]);

  const handleAcceptInvite = async (invId: string) => {
    setRespondingId(invId);
    try {
      await runOptimistic({
        snapshot: () => invitations,
        apply: () => setInvitations((prev) => prev.filter((i) => i._id !== invId)),
        commit: () => projectsApi.acceptInvitation(invId),
        rollback: (prevInvitations) => setInvitations(prevInvitations),
        onSuccess: () => {
          toast('Invitation accepted! You have joined the project.', 'success');
          load();
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to accept invitation'), 'error');
        },
      });
    } finally {
      setRespondingId(null);
    }
  };

  const handleDeclineInvite = async (invId: string) => {
    setRespondingId(invId);
    try {
      await runOptimistic({
        snapshot: () => invitations,
        apply: () => setInvitations((prev) => prev.filter((i) => i._id !== invId)),
        commit: () => projectsApi.declineInvitation(invId),
        rollback: (prevInvitations) => setInvitations(prevInvitations),
        onSuccess: () => {
          toast('Invitation declined', 'success');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to decline invitation'), 'error');
        },
      });
    } finally {
      setRespondingId(null);
    }
  };

  const handleCancelInvite = async (invId: string) => {
    setRespondingSentId(invId);
    try {
      await projectsApi.cancelInvitation(invId);
      toast('Invitation revoked successfully', 'success');
      setSentInvitations((prev) => prev.filter((i) => i._id !== invId));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to cancel invitation', 'error');
    } finally {
      setRespondingSentId(null);
    }
  };

  const handleResendInvite = async (invId: string) => {
    setRespondingSentId(invId);
    try {
      await projectsApi.resendInvitation(invId);
      toast('Invitation reminder notification sent! ✉️', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to resend invitation', 'error');
    } finally {
      setRespondingSentId(null);
    }
  };

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      await projectsApi.create(form as CreateProjectPayload);
      toast('Project created');
      setShowModal(false);
      setForm({ name:'', description:'', color: COLORS[0] });
      load();
    } catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
    finally { setSaving(false); }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setIsDeleting(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevProjects: projects, target }),
        apply: () => {
          setProjects((prev) => prev.filter((p) => p._id !== target._id));
          setDeleteTarget(null);
        },
        commit: () => projectsApi.delete(target._id),
        rollback: (snap) => {
          setProjects(snap.prevProjects);
          setDeleteTarget(snap.target);
        },
        onSuccess: (res) => {
          toast(res.message || 'Project deleted');
          load();
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Error'), 'error');
        },
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmCancelInvite = async () => {
    if (!cancelInviteTarget) return;
    const target = cancelInviteTarget;
    setRespondingSentId(target._id);
    setIsDeleting(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevSentInvitations: sentInvitations, target }),
        apply: () => {
          setSentInvitations((prev) => prev.filter((i) => i._id !== target._id));
          setCancelInviteTarget(null);
        },
        commit: () => projectsApi.cancelInvitation(target._id),
        rollback: (snap) => {
          setSentInvitations(snap.prevSentInvitations);
          setCancelInviteTarget(snap.target);
        },
        onSuccess: () => {
          toast('Invitation revoked successfully', 'success');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to cancel invitation'), 'error');
        },
      });
    } finally {
      setRespondingSentId(null);
      setIsDeleting(false);
    }
  };

  const archiveProject = async (p: Project) => {
    await runOptimistic({
      snapshot: () => p.status,
      apply: () => {
        setProjects((prev) => prev.map((item) => (item._id === p._id ? { ...item, status: 'archived' } : item)));
      },
      commit: () => projectsApi.archive(p._id),
      rollback: (prevStatus) => {
        setProjects((prev) => prev.map((item) => (item._id === p._id ? { ...item, status: prevStatus } : item)));
      },
      onSuccess: () => {
        toast(`Project "${p.name}" archived`);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to archive project'), 'error');
      },
    });
  };

  const restoreProject = async (p: Project) => {
    await runOptimistic({
      snapshot: () => p.status,
      apply: () => {
        setProjects((prev) => prev.map((item) => (item._id === p._id ? { ...item, status: 'active' } : item)));
      },
      commit: () => projectsApi.restore(p._id),
      rollback: (prevStatus) => {
        setProjects((prev) => prev.map((item) => (item._id === p._id ? { ...item, status: prevStatus } : item)));
      },
      onSuccess: () => {
        toast(`Project "${p.name}" restored to active`);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to restore project'), 'error');
      },
    });
  };

  const completeProject = async (p: Project) => {
    await runOptimistic({
      snapshot: () => p.status,
      apply: () => {
        setProjects((prev) => prev.map((item) => (item._id === p._id ? { ...item, status: 'completed' } : item)));
      },
      commit: () => projectsApi.complete(p._id),
      rollback: (prevStatus) => {
        setProjects((prev) => prev.map((item) => (item._id === p._id ? { ...item, status: prevStatus } : item)));
      },
      onSuccess: () => {
        toast(`Project "${p.name}" marked as completed! 🎉`);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to complete project'), 'error');
      },
    });
  };

  const activeCount = projects.filter((p) => (p.status || 'active') === 'active').length;
  const completedCount = projects.filter((p) => p.status === 'completed').length;
  const archivedCount = projects.filter((p) => p.status === 'archived').length;

  const filteredProjects = projects.filter((p) => {
    const s = p.status || 'active';
    if (statusTab === 'all') return true;
    if (statusTab === 'active') return s === 'active';
    if (statusTab === 'completed') return s === 'completed';
    if (statusTab === 'archived') return s === 'archived';
    return true;
  });

  if (loading) {
    return (
      <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)' }}>
        <ProjectsSkeleton />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)', position: 'relative' }}>
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 48px', overflow: 'auto', position: 'relative', zIndex: 1 }}>

        <div className="animate-fade-in">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Workspace</p>
              <h1 className="tf-page-title">Projects</h1>
            </div>
            <Button onClick={() => setShowModal(true)} className="gap-2 px-4">
              <Plus className="w-4 h-4" /> New Project
            </Button>
          </div>

          {/* ── Pending Project Invitations Banner ── */}
          {invitations.length > 0 && (
            <Alert className="mb-6 border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <UserPlus className="h-4 w-4 text-brand" />
              <AlertTitle className="text-sm font-semibold text-ink">
                Pending Project Invitations ({invitations.length})
              </AlertTitle>
              <AlertDescription className="mt-3 w-full">
                <div className="flex flex-col gap-2">
                  {invitations.map((inv) => {
                    const projName = typeof inv.project === 'object' && inv.project ? inv.project.name : 'Project';
                    const projColor = (typeof inv.project === 'object' && inv.project && inv.project.color) || 'var(--color-primary)';
                    const inviterName = typeof inv.invitedBy === 'object' && inv.invitedBy ? inv.invitedBy.name : 'A team member';
                    const isActing = respondingId === inv._id;

                    return (
                      <Card key={inv._id} className="gap-0 rounded-lg border border-line bg-page p-3 shadow-none ring-0">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ background: projColor }}
                            />
                            <div>
                              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                                <span>{projName}</span>
                                <Badge variant={inv.role === 'admin' ? 'default' : 'neutral'} className="capitalize">
                                  Role: {inv.role}
                                </Badge>
                              </div>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Invited by <strong className="text-foreground">{inviterName}</strong>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAcceptInvite(inv._id)}
                              disabled={isActing}
                              className="gap-1.5 text-success-strong"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept & Join
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeclineInvite(inv._id)}
                              disabled={isActing}
                              className="gap-1.5 text-danger hover:bg-danger-soft hover:text-danger-strong"
                            >
                              <X className="w-3.5 h-3.5" /> Decline
                            </Button>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* ── Sent Project Invitations Banner (Admin / Inviter View) ── */}
          {sentInvitations.length > 0 && (
            <Alert className="mb-6 border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <Send className="h-4 w-4 text-ink-muted" />
              <AlertTitle className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink w-full">
                <span>Sent Project Invitations ({sentInvitations.length})</span>
                <span className="text-xs font-normal text-muted-foreground">Awaiting member acceptance</span>
              </AlertTitle>
              <AlertDescription className="mt-3 w-full">
                <div className="flex flex-col gap-2">
                  {sentInvitations.map((inv) => {
                    const projName = typeof inv.project === 'object' && inv.project ? inv.project.name : 'Project';
                    const projColor = (typeof inv.project === 'object' && inv.project && inv.project.color) || 'var(--color-text-muted)';
                    const inviteeName = typeof inv.user === 'object' && inv.user ? inv.user.name : 'User';
                    const inviteeEmail = typeof inv.user === 'object' && inv.user ? inv.user.email : '';
                    const isActing = respondingSentId === inv._id;

                    return (
                      <Card key={inv._id} className="gap-0 rounded-lg border border-line bg-page p-3 shadow-none ring-0">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ background: projColor }}
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                                <span>
                                  Invited <strong className="text-ink">{inviteeName}</strong>{' '}
                                  {inviteeEmail && `(${inviteeEmail})`} to {projName}
                                </span>
                                <Badge variant={inv.role === 'admin' ? 'default' : 'neutral'} className="capitalize">
                                  Role: {inv.role}
                                </Badge>
                              </div>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Status: <span className="font-medium text-warning-strong">Pending Acceptance</span> • Sent on{' '}
                                {new Date(inv.createdAt).toLocaleDateString('en-IN', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleResendInvite(inv._id)}
                              disabled={isActing}
                              className="gap-1.5"
                              title="Resend invitation notification to user"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isActing ? 'animate-spin' : ''}`} /> Resend Reminder
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setCancelInviteTarget(inv)}
                              disabled={isActing}
                              className="gap-1.5 text-danger hover:bg-danger-soft hover:text-danger-strong"
                              title="Revoke / cancel this invitation"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Cancel Invitation
                            </Button>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* ── Status Lifecycle Tabs ── */}
          <div className="tf-tabs-bar mb-6 flex flex-wrap gap-2 border-b border-line">
            {(
              [
                { key: 'active', label: 'Active', count: activeCount },
                { key: 'completed', label: 'Completed', count: completedCount },
                { key: 'archived', label: 'Archived', count: archivedCount },
                { key: 'all', label: 'All Projects', count: projects.length },
              ] as const
            ).map((t) => {
              const active = statusTab === t.key;
              return (
                <Button
                  key={t.key}
                  variant="ghost"
                  size="sm"
                  render={<Link href={t.key === 'active' ? '/projects' : `/projects?status=${t.key}`} />}
                  className={
                    active
                      ? '-mb-px h-10 rounded-none border-0 border-b-2 border-brand px-3 text-sm font-medium text-brand hover:bg-transparent hover:text-brand'
                      : '-mb-px h-10 rounded-none border-0 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:bg-transparent hover:text-ink'
                  }
                >
                  <span>{t.label}</span>
                  <Badge variant={active ? 'default' : 'neutral'} className="ml-1 h-5 px-2 text-xs">
                    {t.count}
                  </Badge>
                </Button>
              );
            })}
          </div>

          <SmoothFilterContainer filterKey={statusTab}>
            {filteredProjects.length === 0 ? (
              <Card className="rounded-xl border border-line bg-surface p-8 shadow-[var(--shadow-card)] ring-0">
                <Empty className="py-12 border-0">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FolderKanban className="w-6 h-6 text-ink-muted" />
                    </EmptyMedia>
                    <EmptyTitle className="text-base font-semibold text-ink">
                      {statusTab === 'archived'
                        ? 'No archived projects'
                        : statusTab === 'completed'
                        ? 'No completed projects'
                        : 'No projects yet'}
                    </EmptyTitle>
                    <EmptyDescription>
                      {statusTab === 'archived'
                        ? 'Archived projects will appear here for review or restoration.'
                        : 'Create your first project to get started.'}
                    </EmptyDescription>
                  </EmptyHeader>
                  {statusTab !== 'archived' && (
                    <EmptyContent>
                      <Button variant="outline" onClick={() => setShowModal(true)} className="gap-2">
                        <Plus className="w-4 h-4" /> New Project
                      </Button>
                    </EmptyContent>
                  )}
                </Empty>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
                {filteredProjects.map((p) => (
                  <ProjectCard
                    key={p._id}
                    project={p}
                    currentUserId={user?._id}
                    onDelete={setDeleteTarget}
                    onArchive={archiveProject}
                    onRestore={restoreProject}
                    onComplete={completeProject}
                  />
                ))}
              </div>
            )}
          </SmoothFilterContainer>
        </div>
      </main>

      {showModal && (
        <Modal title="Create Project" onClose={() => setShowModal(false)}>
          <form onSubmit={create} className="space-y-4">
            {FORM_FIELDS.map(({ key, label, ph }) => (
              <div key={key} className="space-y-2">
                <Label className="text-sm font-medium text-ink">{label}</Label>
                {key === 'description' ? (
                  <Textarea
                    placeholder={ph}
                    rows={3}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="resize-none"
                  />
                ) : (
                  <Input
                    type="text"
                    required
                    placeholder={ph}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                )}
              </div>
            ))}
            <div className="space-y-3 pb-2">
              <Label className="text-sm font-medium text-ink">Colour</Label>
              <div className="flex flex-wrap gap-3">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className="h-8 w-8 rounded-full cursor-pointer"
                    style={{
                      background: c,
                      border: '2px solid #fff',
                      boxShadow: form.color === c ? '0 0 0 2px var(--color-primary)' : '0 0 0 1px var(--color-border)',
                    }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Creating…' : 'Create Project'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Project"
        confirmText="Delete Project"
        variant="danger"
        iconType="trash"
        isLoading={isDeleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        message={
          <>
            Are you sure you want to permanently delete{' '}
            <strong style={{ color: 'var(--color-text)' }}>{deleteTarget?.name}</strong>?
            This action will permanently delete the project, task boards, and all associated collaboration data.
          </>
        }
      />

      <ConfirmModal
        isOpen={Boolean(cancelInviteTarget)}
        title="Cancel Project Invitation"
        confirmText="Cancel Invitation"
        variant="danger"
        iconType="user-minus"
        isLoading={isDeleting}
        onClose={() => setCancelInviteTarget(null)}
        onConfirm={confirmCancelInvite}
        message={
          <>
            Are you sure you want to cancel the invitation sent to{' '}
            <strong style={{ color: 'var(--color-text)' }}>
              {typeof cancelInviteTarget?.user === 'object' && cancelInviteTarget.user
                ? (cancelInviteTarget.user.name || cancelInviteTarget.user.email)
                : 'this user'}
            </strong>{' '}
            for <strong style={{ color: 'var(--color-text)' }}>{typeof cancelInviteTarget?.project === 'object' ? cancelInviteTarget.project?.name : 'the project'}</strong>?
            They will no longer be able to accept or join using this invitation.
          </>
        }
      />
    </div>
  );
}