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
  /** Each action below is optional: leave it out to hide its button (no permission). */
  onImpersonate?: (userId: string, name: string) => void;
  onCustomizeAccess?: (u: AdminUser) => void;
  onEditPageAccess?: (u: AdminUser) => void;
  onGrantLifetime?: (u: AdminUser) => void;
  onToggleUserStatus?: (u: AdminUser) => void;
  onToggleSuperAdmin?: (u: AdminUser) => void;
  onDeleteUser?: (u: AdminUser) => void;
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
    <Card>
      <CardContent className="tf-card-pad">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-[22.8571rem] flex-1 basis-[15.7143rem]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search user by name or email…"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-9 pl-9"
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
              const activeClass = 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary';
              const idleClass = 'text-muted-foreground';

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
            <Empty className="py-12">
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
            <Table className="min-w-[65.7143rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">User Details</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Subscription Plan</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Access Expiry</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Workspaces</TableHead>
                  <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Super Admin Controls</TableHead>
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
                      className={u.isActive === false ? 'opacity-65' : ''}
                    >
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="size-8">
                            {u.avatar && <AvatarImage src={u.avatar} alt={u.name} />}
                            <AvatarFallback
                              className={u.isSuperAdmin ? 'bg-navy text-xs font-medium text-white' : 'bg-primary text-xs font-medium text-white'}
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
                                className="h-auto cursor-pointer p-0 text-left text-sm font-medium text-foreground hover:text-primary hover:no-underline"
                                title="Click to inspect full account"
                              >
                                {u.name}
                              </Button>
                              {u.isSuperAdmin && (
                                <Badge variant="default">
                                  ADMIN
                                </Badge>
                              )}
                              {u.isActive === false && (
                                <Badge variant="danger">
                                  SUSPENDED
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">{u.email}</span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1.5">
                          {getSubBadge(u.subscription, u.accessScope)}
                          <Badge
                            variant={isCustom ? 'default' : 'neutral'}
                            title={isCustom ? `Enabled pages: ${allowedLabels || 'None'}` : 'Full access to all pages'}
                          >
                            {isCustom ? `Pages: ${allowed.length}/${ALL_PAGE_KEYS.length}` : 'Everything (All Pages)'}
                          </Badge>
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-3">
                        {u.accessScope === 'custom' && !u.subscription.razorpayPaymentId && u.subscription.status !== 'trialing' ? (
                          <span className="text-muted-foreground">—</span>
                        ) : u.subscription.isLifetime ? (
                          <span className="font-medium text-foreground">Permanent Access</span>
                        ) : u.subscription.currentPeriodEnd ? (
                          <div className="text-xs">
                            <div className="text-foreground">
                              {new Date(u.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                            <div className={u.subscription.daysRemaining > 0 ? 'text-muted-foreground' : 'text-danger'}>
                              {u.subscription.daysRemaining > 0 ? `${u.subscription.daysRemaining} days left` : 'Expired'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      <TableCell className="px-4 py-3 text-muted-foreground">
                        <div><strong className="text-foreground">{u.ownedProjectsCount}</strong> owned</div>
                        <div className="text-xs">{u.memberProjectsCount} joined</div>
                      </TableCell>

                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {onImpersonate && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => onImpersonate(u._id, u.name)}
                              disabled={actionLoading === u._id}
                              title="Open Full Live App View as This User"
                            >
                              <Eye className="size-3" /> View Account
                            </Button>
                          )}

                          <Button
                            type="button"
                            size="icon-sm"
                            variant="outline"
                            onClick={() => onOpenUserDetails(u._id)}
                            title="Inspect Account Details, Attendance & Payment History"
                          >
                            <FileText className="size-3" />
                          </Button>

                          {onEditPageAccess && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => onEditPageAccess(u)}
                              title="Page-Wise Access Control (Does Not Activate Subscription)"
                            >
                              <Layers className="size-3" /> Page Access
                            </Button>
                          )}

                          {onCustomizeAccess && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => onCustomizeAccess(u)}
                              title="Customize Subscription Plan & Days"
                            >
                              <SlidersHorizontal className="size-3" /> Custom Days
                            </Button>
                          )}

                          {onGrantLifetime && !u.subscription.isLifetime && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => onGrantLifetime(u)}
                              disabled={actionLoading === u._id}
                              title="Grant Free Lifetime Pro Access"
                            >
                              <Crown className="size-3" /> VIP
                            </Button>
                          )}

                          {onToggleUserStatus && (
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
                                  : 'text-success-strong'
                              }
                            >
                              {u.isActive !== false ? <Ban className="size-3" /> : <UserCheck className="size-3" />}
                            </Button>
                          )}

                          {onToggleSuperAdmin && u.isSuperAdmin && (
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
                              className={u.isSuperAdmin ? 'text-primary' : 'text-muted-foreground'}
                            >
                              <ShieldCheck className="size-3" />
                            </Button>
                          )}

                          {onDeleteUser && (
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              onClick={() => onDeleteUser(u)}
                              disabled={actionLoading === u._id || u._id === currentUserId}
                              title="Permanently Delete User"
                              className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          )}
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
