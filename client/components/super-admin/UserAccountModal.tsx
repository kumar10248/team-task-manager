'use client';
import { useState, useRef, useId } from 'react';
import Link from 'next/link';
import { adminApi, AdminUser, AdminUserFullDetails, triggerBlobDownload } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { ALL_APP_PAGES, getUserAllowedPages } from '@/lib/pageAccess';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';
import { useFocusTrap } from '@/lib/useFocusTrap';
import { getSubBadge } from './adminShared';
import { Button } from '@/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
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
  Download,
  RefreshCw,
} from 'lucide-react';

interface UserAccountModalProps {
  viewingUserDetails: AdminUserFullDetails | null;
  loadingUserDetails: boolean;
  currentUserId?: string;
  users: AdminUser[];
  onClose: () => void;
  /** Optional actions: leave one out to hide its button (no permission). */
  onImpersonate?: (userId: string, name: string) => void;
  onOpenApiActivity?: (userId: string, name: string) => void;
  onOpenAttendance?: (userId: string) => void;
  onCustomizeAccess?: (u: AdminUser) => void;
  onEditPageAccess?: (u: AdminUser) => void;
  onGrantLifetime?: (u: AdminUser) => void;
  onToggleUserStatus?: (u: AdminUser) => void;
  onDeleteUser?: (u: AdminUser) => void;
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
  const toast = useToast();
  const [userDetailTab, setUserDetailTab] = useState<'overview' | 'projects' | 'tasks' | 'attendance'>('overview');
  const [downloadingInvoiceKey, setDownloadingInvoiceKey] = useState<string | null>(null);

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
        background: 'var(--color-overlay)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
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
          background: 'var(--tf-glass-elevated)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          border: '1px solid var(--tf-glass-edge)',
          borderRadius: 14,
          maxWidth: 880,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-popover)',
          outline: 'none',
        }}
      >
        {loadingUserDetails || !viewingUserDetails ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--color-text-muted)' }}>
            Loading complete user account profile…
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, flex: '1 1 220px', minWidth: 0 }}>
                <div style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  flexShrink: 0,
                  background: viewingUserDetails.user.isSuperAdmin
                    ? 'var(--color-navy)'
                    : 'var(--color-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 20,
                  fontWeight: 600,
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
                    <h2 id={titleId} style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
                      {viewingUserDetails.user.name}
                    </h2>
                    {viewingUserDetails.user.isSuperAdmin && (
                      <span className="badge badge-info">
                        SUPER ADMIN
                      </span>
                    )}
                    <span className={`badge ${viewingUserDetails.user.isActive !== false ? 'badge-success' : 'badge-danger'}`}>
                      {viewingUserDetails.user.isActive !== false ? 'ACTIVE' : 'SUSPENDED'}
                    </span>
                  </div>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 2, overflowWrap: 'anywhere' }}>{viewingUserDetails.user.email}</div>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 12, marginTop: 4 }}>
                    Joined {new Date(viewingUserDetails.user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {' • '}Privacy: <strong>{viewingUserDetails.user.projectAddPrivacy || 'anyone'}</strong>
                    {viewingUserDetails.user.lastLogin && (
                      <> • Last Login: {new Date(viewingUserDetails.user.lastLogin).toLocaleString('en-IN')}</>
                    )}
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Close user details"
                className="shrink-0 text-muted-foreground"
              >
                <X size={18} />
              </Button>
            </div>

            {/* Quick Root Actions */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24, padding: 12, borderRadius: 12, background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
              {onImpersonate && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onImpersonate(viewingUserDetails.user._id, viewingUserDetails.user.name)}
                >
                  <Eye size={13} /> Open Live View as User
                </Button>
              )}
              {onOpenApiActivity && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenApiActivity(viewingUserDetails.user._id, viewingUserDetails.user.name)}
                >
                  <Activity size={13} /> API Activity & IPs
                </Button>
              )}
              {onCustomizeAccess && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const match = users.find((u) => u._id === viewingUserDetails.user._id);
                    onCustomizeAccess(match || buildSummaryAdminUser(viewingUserDetails));
                  }}
                >
                  <SlidersHorizontal size={13} /> Customize Access / Custom Days
                </Button>
              )}
              {onGrantLifetime && !viewingUserDetails.subscription.isLifetime && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onGrantLifetime(buildSummaryAdminUser(viewingUserDetails))}
                >
                  <Crown size={13} /> Grant VIP Lifetime
                </Button>
              )}
              {onToggleUserStatus && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onToggleUserStatus(buildSummaryAdminUser(viewingUserDetails))}
                >
                  {viewingUserDetails.user.isActive !== false ? <Ban size={13} /> : <UserCheck size={13} />}
                  {viewingUserDetails.user.isActive !== false ? 'Suspend Account' : 'Activate Account'}
                </Button>
              )}
              {onDeleteUser && viewingUserDetails.user._id !== currentUserId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onDeleteUser(buildSummaryAdminUser(viewingUserDetails))}
                  className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                >
                  <Trash2 size={13} /> Delete User Forever
                </Button>
              )}
            </div>

            {/* Modal Sub-Tabs */}
            <div className="tf-tabs-bar" style={{ marginBottom: 16 }}>
              {[
                { id: 'overview', label: 'Subscription & Billing', icon: Sparkles },
                { id: 'projects', label: `Projects (${viewingUserDetails.projects.memberships.length})`, icon: Briefcase },
                { id: 'tasks', label: `Tasks (${viewingUserDetails.tasks.breakdown.total || 0})`, icon: CheckSquare },
                { id: 'attendance', label: 'Attendance & Meetings', icon: Clock },
              ].map((t) => {
                const Icon = t.icon;
                const active = userDetailTab === t.id;
                return (
                  <Button
                    key={t.id}
                    type="button"
                    variant="ghost"
                    onClick={() => setUserDetailTab(t.id as typeof userDetailTab)}
                    aria-pressed={active}
                    className={`h-auto rounded-none border-0 border-b-2 px-3 py-2 text-sm font-medium hover:bg-transparent dark:hover:bg-transparent ${
                      active
                        ? 'border-b-primary text-primary hover:text-primary'
                        : 'border-b-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon size={14} /> {t.label}
                  </Button>
                );
              })}
            </div>

            {/* SUB-TAB 1: Subscription & History */}
            {userDetailTab === 'overview' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 24 }}>
                  <div style={{ padding: 16, borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Current Plan</div>
                    <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginTop: 4 }}>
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
                  <div style={{ padding: 16, borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Status</div>
                    <div style={{ marginTop: 4 }}>
                      {getSubBadge(viewingUserDetails.subscription, viewingUserDetails.user.accessScope)}
                    </div>
                  </div>
                  <div style={{ padding: 16, borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Access Ends</div>
                    <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginTop: 4 }}>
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
                  <div style={{ padding: 16, borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Days Remaining</div>
                    <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginTop: 4 }}>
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
                <div style={{ padding: 16, borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)', marginBottom: 24 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
                        Page-Wise Access:{' '}
                        <span style={{ color: viewingUserDetails.user.accessScope === 'custom' ? 'var(--color-primary)' : 'var(--color-success-text)' }}>
                          {viewingUserDetails.user.accessScope === 'custom'
                            ? `Custom (${getUserAllowedPages(viewingUserDetails.user).length}/${ALL_APP_PAGES.length} pages)`
                            : 'Everything (All Pages)'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                        Controls which workspace pages this user can open after payment or on custom plans.
                      </div>
                    </div>
                    {(onEditPageAccess || onCustomizeAccess) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const match = users.find((u) => u._id === viewingUserDetails.user._id);
                          const summary = match || buildSummaryAdminUser(viewingUserDetails);
                          if (onEditPageAccess) {
                            onEditPageAccess(summary);
                          } else if (onCustomizeAccess) {
                            onCustomizeAccess(summary);
                          }
                        }}
                      >
                        <SlidersHorizontal size={12} /> Change Page Access
                      </Button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {(() => {
                      const allowed = getUserAllowedPages(viewingUserDetails.user);
                      return ALL_APP_PAGES.map((page) => {
                        const enabled = allowed.includes(page.key);
                        return (
                          <span
                            key={page.key}
                            style={{
                              fontSize: 12,
                              padding: '2px 10px',
                              borderRadius: 999,
                              fontWeight: 500,
                              background: enabled ? 'var(--color-success-bg)' : 'var(--color-neutral-soft)',
                              color: enabled ? 'var(--color-success-text)' : 'var(--color-text-muted)',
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

                <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 12px' }}>
                  Payment & Admin Override History
                </h4>
                {(!viewingUserDetails.subscription.history || viewingUserDetails.subscription.history.length === 0) ? (
                  <div style={{ fontSize: 14, color: 'var(--color-text-muted)', padding: '16px 0' }}>No payment or access override history yet.</div>
                ) : (
                  <div className="tf-scroll-x">
                    <Table className="min-w-[37.1429rem]">
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="px-4 text-xs font-medium text-muted-foreground">Date</TableHead>
                          <TableHead className="px-4 text-xs font-medium text-muted-foreground">Description / Plan</TableHead>
                          <TableHead className="px-4 text-xs font-medium text-muted-foreground">Amount</TableHead>
                          <TableHead className="px-4 text-xs font-medium text-muted-foreground">Source</TableHead>
                          <TableHead className="px-4 text-xs font-medium text-muted-foreground">ID</TableHead>
                          <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Invoice</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {[...viewingUserDetails.subscription.history].reverse().map((h, i, arr) => {
                          const originalIndex = arr.length - 1 - i;
                          const invoiceRef = h.paymentId || h.orderId || `idx-${originalIndex}`;
                          const dlKey = `${viewingUserDetails.user._id}:${invoiceRef}:${originalIndex}`;
                          const isDownloading = downloadingInvoiceKey === dlKey;
                          return (
                            <TableRow key={`${invoiceRef}-${originalIndex}`}>
                              <TableCell className="px-4 py-3 text-muted-foreground">{new Date(h.paidAt).toLocaleDateString('en-IN')}</TableCell>
                              <TableCell className="px-4 py-3 text-foreground">{h.plan}</TableCell>
                              <TableCell className="px-4 py-3 font-medium text-teal">₹{h.amount}</TableCell>
                              <TableCell className="px-4 py-3 text-muted-foreground">{h.gateway || h.method || 'Razorpay'}</TableCell>
                              <TableCell className="px-4 py-3 text-muted-foreground">{h.paymentId || '—'}</TableCell>
                              <TableCell className="px-4 py-3 text-right">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isDownloading}
                                  onClick={async () => {
                                    setDownloadingInvoiceKey(dlKey);
                                    try {
                                      const { blob, filename } = await adminApi.downloadInvoice(viewingUserDetails.user._id, invoiceRef);
                                      triggerBlobDownload(blob, filename);
                                    } catch (err) {
                                      toast(err instanceof Error ? err.message : 'Failed to download invoice', 'error');
                                    } finally {
                                      setDownloadingInvoiceKey((prev) => (prev === dlKey ? null : prev));
                                    }
                                  }}
                                  title="Download Payment Invoice PDF"
                                >
                                  {isDownloading ? (
                                    <>
                                      <RefreshCw className="size-3 animate-spin" /> Downloading…
                                    </>
                                  ) : (
                                    <>
                                      <Download className="size-3" /> Invoice
                                    </>
                                  )}
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 2: Projects & Roles */}
            {userDetailTab === 'projects' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {viewingUserDetails.projects.memberships.length === 0 ? (
                  <div style={{ fontSize: 14, color: 'var(--color-text-muted)', padding: '24px 0' }}>User does not belong to any projects yet.</div>
                ) : (
                  viewingUserDetails.projects.memberships.map((m) => (
                    <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '12px 16px', borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 3, background: m.project.color || 'var(--color-primary)' }} />
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--color-text)', fontSize: 14 }}>{m.project.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                            Role: <strong style={{ color: m.role === 'admin' ? 'var(--color-primary)' : 'var(--color-text)', fontWeight: 500 }}>{m.role.toUpperCase()}</strong>
                            {' • '}Status: {m.project.status}
                            {m.project.isDeleted && ' • (IN TRASH)'}
                          </div>
                        </div>
                      </div>
                      {!m.project.isDeleted && (
                        <Link
                          href={`/projects/${m.project._id}`}
                          style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-primary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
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
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                  {Object.entries(viewingUserDetails.tasks.breakdown).map(([k, v]) => (
                    <div key={k} style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: 12 }}>
                      <span style={{ color: 'var(--color-text-muted)', textTransform: 'capitalize' }}>{k.replace('_', ' ')}: </span>
                      <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{v}</strong>
                    </div>
                  ))}
                  <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--color-primary-soft)', border: '1px solid transparent', fontSize: 12 }}>
                    <span style={{ color: 'var(--color-primary)' }}>Tasks Created: </span>
                    <strong style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{viewingUserDetails.tasks.createdCount}</strong>
                  </div>
                </div>

                {viewingUserDetails.tasks.recentAssigned.length === 0 ? (
                  <div style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>No assigned tasks.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {viewingUserDetails.tasks.recentAssigned.map((t) => (
                      <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '12px 16px', borderRadius: 12, background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: 14 }}>
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--color-text)' }}>{t.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                            {t.project?.name || 'Project'} • Priority: {t.priority}
                          </div>
                        </div>
                        <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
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
                    <div style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Current Shift: <strong style={{ color: viewingUserDetails.user.isClockedIn ? 'var(--color-success-text)' : 'var(--color-text-muted)', fontWeight: 600 }}>{viewingUserDetails.user.isClockedIn ? 'Clocked In' : 'Clocked Out'}</strong>
                    </div>
                    <div style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Recent Shifts: <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{viewingUserDetails.attendance.totalLogs}</strong>
                    </div>
                    <div style={{ padding: '8px 16px', borderRadius: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Logged Time: <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{Math.round(viewingUserDetails.attendance.totalWorkedMinutes / 60)}h {viewingUserDetails.attendance.totalWorkedMinutes % 60}m</strong>
                    </div>
                  </div>
                  {onOpenAttendance && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenAttendance(viewingUserDetails.user._id)}
                    >
                      Open Full Attendance History →
                    </Button>
                  )}
                </div>

                <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px' }}>Recent Attendance Logs</h4>
                {viewingUserDetails.attendance.logs.length === 0 ? (
                  <div style={{ fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 16 }}>No attendance logs recorded.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                    {viewingUserDetails.attendance.logs.slice(0, 8).map((log) => (
                      <div key={log._id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'var(--color-bg)', fontSize: 12 }}>
                        <span style={{ color: 'var(--color-text-muted)' }}>
                          {new Date(log.clockIn).toLocaleString('en-IN')} → {new Date(log.clockOut).toLocaleTimeString('en-IN')}
                          {(log.clockInIp || log.clockOutIp) && (
                            <span style={{ marginLeft: 8, color: 'var(--color-primary)', fontSize: 12 }}>
                              [{log.clockInIp || '—'} → {log.clockOutIp || '—'}]
                            </span>
                          )}
                        </span>
                        <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>{log.durationMinutes} min</span>
                      </div>
                    ))}
                  </div>
                )}

                <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px' }}>Meetings ({viewingUserDetails.meetings.length})</h4>
                {viewingUserDetails.meetings.length === 0 ? (
                  <div style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>No meetings found.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {viewingUserDetails.meetings.slice(0, 6).map((mt) => (
                      <div key={mt._id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'var(--color-bg)', fontSize: 12 }}>
                        <span style={{ color: 'var(--color-text)', fontWeight: 500 }}>{mt.title}</span>
                        <span style={{ color: 'var(--color-text-muted)' }}>{new Date(mt.startTime).toLocaleDateString('en-IN')} • {mt.status}</span>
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
