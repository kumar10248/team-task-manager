'use client';
import { useEffect, useState, useRef, ReactElement, FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { projectsApi } from '@/lib/api';
import type { CreateProjectPayload, ProjectInvitation } from '@/lib/api';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import Modal from '@/components/Model';
import ConfirmModal from '@/components/ConfirmModal';
import { ProjectsSkeleton } from '@/components/Skeletons';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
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
    <div className="glass-panel" style={{ padding:0, overflow:'hidden', transition:'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)', cursor:'pointer', position: 'relative' }}
      onMouseEnter={(e) => { 
        e.currentTarget.style.transform='translateY(-4px)'; 
        e.currentTarget.style.borderColor='rgba(255,255,255,0.1)'; 
        e.currentTarget.style.boxShadow=`0 8px 30px -10px ${baseColor}40`;
      }}
      onMouseLeave={(e) => { 
        e.currentTarget.style.transform=''; 
        e.currentTarget.style.borderColor='rgba(255,255,255,0.05)';
        e.currentTarget.style.boxShadow='0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)';
      }}>
      
      {/* Top accent line */}
      <div style={{ height: 4, background: baseColor, boxShadow: `0 0 10px ${baseColor}` }} />
      
      {/* Ambient background glow inside the card */}
      <div style={{ position:'absolute', top: -50, right: -50, width: 120, height: 120, background: baseColor, filter: 'blur(50px)', opacity: 0.1, borderRadius: '50%', pointerEvents: 'none' }} />

      <div style={{ padding: 24 }}>
        <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom: 16 }}>
          <div style={{ display:'flex', alignItems:'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <FolderKanban size={16} color={baseColor} />
            </div>
            <div>
              <span style={{ fontFamily:'Fraunces, serif', fontSize: 18, color:'var(--text-primary)', fontWeight: 500, letterSpacing: '-0.01em', display: 'block' }}>{project.name}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {status !== 'active' && (
              <span
                style={{
                  fontSize: 10,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  padding: '2px 6px',
                  borderRadius: 4,
                  fontWeight: 500,
                  background: status === 'completed' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(251, 191, 36, 0.15)',
                  color: status === 'completed' ? '#c084fc' : '#fbbf24',
                  border: status === 'completed' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(251, 191, 36, 0.3)',
                }}
              >
                {status}
              </span>
            )}
            <span className={`badge badge-${project.myRole}`}>
              {isOwner ? 'owner' : project.myRole}
            </span>
            {project.hasActiveSubscription === false && (
              <span
                style={{
                  fontSize: 10,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontWeight: 600,
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: '#f87171',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Lock size={10} /> Locked
              </span>
            )}
          </div>
        </div>
        
        {project.description && (
          <p style={{ fontSize: 13, fontFamily: 'Outfit, sans-serif', color:'var(--text-secondary)', marginBottom: 20, lineHeight: 1.6 }}>{project.description}</p>
        )}
        
        <div style={{ marginBottom: 20 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontFamily:'Outfit, sans-serif', color:'var(--text-muted)' }}>{done}/{total} tasks</span>
            <span style={{ fontSize: 12, fontFamily:'Outfit, sans-serif', color:'var(--text-primary)', fontWeight: 500 }}>{pct}%</span>
          </div>
          <div style={{ height: 4, background:'var(--bg-border)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ height:'100%', width:`${pct}%`, background: baseColor, borderRadius: 2, transition: 'width 0.8s cubic-bezier(0.16, 1, 0.3, 1)' }} />
          </div>
        </div>
        
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <Link href={`/projects/${project._id}`} style={{ textDecoration:'none' }}>
            <button className="btn-primary" style={{ fontSize: 12, padding:'8px 16px', display: 'flex', alignItems: 'center', gap: 6 }}>Open <ArrowRight size={14} /></button>
          </Link>
          {project.myRole === 'admin' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {status !== 'completed' && status !== 'archived' && (
                <button
                  onClick={(e) => { e.preventDefault(); onComplete(project); }}
                  style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', display:'flex', padding: 6, borderRadius: 6, transition:'all 0.2s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = '#4ade80'; e.currentTarget.style.background = 'rgba(74, 222, 128, 0.1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                  title="Mark project completed"
                >
                  <CheckCircle2 size={16} />
                </button>
              )}
              {status === 'archived' ? (
                <button
                  onClick={(e) => { e.preventDefault(); onRestore(project); }}
                  style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', display:'flex', padding: 6, borderRadius: 6, transition:'all 0.2s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-primary)'; e.currentTarget.style.background = 'rgba(129, 140, 248, 0.1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                  title="Restore project from archive"
                >
                  <ArchiveRestore size={16} />
                </button>
              ) : (
                <button
                  onClick={(e) => { e.preventDefault(); onArchive(project); }}
                  style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', display:'flex', padding: 6, borderRadius: 6, transition:'all 0.2s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = '#fbbf24'; e.currentTarget.style.background = 'rgba(251, 191, 36, 0.1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                  title="Archive project"
                >
                  <Archive size={16} />
                </button>
              )}
              {isOwner && (
                <button onClick={(e) => { e.preventDefault(); onDelete(project); }}
                  style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', display:'flex', padding: 6, borderRadius: 6, transition:'all 0.2s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = '#f87171'; e.currentTarget.style.background = 'rgba(248, 113, 113, 0.1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                  title="Delete project"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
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
      await projectsApi.acceptInvitation(invId);
      toast('Invitation accepted! You have joined the project.', 'success');
      setInvitations((prev) => prev.filter((i) => i._id !== invId));
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to accept invitation', 'error');
    } finally {
      setRespondingId(null);
    }
  };

  const handleDeclineInvite = async (invId: string) => {
    setRespondingId(invId);
    try {
      await projectsApi.declineInvitation(invId);
      toast('Invitation declined', 'success');
      setInvitations((prev) => prev.filter((i) => i._id !== invId));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to decline invitation', 'error');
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
    setIsDeleting(true);
    try {
      const res = await projectsApi.delete(deleteTarget._id);
      toast(res.message || 'Project deleted');
      setDeleteTarget(null);
      load();
    } catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
    finally { setIsDeleting(false); }
  };

  const confirmCancelInvite = async () => {
    if (!cancelInviteTarget) return;
    setRespondingSentId(cancelInviteTarget._id);
    setIsDeleting(true);
    try {
      await projectsApi.cancelInvitation(cancelInviteTarget._id);
      toast('Invitation revoked successfully', 'success');
      setSentInvitations((prev) => prev.filter((i) => i._id !== cancelInviteTarget._id));
      setCancelInviteTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to cancel invitation', 'error');
    } finally {
      setRespondingSentId(null);
      setIsDeleting(false);
    }
  };

  const archiveProject = async (p: Project) => {
    try {
      await projectsApi.archive(p._id);
      toast(`Project "${p.name}" archived`);
      setProjects((prev) => prev.map((item) => item._id === p._id ? { ...item, status: 'archived' } : item));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to archive project', 'error');
    }
  };

  const restoreProject = async (p: Project) => {
    try {
      await projectsApi.restore(p._id);
      toast(`Project "${p.name}" restored to active`);
      setProjects((prev) => prev.map((item) => item._id === p._id ? { ...item, status: 'active' } : item));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to restore project', 'error');
    }
  };

  const completeProject = async (p: Project) => {
    try {
      await projectsApi.complete(p._id);
      toast(`Project "${p.name}" marked as completed! 🎉`);
      setProjects((prev) => prev.map((item) => item._id === p._id ? { ...item, status: 'completed' } : item));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to complete project', 'error');
    }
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
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
        <Sidebar />
        <ProjectsSkeleton />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)', position: 'relative' }}>
      <Sidebar />
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflow: 'auto', position: 'relative', zIndex: 1 }}>
        
        {/* Subtle background glow */}
        <div style={{ position:'absolute', top:'-10%', left:'50%', transform:'translateX(-50%)', width:'60vw', height:'40vw', background:'radial-gradient(circle, rgba(129, 140, 248, 0.05) 0%, transparent 60%)', filter:'blur(80px)', zIndex:-1, pointerEvents:'none' }} />

        <div className="animate-fade-in">
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
            <div>
              <p style={{ fontFamily:'Outfit, sans-serif', fontSize: 13, fontWeight:500, color:'var(--accent-primary)', letterSpacing:'0.08em', textTransform:'uppercase', marginBottom: 8 }}>Workspace</p>
              <h1 style={{ fontFamily:'Fraunces, serif', fontSize: 36, fontWeight:400, color:'var(--text-primary)', letterSpacing:'-0.01em' }}>Projects</h1>
            </div>
            <button className="btn-primary" onClick={() => setShowModal(true)} style={{ padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Plus size={16} /> New Project
            </button>
          </div>

          {/* ── Pending Project Invitations Banner ── */}
          {invitations.length > 0 && (
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(168, 85, 247, 0.08))',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                borderRadius: 14,
                padding: '18px 22px',
                marginBottom: 28,
                boxShadow: '0 8px 32px -8px rgba(99, 102, 241, 0.2)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: 'rgba(99, 102, 241, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a5b4fc' }}>
                  <UserPlus size={16} />
                </div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: '#e0e7ff', fontFamily: 'Outfit, sans-serif' }}>
                  Pending Project Invitations ({invitations.length})
                </h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {invitations.map((inv) => {
                  const projName = typeof inv.project === 'object' && inv.project ? inv.project.name : 'Project';
                  const projColor = (typeof inv.project === 'object' && inv.project && inv.project.color) || '#6366f1';
                  const inviterName = typeof inv.invitedBy === 'object' && inv.invitedBy ? inv.invitedBy.name : 'A team member';
                  const isActing = respondingId === inv._id;

                  return (
                    <div
                      key={inv._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'rgba(15, 23, 42, 0.6)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        borderRadius: 10,
                        padding: '12px 16px',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: projColor,
                            boxShadow: `0 0 8px ${projColor}`,
                          }}
                        />
                        <div>
                          <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
                            {projName}
                            <span style={{ fontSize: 11, marginLeft: 8, padding: '2px 8px', borderRadius: 999, background: 'rgba(255, 255, 255, 0.08)', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                              Role: {inv.role}
                            </span>
                          </p>
                          <p style={{ margin: '2px 0 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                            Invited by <strong style={{ color: 'var(--text-primary)' }}>{inviterName}</strong>
                          </p>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          onClick={() => handleAcceptInvite(inv._id)}
                          disabled={isActing}
                          style={{
                            padding: '7px 14px',
                            borderRadius: 8,
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            color: '#fff',
                            border: 'none',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: isActing ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            opacity: isActing ? 0.6 : 1,
                            transition: 'all 0.2s',
                          }}
                        >
                          <Check size={14} /> Accept & Join
                        </button>
                        <button
                          onClick={() => handleDeclineInvite(inv._id)}
                          disabled={isActing}
                          style={{
                            padding: '7px 12px',
                            borderRadius: 8,
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#f87171',
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: isActing ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            opacity: isActing ? 0.6 : 1,
                            transition: 'all 0.2s',
                          }}
                        >
                          <X size={14} /> Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Sent Project Invitations Banner (Admin / Inviter View) ── */}
          {sentInvitations.length > 0 && (
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(249, 115, 22, 0.1), rgba(234, 179, 8, 0.05))',
                border: '1px solid rgba(249, 115, 22, 0.25)',
                borderRadius: 14,
                padding: '18px 22px',
                marginBottom: 28,
                boxShadow: '0 8px 32px -8px rgba(249, 115, 22, 0.15)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: 'rgba(249, 115, 22, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fb923c' }}>
                    <Send size={15} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: '#fed7aa', fontFamily: 'Outfit, sans-serif' }}>
                      Sent Project Invitations ({sentInvitations.length})
                    </h3>
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Awaiting member acceptance
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {sentInvitations.map((inv) => {
                  const projName = typeof inv.project === 'object' && inv.project ? inv.project.name : 'Project';
                  const projColor = (typeof inv.project === 'object' && inv.project && inv.project.color) || '#f97316';
                  const inviteeName = typeof inv.user === 'object' && inv.user ? inv.user.name : 'User';
                  const inviteeEmail = typeof inv.user === 'object' && inv.user ? inv.user.email : '';
                  const isActing = respondingSentId === inv._id;

                  return (
                    <div
                      key={inv._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'rgba(15, 23, 42, 0.6)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        borderRadius: 10,
                        padding: '12px 16px',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: projColor,
                            boxShadow: `0 0 8px ${projColor}`,
                          }}
                        />
                        <div>
                          <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
                            Invited <strong style={{ color: '#fed7aa' }}>{inviteeName}</strong> {inviteeEmail && `(${inviteeEmail})`} to{' '}
                            <span style={{ color: 'var(--text-primary)' }}>{projName}</span>
                            <span style={{ fontSize: 11, marginLeft: 8, padding: '2px 8px', borderRadius: 999, background: 'rgba(255, 255, 255, 0.08)', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                              Role: {inv.role}
                            </span>
                          </p>
                          <p style={{ margin: '2px 0 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                            Status: <span style={{ color: '#facc15' }}>⏳ Pending Acceptance</span> • Sent on {new Date(inv.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          onClick={() => handleResendInvite(inv._id)}
                          disabled={isActing}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            background: 'rgba(249, 115, 22, 0.15)',
                            color: '#fb923c',
                            border: '1px solid rgba(249, 115, 22, 0.3)',
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: isActing ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            opacity: isActing ? 0.6 : 1,
                            transition: 'all 0.2s',
                          }}
                          title="Resend invitation notification to user"
                        >
                          <RefreshCw size={13} className={isActing ? 'animate-spin' : ''} /> Resend Reminder
                        </button>
                        <button
                          onClick={() => setCancelInviteTarget(inv)}
                          disabled={isActing}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#f87171',
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: isActing ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            opacity: isActing ? 0.6 : 1,
                            transition: 'all 0.2s',
                          }}
                          title="Revoke / cancel this invitation"
                        >
                          <Trash2 size={13} /> Cancel Invitation
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Status Lifecycle Tabs ── */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid rgba(255,255,255,0.05)', marginBottom: 32 }}>
            {(
              [
                { key: 'active', label: 'Active', count: activeCount },
                { key: 'completed', label: 'Completed', count: completedCount },
                { key: 'archived', label: 'Archived', count: archivedCount },
                { key: 'all', label: 'All Projects', count: projects.length },
              ] as const
            ).map((t) => (
              <Link
                key={t.key}
                href={t.key === 'active' ? '/projects' : `/projects?status=${t.key}`}
                style={{
                  textDecoration: 'none',
                  padding: '12px 18px',
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: 14,
                  fontWeight: 500,
                  letterSpacing: '0.04em',
                  color: statusTab === t.key ? 'var(--accent-primary)' : 'var(--text-muted)',
                  borderBottom: statusTab === t.key ? '2px solid var(--accent-primary)' : '2px solid transparent',
                  marginBottom: -1,
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{t.label}</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 7px',
                    borderRadius: 10,
                    background: statusTab === t.key ? 'rgba(129, 140, 248, 0.2)' : 'rgba(255,255,255,0.05)',
                    color: statusTab === t.key ? '#fff' : 'var(--text-muted)',
                  }}
                >
                  {t.count}
                </span>
              </Link>
            ))}
          </div>

          <SmoothFilterContainer filterKey={statusTab}>
            {filteredProjects.length === 0 ? (
              <div className="glass-panel" style={{ textAlign:'center', padding:'80px 0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ width: 64, height: 64, borderRadius: 16, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
                  <FolderKanban size={32} color="var(--text-muted)" />
                </div>
                <p style={{ fontFamily:'Fraunces, serif', fontSize: 24, color:'var(--text-primary)', marginBottom: 12 }}>
                  {statusTab === 'archived' ? 'No archived projects' : statusTab === 'completed' ? 'No completed projects' : 'No projects yet'}
                </p>
                <p style={{ fontFamily:'Outfit, sans-serif', fontSize: 14, color:'var(--text-secondary)', marginBottom: 24 }}>
                  {statusTab === 'archived' ? 'Archived projects will appear here for review or restoration.' : 'Create your first project to get started.'}
                </p>
                {statusTab !== 'archived' && (
                  <button className="btn-primary" onClick={() => setShowModal(true)} style={{ padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Plus size={16}/> New Project
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 24, width: '100%' }}>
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
          <form onSubmit={create}>
            {FORM_FIELDS.map(({ key, label, ph }) => (
              <div key={key} style={{ marginBottom: 20 }}>
                <label style={{ display:'block', fontSize: 12, fontFamily:'Outfit, sans-serif', fontWeight: 500, letterSpacing:'0.06em', color:'var(--text-secondary)', textTransform:'uppercase', marginBottom: 8 }}>{label}</label>
                {key === 'description'
                  ? <textarea placeholder={ph} rows={3} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} style={{ resize:'none' }} />
                  : <input type="text" required placeholder={ph} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
              </div>
            ))}
            <div style={{ marginBottom: 32 }}>
              <label style={{ display:'block', fontSize: 12, fontFamily:'Outfit, sans-serif', fontWeight: 500, letterSpacing:'0.06em', color:'var(--text-secondary)', textTransform:'uppercase', marginBottom: 12 }}>Colour</label>
              <div style={{ display:'flex', gap: 12, flexWrap:'wrap' }}>
                {COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setForm({ ...form, color: c })}
                    style={{ width: 36, height: 36, borderRadius: '50%', background: c, border: form.color === c ? '3px solid white' : '3px solid transparent', cursor: 'pointer', padding: 0, transition: 'all 0.2s', boxShadow: form.color === c ? `0 0 15px ${c}80` : 'none' }} 
                    onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                  />
                ))}
              </div>
            </div>
            <div style={{ display:'flex', gap: 12, justifyContent:'flex-end' }}>
              <button type="button" className="btn-ghost" onClick={() => setShowModal(false)} style={{ padding: '10px 20px' }}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving} style={{ padding: '10px 24px' }}>{saving ? 'Creating…' : 'Create Project'}</button>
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
            <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget?.name}</strong>?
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
            <strong style={{ color: 'var(--text-primary)' }}>
              {typeof cancelInviteTarget?.user === 'object' && cancelInviteTarget.user
                ? (cancelInviteTarget.user.name || cancelInviteTarget.user.email)
                : 'this user'}
            </strong>{' '}
            for <strong style={{ color: 'var(--text-primary)' }}>{typeof cancelInviteTarget?.project === 'object' ? cancelInviteTarget.project?.name : 'the project'}</strong>?
            They will no longer be able to accept or join using this invitation.
          </>
        }
      />
    </div>
  );
}