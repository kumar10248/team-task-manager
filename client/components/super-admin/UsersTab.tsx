'use client';
import Link from 'next/link';
import { isAuthorizedSuperAdminEmail } from '@/lib/adminConfig';
import { AdminUser } from '@/lib/api';
import { ALL_APP_PAGES, ALL_PAGE_KEYS, getUserAllowedPages } from '@/lib/pageAccess';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { getSubBadge } from './adminShared';
import {
  Search,
  Filter,
  Eye,
  FileText,
  SlidersHorizontal,
  Layers,
  Crown,
  Ban,
  UserCheck,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface UsersTabProps {
  users: AdminUser[];
  currentUserId?: string;
  search: string;
  statusFilter: string;
  loading?: boolean;
  filterKey?: string;
  actionLoading: string | null;
  onSearchChange: (val: string) => void;
  onStatusFilterChange?: (val: string) => void;
  buildStatusHref?: (statusId: string) => string;
  onOpenUserDetails: (userId: string) => void;
  onImpersonate: (userId: string, name: string) => void;
  onCustomizeAccess: (u: AdminUser) => void;
  onEditPageAccess: (u: AdminUser) => void;
  onGrantLifetime: (u: AdminUser) => void;
  onToggleUserStatus: (u: AdminUser) => void;
  onToggleSuperAdmin: (u: AdminUser) => void;
  onDeleteUser: (u: AdminUser) => void;
}

export default function UsersTab({
  users,
  currentUserId,
  search,
  statusFilter,
  loading = false,
  filterKey = `${search}|${statusFilter}`,
  actionLoading,
  onSearchChange,
  onStatusFilterChange,
  buildStatusHref,
  onOpenUserDetails,
  onImpersonate,
  onCustomizeAccess,
  onEditPageAccess,
  onGrantLifetime,
  onToggleUserStatus,
  onToggleSuperAdmin,
  onDeleteUser,
}: UsersTabProps) {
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 10, padding: '8px 14px', width: '100%', maxWidth: 320, flex: '1 1 220px' }}>
          <Search size={15} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search user by name or email…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Filter size={13} /> Filter:
          </span>
          {[
            { id: 'all', label: 'All Users' },
            { id: 'active', label: 'Active Paid' },
            { id: 'trialing', label: 'Free Trial' },
            { id: 'lifetime', label: '👑 Lifetime VIP' },
            { id: 'expired', label: 'Expired' },
            { id: 'suspended', label: 'Suspended' },
          ].map((f) => {
            const href = buildStatusHref
              ? buildStatusHref(f.id)
              : f.id === 'all'
                ? '/admin/users'
                : `/admin/users?status=${f.id}`;
            if (buildStatusHref || !onStatusFilterChange) {
              return (
                <Link
                  key={f.id}
                  href={href}
                  style={{
                    textDecoration: 'none',
                    background: statusFilter === f.id ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                    border: statusFilter === f.id ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                    color: statusFilter === f.id ? '#fbbf24' : 'var(--text-secondary)',
                    borderRadius: 8,
                    padding: '5px 12px',
                    fontSize: 12,
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {f.label}
                </Link>
              );
            }
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onStatusFilterChange(f.id)}
                style={{
                  background: statusFilter === f.id ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                  border: statusFilter === f.id ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                  color: statusFilter === f.id ? '#fbbf24' : 'var(--text-secondary)',
                  borderRadius: 8,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <SmoothFilterContainer filterKey={filterKey} loading={loading}>
        {users.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            {loading ? 'Loading users…' : 'No user accounts match your current filter.'}
          </div>
        ) : (
          <div className="tf-scroll-x">
            <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
              <th style={{ padding: '12px 14px' }}>User Details</th>
              <th style={{ padding: '12px 14px' }}>Subscription Plan</th>
              <th style={{ padding: '12px 14px' }}>Access Expiry</th>
              <th style={{ padding: '12px 14px' }}>Workspaces</th>
              <th style={{ padding: '12px 14px', textAlign: 'right' }}>Super Admin Controls</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.03)', opacity: u.isActive === false ? 0.65 : 1 }}>
                <td style={{ padding: '14px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: u.isSuperAdmin ? 'linear-gradient(135deg, #fbbf24, #d97706)' : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 13,
                      fontWeight: 600,
                      color: '#fff',
                      flexShrink: 0,
                      overflow: 'hidden',
                    }}>
                      {u.avatar ? (
                        <img src={u.avatar} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        u.name[0]?.toUpperCase()
                      )}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => onOpenUserDetails(u._id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            fontSize: 13,
                            textAlign: 'left',
                          }}
                          title="Click to inspect full account"
                        >
                          {u.name}
                        </button>
                        {u.isSuperAdmin && (
                          <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 6, background: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', fontWeight: 700 }}>
                            ADMIN
                          </span>
                        )}
                        {u.isActive === false && (
                          <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', fontWeight: 700 }}>
                            SUSPENDED
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</span>
                    </div>
                  </div>
                </td>

                <td style={{ padding: '14px 14px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
                    {getSubBadge(u.subscription, u.accessScope)}
                    {(() => {
                      const isCustom = u.accessScope === 'custom';
                      const allowed = getUserAllowedPages(u);
                      const allowedLabels = ALL_APP_PAGES
                        .filter((p) => allowed.includes(p.key))
                        .map((p) => p.label)
                        .join(', ');
                      return (
                        <span
                          title={isCustom ? `Enabled pages: ${allowedLabels || 'None'}` : 'Full access to all pages'}
                          style={{
                            fontSize: 10,
                            padding: '2px 8px',
                            borderRadius: 12,
                            fontWeight: 600,
                            background: isCustom ? 'rgba(56, 189, 248, 0.12)' : 'rgba(129, 140, 248, 0.1)',
                            color: isCustom ? '#38bdf8' : '#a5b4fc',
                            border: isCustom ? '1px solid rgba(56, 189, 248, 0.28)' : '1px solid rgba(129, 140, 248, 0.22)',
                          }}
                        >
                          {isCustom
                            ? `Pages: ${allowed.length}/${ALL_PAGE_KEYS.length}`
                            : 'Everything (All Pages)'}
                        </span>
                      );
                    })()}
                  </div>
                </td>

                <td style={{ padding: '14px 14px' }}>
                  {u.accessScope === 'custom' && !u.subscription.razorpayPaymentId && u.subscription.status !== 'trialing' ? (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  ) : u.subscription.isLifetime ? (
                    <span style={{ color: '#fbbf24', fontWeight: 600 }}>Permanent Access</span>
                  ) : u.subscription.currentPeriodEnd ? (
                    <div style={{ fontSize: 12 }}>
                      <div style={{ color: 'var(--text-primary)' }}>
                        {new Date(u.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                      <div style={{ color: u.subscription.daysRemaining > 0 ? 'var(--text-muted)' : '#f87171' }}>
                        {u.subscription.daysRemaining > 0 ? `${u.subscription.daysRemaining} days left` : 'Expired'}
                      </div>
                    </div>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  )}
                </td>

                <td style={{ padding: '14px 14px', color: 'var(--text-secondary)' }}>
                  <div><strong>{u.ownedProjectsCount}</strong> owned</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.memberProjectsCount} joined</div>
                </td>

                <td style={{ padding: '14px 14px', textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => onImpersonate(u._id, u.name)}
                      disabled={actionLoading === u._id}
                      title="Open Full Live App View as This User"
                      style={{
                        background: 'rgba(56, 189, 248, 0.14)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        borderRadius: 8,
                        padding: '6px 10px',
                        color: '#38bdf8',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Eye size={12} /> View Account
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenUserDetails(u._id)}
                      title="Inspect Account Details, Attendance & Payment History"
                      style={{
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <FileText size={12} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditPageAccess(u)}
                      title="Page-Wise Access Control (Does Not Activate Subscription)"
                      style={{
                        background: 'rgba(56, 189, 248, 0.12)',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        borderRadius: 8,
                        padding: '6px 10px',
                        color: '#38bdf8',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Layers size={12} /> Page Access
                    </button>

                    <button
                      type="button"
                      onClick={() => onCustomizeAccess(u)}
                      title="Customize Subscription Plan & Days"
                      style={{
                        background: 'rgba(129, 140, 248, 0.12)',
                        border: '1px solid rgba(129, 140, 248, 0.35)',
                        borderRadius: 8,
                        padding: '6px 10px',
                        color: '#a5b4fc',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <SlidersHorizontal size={12} /> Custom Days
                    </button>

                    {!u.subscription.isLifetime && (
                      <button
                        type="button"
                        onClick={() => onGrantLifetime(u)}
                        disabled={actionLoading === u._id}
                        title="Grant Free Lifetime Pro Access"
                        style={{
                          background: 'rgba(251, 191, 36, 0.1)',
                          border: '1px solid rgba(251, 191, 36, 0.3)',
                          borderRadius: 8,
                          padding: '6px 8px',
                          color: '#fbbf24',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Crown size={12} /> VIP
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleUserStatus(u)}
                      disabled={actionLoading === u._id}
                      title={u.isActive !== false ? 'Suspend Account' : 'Activate Account'}
                      style={{
                        background: u.isActive !== false ? 'rgba(255, 255, 255, 0.04)' : 'rgba(74, 222, 128, 0.12)',
                        border: u.isActive !== false ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(74, 222, 128, 0.3)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        color: u.isActive !== false ? 'var(--text-muted)' : '#4ade80',
                        cursor: 'pointer',
                      }}
                    >
                      {u.isActive !== false ? <Ban size={12} /> : <UserCheck size={12} />}
                    </button>

                    {(u.isSuperAdmin || isAuthorizedSuperAdminEmail(u.email)) && (
                      <button
                        type="button"
                        onClick={() => onToggleSuperAdmin(u)}
                        disabled={actionLoading === u._id || u._id === currentUserId}
                        title={
                          u._id === currentUserId
                            ? 'Exclusive Super Admin account'
                            : u.isSuperAdmin
                            ? 'Remove Super Admin role'
                            : 'Restore Super Admin role'
                        }
                        style={{
                          background: 'none',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                          borderRadius: 8,
                          padding: '6px 8px',
                          color: u.isSuperAdmin ? '#fbbf24' : 'var(--text-muted)',
                          cursor: actionLoading === u._id || u._id === currentUserId ? 'not-allowed' : 'pointer',
                          opacity: u._id === currentUserId ? 0.5 : 1,
                        }}
                      >
                        <ShieldCheck size={12} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteUser(u)}
                      disabled={actionLoading === u._id || u._id === currentUserId}
                      title="Permanently Delete User"
                      style={{
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        color: '#f87171',
                        cursor: u._id === currentUserId ? 'not-allowed' : 'pointer',
                        opacity: u._id === currentUserId ? 0.35 : 1,
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        )}
      </SmoothFilterContainer>
    </div>
  );
}
