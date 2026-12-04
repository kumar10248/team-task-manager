'use client';
import Link from 'next/link';
import { AdminUser } from '@/lib/api';
import { ALL_APP_PAGES, ALL_PAGE_KEYS, getUserAllowedPages } from '@/lib/pageAccess';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { getSubBadge } from './adminShared';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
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
  Users,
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
    <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
      <CardContent className="tf-card-pad">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3.5">
          <div className="relative w-full max-w-[320px] flex-1 basis-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search user by name or email…"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-9 bg-white/[0.03] pl-9 text-[13px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Filter className="size-3" /> Filter:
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
              const active = statusFilter === f.id;
              const activeClass = 'border-amber-400/40 bg-amber-400/15 text-amber-400';
              const idleClass = 'border-white/10 bg-white/[0.03] text-muted-foreground';

              if (buildStatusHref || !onStatusFilterChange) {
                return (
                  <Button
                    key={f.id}
                    render={<Link href={href} />}
                    variant="outline"
                    size="sm"
                    className={active ? activeClass : idleClass}
                  >
                    {f.label}
                  </Button>
                );
              }
              return (
                <Button
                  key={f.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onStatusFilterChange(f.id)}
                  className={active ? activeClass : idleClass}
                >
                  {f.label}
                </Button>
              );
            })}
          </div>
        </div>

        <SmoothFilterContainer filterKey={filterKey} loading={loading}>
          {users.length === 0 ? (
            <Empty className="py-11">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users className="size-6 text-muted-foreground" />
                </EmptyMedia>
                <EmptyTitle>{loading ? 'Loading users…' : 'No Users Found'}</EmptyTitle>
                <EmptyDescription>
                  {loading ? 'Fetching workspace accounts…' : 'No user accounts match your current filter.'}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table className="min-w-[920px] text-[13px]">
              <TableHeader>
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">User Details</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Subscription Plan</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Access Expiry</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Workspaces</TableHead>
                  <TableHead className="px-3.5 text-right text-xs font-semibold text-muted-foreground">Super Admin Controls</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => {
                  const isCustom = u.accessScope === 'custom';
                  const allowed = getUserAllowedPages(u);
                  const allowedLabels = ALL_APP_PAGES.filter((p) => allowed.includes(p.key))
                    .map((p) => p.label)
                    .join(', ');

                  return (
                    <TableRow
                      key={u._id}
                      className={`border-white/5 ${u.isActive === false ? 'opacity-65' : ''}`}
                    >
                      <TableCell className="px-3.5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="size-8.5">
                            {u.avatar && <AvatarImage src={u.avatar} alt={u.name} />}
                            <AvatarFallback
                              className="text-xs font-semibold text-white"
                              style={{
                                background: u.isSuperAdmin
                                  ? 'linear-gradient(135deg, #fbbf24, #d97706)'
                                  : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                              }}
                            >
                              {u.name[0]?.toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                type="button"
                                variant="link"
                                onClick={() => onOpenUserDetails(u._id)}
                                className="h-auto cursor-pointer p-0 text-left text-[13px] font-semibold text-foreground hover:text-primary hover:no-underline"
                                title="Click to inspect full account"
                              >
                                {u.name}
                              </Button>
                              {u.isSuperAdmin && (
                                <Badge variant="outline" className="border-amber-400/30 bg-amber-400/20 px-1.5 py-0 text-[9px] font-bold text-amber-400">
                                  ADMIN
                                </Badge>
                              )}
                              {u.isActive === false && (
                                <Badge variant="destructive" className="px-1.5 py-0 text-[9px] font-bold">
                                  SUSPENDED
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">{u.email}</span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="px-3.5 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          {getSubBadge(u.subscription, u.accessScope)}
                          <Badge
                            variant="outline"
                            title={isCustom ? `Enabled pages: ${allowedLabels || 'None'}` : 'Full access to all pages'}
                            className={
                              isCustom
                                ? 'border-sky-400/30 bg-sky-400/15 text-[10px] font-semibold text-sky-400'
                                : 'border-indigo-400/25 bg-indigo-400/10 text-[10px] font-semibold text-indigo-300'
                            }
                          >
                            {isCustom ? `Pages: ${allowed.length}/${ALL_PAGE_KEYS.length}` : 'Everything (All Pages)'}
                          </Badge>
                        </div>
                      </TableCell>

                      <TableCell className="px-3.5 py-3.5">
                        {u.accessScope === 'custom' && !u.subscription.razorpayPaymentId && u.subscription.status !== 'trialing' ? (
                          <span className="text-muted-foreground">—</span>
                        ) : u.subscription.isLifetime ? (
                          <span className="font-semibold text-amber-400">Permanent Access</span>
                        ) : u.subscription.currentPeriodEnd ? (
                          <div className="text-xs">
                            <div className="text-foreground">
                              {new Date(u.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                            <div className={u.subscription.daysRemaining > 0 ? 'text-muted-foreground' : 'text-red-400'}>
                              {u.subscription.daysRemaining > 0 ? `${u.subscription.daysRemaining} days left` : 'Expired'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      <TableCell className="px-3.5 py-3.5 text-muted-foreground">
                        <div><strong className="text-foreground">{u.ownedProjectsCount}</strong> owned</div>
                        <div className="text-[11px]">{u.memberProjectsCount} joined</div>
                      </TableCell>

                      <TableCell className="px-3.5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => onImpersonate(u._id, u.name)}
                            disabled={actionLoading === u._id}
                            title="Open Full Live App View as This User"
                            className="border-sky-400/35 bg-sky-400/15 text-sky-400 hover:bg-sky-400/25"
                          >
                            <Eye className="size-3" /> View Account
                          </Button>

                          <Button
                            type="button"
                            size="icon-sm"
                            variant="outline"
                            onClick={() => onOpenUserDetails(u._id)}
                            title="Inspect Account Details, Attendance & Payment History"
                          >
                            <FileText className="size-3" />
                          </Button>

                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => onEditPageAccess(u)}
                            title="Page-Wise Access Control (Does Not Activate Subscription)"
                            className="border-sky-400/30 bg-sky-400/10 text-sky-400 hover:bg-sky-400/20"
                          >
                            <Layers className="size-3" /> Page Access
                          </Button>

                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => onCustomizeAccess(u)}
                            title="Customize Subscription Plan & Days"
                            className="border-indigo-400/35 bg-indigo-400/15 text-indigo-300 hover:bg-indigo-400/25"
                          >
                            <SlidersHorizontal className="size-3" /> Custom Days
                          </Button>

                          {!u.subscription.isLifetime && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => onGrantLifetime(u)}
                              disabled={actionLoading === u._id}
                              title="Grant Free Lifetime Pro Access"
                              className="border-amber-400/30 bg-amber-400/10 text-amber-400 hover:bg-amber-400/20"
                            >
                              <Crown className="size-3" /> VIP
                            </Button>
                          )}

                          <Button
                            type="button"
                            size="icon-sm"
                            variant="outline"
                            onClick={() => onToggleUserStatus(u)}
                            disabled={actionLoading === u._id}
                            title={u.isActive !== false ? 'Suspend Account' : 'Activate Account'}
                            className={
                              u.isActive !== false
                                ? 'text-muted-foreground'
                                : 'border-emerald-400/30 bg-emerald-400/15 text-emerald-400'
                            }
                          >
                            {u.isActive !== false ? <Ban className="size-3" /> : <UserCheck className="size-3" />}
                          </Button>

                          {u.isSuperAdmin && (
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="outline"
                              onClick={() => onToggleSuperAdmin(u)}
                              disabled={actionLoading === u._id || u._id === currentUserId}
                              title={
                                u._id === currentUserId
                                  ? 'Exclusive Super Admin account'
                                  : u.isSuperAdmin
                                  ? 'Remove Super Admin role'
                                  : 'Restore Super Admin role'
                              }
                              className={u.isSuperAdmin ? 'text-amber-400' : 'text-muted-foreground'}
                            >
                              <ShieldCheck className="size-3" />
                            </Button>
                          )}

                          <Button
                            type="button"
                            size="icon-sm"
                            variant="destructive"
                            onClick={() => onDeleteUser(u)}
                            disabled={actionLoading === u._id || u._id === currentUserId}
                            title="Permanently Delete User"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </SmoothFilterContainer>
      </CardContent>
    </Card>
  );
}
