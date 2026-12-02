'use client';
import Link from 'next/link';
import { AdminProject } from '@/lib/api';
import { Users, ExternalLink, Trash2 } from 'lucide-react';

interface ProjectsTabProps {
  projects: AdminProject[];
  actionLoading: string | null;
  onDeleteProject: (p: AdminProject) => void;
}

export default function ProjectsTab({
  projects,
  actionLoading,
  onDeleteProject,
}: ProjectsTabProps) {
  return (
    <div
      className="tf-card-pad"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--bg-border)',
        borderRadius: 18,
        backdropFilter: 'blur(16px)',
      }}
    >
      <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: '0 0 16px' }}>
        All Workspaces Across Platform
      </h3>

      <div className="tf-scroll-x">
        <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
              <th style={{ padding: '12px 14px' }}>Project Name</th>
              <th style={{ padding: '12px 14px' }}>Owner / Creator</th>
              <th style={{ padding: '12px 14px' }}>Team Members</th>
              <th style={{ padding: '12px 14px' }}>Tasks Completed</th>
              <th style={{ padding: '12px 14px' }}>Created Date</th>
              <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => {
              const pct = p.taskStats.total > 0 ? Math.round((p.taskStats.done / p.taskStats.total) * 100) : 0;
              return (
                <tr key={p._id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.03)' }}>
                  <td style={{ padding: '14px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 12, height: 12, borderRadius: 3, background: p.color || 'var(--accent-primary)', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</div>
                        {p.description && <div style={{ fontSize: 11, color: 'var(--text-muted)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.description}</div>}
                      </div>
                    </div>
                  </td>

                  <td style={{ padding: '14px 14px', color: 'var(--text-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#fff',
                        flexShrink: 0,
                        overflow: 'hidden',
                      }}>
                        {p.createdBy?.avatar ? (
                          <img src={p.createdBy.avatar} alt={p.createdBy.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          (p.createdBy?.name?.[0] || 'U').toUpperCase()
                        )}
                      </div>
                      <div>
                        <div style={{ fontWeight: 500 }}>{p.createdBy?.name || 'Unknown'}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.createdBy?.email}</div>
                      </div>
                    </div>
                  </td>

                  <td style={{ padding: '14px 14px', color: 'var(--text-secondary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Users size={14} color="var(--accent-primary)" />
                      <span>{p.memberCount} members</span>
                    </div>
                  </td>

                  <td style={{ padding: '14px 14px' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-primary)', marginBottom: 4 }}>
                      {p.taskStats.done} / {p.taskStats.total} done ({pct}%)
                    </div>
                    <div style={{ width: 100, height: 4, background: 'rgba(255, 255, 255, 0.1)', borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#4ade80' }} />
                    </div>
                  </td>

                  <td style={{ padding: '14px 14px', color: 'var(--text-muted)', fontSize: 12 }}>
                    {new Date(p.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>

                  <td style={{ padding: '14px 14px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Link
                        href={`/projects/${p._id}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '6px 10px',
                          borderRadius: 8,
                          background: 'rgba(129, 140, 248, 0.12)',
                          border: '1px solid rgba(129, 140, 248, 0.3)',
                          color: '#a5b4fc',
                          fontSize: 11,
                          fontWeight: 600,
                          textDecoration: 'none',
                        }}
                      >
                        <ExternalLink size={12} /> Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p)}
                        disabled={actionLoading === p._id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '6px 10px',
                          borderRadius: 8,
                          background: 'rgba(239, 68, 68, 0.1)',
                          border: '1px solid rgba(239, 68, 68, 0.25)',
                          color: '#f87171',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={12} /> Delete Forever
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
