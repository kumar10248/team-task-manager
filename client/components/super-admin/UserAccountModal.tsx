'use client';
import { useState, useRef, useId } from 'react';
import Link from 'next/link';
import { AdminUser, AdminUserFullDetails } from '@/lib/api';
import { ALL_APP_PAGES, getUserAllowedPages } from '@/lib/pageAccess';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';
import { useFocusTrap } from '@/lib/useFocusTrap';
import { getSubBadge } from './adminShared';
import {
  Crown,
  Clock,
  Eye,
  SlidersHorizontal,
  Ban,
  UserCheck,
  Trash2,
  ExternalLink,
  Briefcase,
  CheckSquare,
  X,
  Sparkles,
  Activity,
} from 'lucide-react';

interface UserAccountModalProps {
  viewingUserDetails: AdminUserFullDetails | null;
  loadingUserDetails: boolean;
  currentUserId?: string;
  users: AdminUser[];
  onClose: () => void;
  onImpersonate: (userId: string, name: string) => void;
  onOpenApiActivity: (userId: string, name: string) => void;
  onOpenAttendance?: (userId: string) => void;
  onCustomizeAccess: (u: AdminUser) => void;
  onEditPageAccess?: (u: AdminUser) => void;
  onGrantLifetime: (u: AdminUser) => void;
  onToggleUserStatus: (u: AdminUser) => void;
  onDeleteUser: (u: AdminUser) => void;
}

export default function UserAccountModal({
  viewingUserDetails,
  loadingUserDetails,
  currentUserId,
  users,
  onClose,
  onImpersonate,
  onOpenApiActivity,
  onOpenAttendance,
  onCustomizeAccess,
  onEditPageAccess,
  onGrantLifetime,
  onToggleUserStatus,
  onDeleteUser,
}: UserAccountModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [userDetailTab, setUserDetailTab] = useState<'overview' | 'projects' | 'tasks' | 'attendance'>('overview');

  useFocusTrap({
    containerRef: dialogRef,
    isOpen: Boolean(viewingUserDetails || loadingUserDetails),
    onClose: loadingUserDetails ? undefined : onClose,
  });

  const buildSummaryAdminUser = (details: AdminUserFullDetails): AdminUser => ({
    _id: details.user._id,
    name: details.user.name,
    email: details.user.email,
    avatar: details.user.avatar,
    isActive: details.user.isActive !== false,
    isSuperAdmin: Boolean(details.user.isSuperAdmin),
    accessScope: details.user.accessScope === 'custom' ? 'custom' : 'all',
    allowedPages: getUserAllowedPages(details.user),
    pageAccessOverride: Boolean(details.user.pageAccessOverride),
    isClockedIn: Boolean(details.user.isClockedIn),
    createdAt: details.user.createdAt,
    subscription: details.subscription,
    ownedProjectsCount: details.projects.owned.length,
    memberProjectsCount: details.projects.memberships.length,
  });

  return (
    <div
      onClick={() => { if (!loadingUserDetails) onClose(); }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.8)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 990,
        padding: 12,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={viewingUserDetails ? titleId : undefined}
        aria-label={viewingUserDetails ? undefined : 'Loading user account profile'}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="tf-card-pad"
        style={{
          background: 'var(--bg-surface)',
          backgroundColor: '#0f1018',
          border: '1px solid var(--bg-border)',
          borderRadius: 22,
          maxWidth: 880,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 25px 70px rgba(0,0,0,0.7)',
          outline: 'none',
        }}
      >
        {loadingUserDetails || !viewingUserDetails ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-secondary)' }}>
            Loading complete user account profile…
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 22, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14, flex: '1 1 220px', minWidth: 0 }}>
                <div style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  flexShrink: 0,
                  background: viewingUserDetails.user.isSuperAdmin
                    ? 'linear-gradient(135deg, #fbbf24, #d97706)'
                    : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#fff',
                  overflow: 'hidden',
                }}>
                  {viewingUserDetails.user.avatar ? (
                    <img src={viewingUserDetails.user.avatar} alt={viewingUserDetails.user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    viewingUserDetails.user.name[0]?.toUpperCase()
                  )}
                </div>
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 id={titleId} style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(19px, 3vw, 22px)', color: 'var(--text-primary)', margin: 0 }}>
                      {viewingUserDetails.user.name}
                    </h2>
                    {viewingUserDetails.user.isSuperAdmin && (
                      <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: 'rgba(251,191,36,0.2)', color: '#fbbf24', fontWeight: 700 }}>
                        SUPER ADMIN
                      </span>
                    )}
                    <span style={{
                      fontSize: 10,
                      padding: '2px 8px',
                      borderRadius: 10,
                      background: viewingUserDetails.user.isActive !== false ? 'rgba(74,222,128,0.15)' : 'rgba(239,68,68,0.18)',
                      color: viewingUserDetails.user.isActive !== false ? '#4ade80' : '#f87171',
                      fontWeight: 700,
                    }}>
                      {viewingUserDetails.user.isActive !== false ? 'ACTIVE' : 'SUSPENDED'}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2, overflowWrap: 'anywhere' }}>{viewingUserDetails.user.email}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4 }}>
                    Joined {new Date(viewingUserDetails.user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {' • '}Privacy: <strong>{viewingUserDetails.user.projectAddPrivacy || 'anyone'}</strong>
                    {viewingUserDetails.user.lastLogin && (
                      <> • Last Login: {new Date(viewingUserDetails.user.lastLogin).toLocaleString('en-IN')}</>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close user details"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: 6, color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Quick Root Actions */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <button
                type="button"
                onClick={() => onImpersonate(viewingUserDetails.user._id, viewingUserDetails.user.name)}
                style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(56,189,248,0.35)', background: 'rgba(56,189,248,0.14)', color: '#38bdf8', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Eye size={13} /> Open Live View as User
              </button>
              <button
                type="button"
                onClick={() => onOpenApiActivity(viewingUserDetails.user._id, viewingUserDetails.user.name)}
                style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(56,189,248,0.28)', background: 'rgba(56,189,248,0.08)', color: '#7dd3fc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Activity size={13} /> API Activity & IPs
              </button>
              <button
                type="button"
                onClick={() => {
                  const match = users.find((u) => u._id === viewingUserDetails.user._id);
                  onCustomizeAccess(match || buildSummaryAdminUser(viewingUserDetails));
                }}
                style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(129,140,248,0.35)', background: 'rgba(129,140,248,0.14)', color: '#a5b4fc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <SlidersHorizontal size={13} /> Customize Access / Custom Days
              </button>
              {!viewingUserDetails.subscription.isLifetime && (
                <button
                  type="button"
                  onClick={() => onGrantLifetime(buildSummaryAdminUser(viewingUserDetails))}
                  style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(251,191,36,0.35)', background: 'rgba(251,191,36,0.12)', color: '#fbbf24', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Crown size={13} /> Grant VIP Lifetime
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleUserStatus(buildSummaryAdminUser(viewingUserDetails))}
                style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.04)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {viewingUserDetails.user.isActive !== false ? <Ban size={13} /> : <UserCheck size={13} />}
                {viewingUserDetails.user.isActive !== false ? 'Suspend Account' : 'Activate Account'}
              </button>
              {viewingUserDetails.user._id !== currentUserId && (
                <button
                  type="button"
                  onClick={() => onDeleteUser(buildSummaryAdminUser(viewingUserDetails))}
                  style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Trash2 size={13} /> Delete User Forever
                </button>
              )}
            </div>

            {/* Modal Sub-Tabs */}
            <div className="tf-tabs-bar" style={{ marginBottom: 18 }}>
              {[
                { id: 'overview', label: 'Subscription & Billing', icon: Sparkles },
                { id: 'projects', label: `Projects (${viewingUserDetails.projects.memberships.length})`, icon: Briefcase },
                { id: 'tasks', label: `Tasks (${viewingUserDetails.tasks.breakdown.total || 0})`, icon: CheckSquare },
                { id: 'attendance', label: 'Attendance & Meetings', icon: Clock },
              ].map((t) => {
                const Icon = t.icon;
                const active = userDetailTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setUserDetailTab(t.id as typeof userDetailTab)}
                    style={{
                      background: 'none',
                      border: 'none',
                      borderBottom: active ? '2px solid #fbbf24' : '2px solid transparent',
                      padding: '8px 12px',
                      color: active ? '#fbbf24' : 'var(--text-secondary)',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Icon size={14} /> {t.label}
                  </button>
                );
              })}
            </div>

            {/* SUB-TAB 1: Subscription & History */}
            {userDetailTab === 'overview' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 20 }}>
                  <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Current Plan</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginTop: 4 }}>
                      {(() => {
                        const meta = getSubscriptionDisplayMeta(
                          viewingUserDetails.subscription,
                          viewingUserDetails.user.accessScope
                        );
                        if (meta.isPageWiseOnly) {
                          const count = getUserAllowedPages(viewingUserDetails.user).length;
                          return `Page-Wise Access (${count}/${ALL_APP_PAGES.length} pages)`;
                        }
                        if (meta.isLifetime) return 'Lifetime VIP (Admin Grant)';
                        if (meta.isCustomGrant || meta.isManualGrant) {
                          return `Custom Subscription (${meta.customDays || viewingUserDetails.subscription.daysRemaining}d)`;
                        }
                        return viewingUserDetails.subscription.plan.toUpperCase();
                      })()}
                    </div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Status</div>
                    <div style={{ marginTop: 4 }}>
                      {getSubBadge(viewingUserDetails.subscription, viewingUserDetails.user.accessScope)}
                    </div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Access Ends</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginTop: 4 }}>
                      {viewingUserDetails.user.accessScope === 'custom' &&
                      !viewingUserDetails.subscription.razorpayPaymentId &&
                      viewingUserDetails.subscription.status !== 'trialing'
                        ? '—'
                        : viewingUserDetails.subscription.isLifetime
                        ? 'Never'
                        : viewingUserDetails.subscription.currentPeriodEnd
                        ? new Date(viewingUserDetails.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                        : '—'}
                    </div>
                  </div>
                  <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Days Remaining</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: '#4ade80', marginTop: 4 }}>
                      {viewingUserDetails.user.accessScope === 'custom' &&
                      !viewingUserDetails.subscription.razorpayPaymentId &&
                      viewingUserDetails.subscription.status !== 'trialing'
                        ? 'Page-Wise Only'
                        : viewingUserDetails.subscription.isLifetime
                        ? 'Unlimited'
                        : `${viewingUserDetails.subscription.daysRemaining} days`}
                    </div>
                  </div>
                </div>

                {/* Page-Wise Access Summary */}
                <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', marginBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                        Page-Wise Access:{' '}
                        <span style={{ color: viewingUserDetails.user.accessScope === 'custom' ? '#38bdf8' : '#4ade80' }}>
                          {viewingUserDetails.user.accessScope === 'custom'
                            ? `Custom (${getUserAllowedPages(viewingUserDetails.user).length}/${ALL_APP_PAGES.length} pages)`
                            : 'Everything (All Pages)'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        Controls which workspace pages this user can open after payment or on custom plans.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const match = users.find((u) => u._id === viewingUserDetails.user._id);
                        const summary = match || buildSummaryAdminUser(viewingUserDetails);
                        if (onEditPageAccess) {
                          onEditPageAccess(summary);
                        } else {
                          onCustomizeAccess(summary);
                        }
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid rgba(56,189,248,0.35)',
                        background: 'rgba(56,189,248,0.12)',
                        color: '#38bdf8',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <SlidersHorizontal size={12} /> Change Page Access
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(() => {
                      const allowed = getUserAllowedPages(viewingUserDetails.user);
                      return ALL_APP_PAGES.map((page) => {
                        const enabled = allowed.includes(page.key);
                        return (
                          <span
                            key={page.key}
                            style={{
                              fontSize: 11,
                              padding: '3px 9px',
                              borderRadius: 8,
                              fontWeight: 600,
                              background: enabled ? 'rgba(74, 222, 128, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                              color: enabled ? '#4ade80' : 'var(--text-muted)',
                              border: enabled ? '1px solid rgba(74, 222, 128, 0.28)' : '1px solid rgba(255, 255, 255, 0.07)',
                              textDecoration: enabled ? 'none' : 'line-through',
                              opacity: enabled ? 1 : 0.65,
                            }}
                          >
                            {page.label}
                          </span>
                        );
                      });
                    })()}
                  </div>
                </div>

                <h4 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 10px' }}>
                  Payment & Admin Override History
                </h4>
                {(!viewingUserDetails.subscription.history || viewingUserDetails.subscription.history.length === 0) ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '16px 0' }}>No payment or access override history yet.</div>
                ) : (
                  <div className="tf-scroll-x">
                    <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px' }}>Date</th>
                          <th style={{ padding: '8px 10px' }}>Description / Plan</th>
                          <th style={{ padding: '8px 10px' }}>Amount</th>
                          <th style={{ padding: '8px 10px' }}>Source</th>
                          <th style={{ padding: '8px 10px' }}>ID</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...viewingUserDetails.subscription.history].reverse().map((h, i) => (
                          <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                            <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{new Date(h.paidAt).toLocaleDateString('en-IN')}</td>
                            <td style={{ padding: '8px 10px', color: 'var(--text-primary)' }}>{h.plan}</td>
                            <td style={{ padding: '8px 10px', color: '#4ade80' }}>₹{h.amount}</td>
                            <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>{h.gateway || h.method || 'Razorpay'}</td>
                            <td style={{ padding: '8px 10px', color: 'var(--text-muted)', fontFamily: 'DM Mono, monospace' }}>{h.paymentId || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 2: Projects & Roles */}
            {userDetailTab === 'projects' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {viewingUserDetails.projects.memberships.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '20px 0' }}>User does not belong to any projects yet.</div>
                ) : (
                  viewingUserDetails.projects.memberships.map((m) => (
                    <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '12px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 3, background: m.project.color || 'var(--accent-primary)' }} />
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 14 }}>{m.project.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Role: <strong style={{ color: m.role === 'admin' ? '#fbbf24' : 'var(--text-secondary)' }}>{m.role.toUpperCase()}</strong>
                            {' • '}Status: {m.project.status}
                            {m.project.isDeleted && ' • (IN TRASH)'}
                          </div>
                        </div>
                      </div>
                      {!m.project.isDeleted && (
                        <Link
                          href={`/projects/${m.project._id}`}
                          style={{ fontSize: 12, color: '#a5b4fc', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          Open Workspace <ExternalLink size={12} />
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* SUB-TAB 3: Tasks */}
            {userDetailTab === 'tasks' && (
              <div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                  {Object.entries(viewingUserDetails.tasks.breakdown).map(([k, v]) => (
                    <div key={k} style={{ padding: '8px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                      <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>{k.replace('_', ' ')}: </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{v}</strong>
                    </div>
                  ))}
                  <div style={{ padding: '8px 14px', borderRadius: 10, background: 'rgba(129,140,248,0.1)', border: '1px solid rgba(129,140,248,0.25)', fontSize: 12 }}>
                    <span style={{ color: '#a5b4fc' }}>Tasks Created: </span>
                    <strong style={{ color: '#fff' }}>{viewingUserDetails.tasks.createdCount}</strong>
                  </div>
                </div>

                {viewingUserDetails.tasks.recentAssigned.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No assigned tasks.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {viewingUserDetails.tasks.recentAssigned.map((t) => (
                      <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '10px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', fontSize: 13 }}>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{t.title}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {t.project?.name || 'Project'} • Priority: {t.priority}
                          </div>
                        </div>
                        <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 4: Attendance & Meetings */}
            {userDetailTab === 'attendance' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                      Current Shift: <strong style={{ color: viewingUserDetails.user.isClockedIn ? '#4ade80' : 'var(--text-muted)' }}>{viewingUserDetails.user.isClockedIn ? 'Clocked In' : 'Clocked Out'}</strong>
                    </div>
                    <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                      Recent Shifts: <strong style={{ color: 'var(--text-primary)' }}>{viewingUserDetails.attendance.totalLogs}</strong>
                    </div>
                    <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                      Logged Time: <strong style={{ color: '#38bdf8' }}>{Math.round(viewingUserDetails.attendance.totalWorkedMinutes / 60)}h {viewingUserDetails.attendance.totalWorkedMinutes % 60}m</strong>
                    </div>
                  </div>
                  {onOpenAttendance && (
                    <button
                      type="button"
                      onClick={() => onOpenAttendance(viewingUserDetails.user._id)}
                      className="btn-ghost"
                      style={{ padding: '7px 12px', fontSize: 12, color: '#2dd4bf', borderColor: 'rgba(45, 212, 191, 0.3)' }}
                    >
                      Open Full Attendance History →
                    </button>
                  )}
                </div>

                <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px' }}>Recent Attendance Logs</h4>
                {viewingUserDetails.attendance.logs.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>No attendance logs recorded.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
                    {viewingUserDetails.attendance.logs.slice(0, 8).map((log) => (
                      <div key={log._id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', fontSize: 12 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {new Date(log.clockIn).toLocaleString('en-IN')} → {new Date(log.clockOut).toLocaleTimeString('en-IN')}
                          {(log.clockInIp || log.clockOutIp) && (
                            <span style={{ marginLeft: 8, fontFamily: 'DM Mono, monospace', color: '#38bdf8', fontSize: 11 }}>
                              [{log.clockInIp || '—'} → {log.clockOutIp || '—'}]
                            </span>
                          )}
                        </span>
                        <span style={{ color: '#4ade80', fontWeight: 600 }}>{log.durationMinutes} min</span>
                      </div>
                    ))}
                  </div>
                )}

                <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px' }}>Meetings ({viewingUserDetails.meetings.length})</h4>
                {viewingUserDetails.meetings.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No meetings found.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {viewingUserDetails.meetings.slice(0, 6).map((mt) => (
                      <div key={mt._id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', fontSize: 12 }}>
                        <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{mt.title}</span>
                        <span style={{ color: 'var(--text-muted)' }}>{new Date(mt.startTime).toLocaleDateString('en-IN')} • {mt.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
