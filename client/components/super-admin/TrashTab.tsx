'use client';
import Link from 'next/link';
import { TrashItem, TrashSummary, TrashItemType } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { TRASH_TYPE_LABELS } from './adminShared';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { Search, ArchiveRestore, RotateCcw, Trash2, UserX, Layers } from 'lucide-react';

interface TrashTabProps {
  trashItems: TrashItem[];
  filteredTrash: TrashItem[];
  trashSummary: TrashSummary | null;
  trashTypeFilter: string;
  trashSearch: string;
  actionLoading: string | null;
  onTrashTypeFilterChange?: (type: string) => void;
  buildTrashTypeHref?: (type: string) => string;
  onTrashSearchChange: (val: string) => void;
  /** Leave out to hide the button (no permission). */
  onRestoreItem?: (item: TrashItem) => void;
  onPermanentDeleteItem?: (item: TrashItem) => void;
}

const WORKSPACE_TRASH_TYPES = (Object.keys(TRASH_TYPE_LABELS) as TrashItemType[]).filter(
  (t) => t !== 'user'
);

export default function TrashTab({
  trashItems,
  filteredTrash,
  trashSummary,
  trashTypeFilter,
  trashSearch,
  actionLoading,
  onTrashTypeFilterChange,
  buildTrashTypeHref,
  onTrashSearchChange,
  onRestoreItem,
  onPermanentDeleteItem,
}: TrashTabProps) {
  const isAccountsView = trashTypeFilter === 'user';
  const deletedUsersCount =
    trashSummary?.byType?.user ?? trashItems.filter((i) => i.type === 'user').length;
  const workspaceItemsTotal =
    (trashSummary?.total ?? trashItems.length) - deletedUsersCount;

  const renderSectionTabButton = (
    key: 'workspace' | 'accounts',
    targetType: string,
    label: string,
    count: number,
    active: boolean,
    Icon: typeof Layers
  ) => {
    const className = active
      ? 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary'
      : 'text-muted-foreground hover:text-foreground';

    if (buildTrashTypeHref || !onTrashTypeFilterChange) {
      return (
        <Button
          key={key}
          render={<Link href={buildTrashTypeHref ? buildTrashTypeHref(targetType) : `/admin/trash${targetType === 'all' ? '' : `?type=${targetType}`}`} />}
          size="sm"
          variant="outline"
          className={className}
        >
          <Icon className="size-3.5" />
          <span>{label}</span>
          <Badge variant={active ? 'default' : 'secondary'} className="ml-1 h-4 px-1.5 text-[0.7857rem]">
            {count}
          </Badge>
        </Button>
      );
    }

    return (
      <Button
        key={key}
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onTrashTypeFilterChange(targetType)}
        className={className}
      >
        <Icon className="size-3.5" />
        <span>{label}</span>
        <Badge variant={active ? 'default' : 'secondary'} className="ml-1 h-4 px-1.5 text-[0.7857rem]">
          {count}
        </Badge>
      </Button>
    );
  };

  return (
    <Card>
      <CardContent className="tf-card-pad">
        {/* Top-level Special Tabs: Workspace Items vs Deleted Accounts */}
        <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border pb-4">
          {renderSectionTabButton(
            'workspace',
            'all',
            'Workspace Items',
            Math.max(0, workspaceItemsTotal),
            !isAccountsView,
            Layers
          )}
          {renderSectionTabButton(
            'accounts',
            'user',
            'Deleted Accounts',
            deletedUsersCount,
            isAccountsView,
            UserX
          )}
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              {isAccountsView
                ? 'Deleted User Accounts'
                : 'Soft-Deleted Trash & Recovery Bin'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {isAccountsView
                ? 'Accounts deleted by users from Settings Danger Zone are held here. Restore an account to reactivate access, or permanently delete it to remove the account and all personal data.'
                : 'Items deleted by users or project admins are safely held here. Only Super Admins can restore them or permanently delete them forever.'}
            </p>
          </div>

          <div className="relative w-full max-w-[20rem] flex-1 basis-[14.2857rem]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder={isAccountsView ? 'Search deleted accounts…' : 'Search deleted items…'}
              value={trashSearch}
              onChange={(e) => onTrashSearchChange(e.target.value)}
              className="h-9 pl-9"
            />
          </div>
        </div>

        {/* Workspace sub-type filters (hidden when viewing the special Deleted Accounts tab) */}
        {!isAccountsView && (
          <div className="mb-4 flex flex-wrap gap-2">
            {buildTrashTypeHref || !onTrashTypeFilterChange ? (
              <Button
                render={<Link href={buildTrashTypeHref ? buildTrashTypeHref('all') : '/admin/trash'} />}
                size="sm"
                variant="outline"
                className={
                  trashTypeFilter === 'all'
                    ? 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary'
                    : 'text-muted-foreground'
                }
              >
                All ({Math.max(0, workspaceItemsTotal)})
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onTrashTypeFilterChange('all')}
                className={
                  trashTypeFilter === 'all'
                    ? 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary'
                    : 'text-muted-foreground'
                }
              >
                All ({Math.max(0, workspaceItemsTotal)})
              </Button>
            )}

            {WORKSPACE_TRASH_TYPES.map((t) => {
              const count = trashSummary?.byType?.[t] || 0;
              if (count === 0 && trashTypeFilter !== t) return null;
              const active = trashTypeFilter === t;
              const activeClass = 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary';
              const idleClass = 'text-muted-foreground';

              if (buildTrashTypeHref || !onTrashTypeFilterChange) {
                return (
                  <Button
                    key={t}
                    render={<Link href={buildTrashTypeHref ? buildTrashTypeHref(t) : `/admin/trash?type=${t}`} />}
                    size="sm"
                    variant="outline"
                    className={active ? activeClass : idleClass}
                  >
                    {TRASH_TYPE_LABELS[t].label} ({count})
                  </Button>
                );
              }
              return (
                <Button
                  key={t}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onTrashTypeFilterChange(t)}
                  className={active ? activeClass : idleClass}
                >
                  {TRASH_TYPE_LABELS[t].label} ({count})
                </Button>
              );
            })}
          </div>
        )}

        <SmoothFilterContainer filterKey={`${trashTypeFilter}|${trashSearch}`}>
          {filteredTrash.length === 0 ? (
            <Empty className="py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {isAccountsView ? (
                    <UserX className="size-6 text-muted-foreground" />
                  ) : (
                    <ArchiveRestore className="size-6 text-muted-foreground" />
                  )}
                </EmptyMedia>
                <EmptyTitle>
                  {isAccountsView ? 'No Deleted Accounts' : 'Trash is Empty'}
                </EmptyTitle>
                <EmptyDescription>
                  {isAccountsView
                    ? 'No user accounts have been soft-deleted.'
                    : 'Trash is currently empty.'}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : isAccountsView ? (
            <Table className="min-w-[55.7143rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Account</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Deletion Source</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Deleted At</TableHead>
                  <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Account Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTrash.map((item) => {
                  const isSelfDeleted = Boolean(
                    item.deletedBy && String(item.deletedBy._id) === String(item._id)
                  );
                  return (
                    <TableRow key={`user-${item._id}`}>
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8 border border-border">
                            {item.deletedBy?.avatar && isSelfDeleted && (
                              <AvatarImage src={item.deletedBy.avatar} alt={item.title} />
                            )}
                            <AvatarFallback className="text-xs font-semibold">
                              {item.title?.[0]?.toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium text-foreground">{item.title}</div>
                            <div className="text-xs text-muted-foreground">{item.subtitle}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        {isSelfDeleted ? (
                          <Badge variant="warning">Self-Deleted (Settings)</Badge>
                        ) : item.deletedBy ? (
                          <div>
                            <Badge variant="secondary">Deleted by Admin</Badge>
                            <div className="mt-1 text-xs text-muted-foreground">{item.deletedBy.email}</div>
                          </div>
                        ) : (
                          <Badge variant="secondary">Soft Deleted</Badge>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(item.deletedAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {onRestoreItem && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onRestoreItem(item)}
                              disabled={actionLoading === item._id}
                            >
                              <RotateCcw className="size-3" /> Restore Account
                            </Button>
                          )}
                          {onPermanentDeleteItem && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                              onClick={() => onPermanentDeleteItem(item)}
                              disabled={actionLoading === item._id}
                            >
                              <Trash2 className="size-3" /> Delete Permanently
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <Table className="min-w-[61.4286rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Type</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Deleted Item</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Workspace / Context</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Deleted By</TableHead>
                  <TableHead className="px-4 text-xs font-medium text-muted-foreground">Deleted At</TableHead>
                  <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Recovery Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTrash.map((item) => {
                  const badge = TRASH_TYPE_LABELS[item.type] || { label: item.type, color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' };
                  return (
                    <TableRow key={`${item.type}-${item._id}`}>
                      <TableCell className="px-4 py-3">
                        <Badge variant="secondary" style={{ background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[22.8571rem] px-4 py-3">
                        <div className="truncate font-medium text-foreground">{item.title}</div>
                        <div className="truncate text-xs text-muted-foreground">{item.subtitle}</div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs text-muted-foreground">{item.projectName}</TableCell>
                      <TableCell className="px-4 py-3 text-xs">
                        {item.deletedBy ? (
                          <div>
                            <div className="font-medium text-foreground">{item.deletedBy.name}</div>
                            <div className="text-xs text-muted-foreground">{item.deletedBy.email}</div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">System / Unknown</span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(item.deletedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {onRestoreItem && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onRestoreItem(item)}
                              disabled={actionLoading === item._id}
                            >
                              <RotateCcw className="size-3" /> Restore
                            </Button>
                          )}
                          {onPermanentDeleteItem && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                              onClick={() => onPermanentDeleteItem(item)}
                              disabled={actionLoading === item._id}
                            >
                              <Trash2 className="size-3" /> Delete Forever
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
