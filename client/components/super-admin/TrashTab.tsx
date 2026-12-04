'use client';
import Link from 'next/link';
import { TrashItem, TrashSummary, TrashItemType } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { TRASH_TYPE_LABELS } from './adminShared';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { Search, ArchiveRestore, RotateCcw, Trash2 } from 'lucide-react';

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
  onRestoreItem: (item: TrashItem) => void;
  onPermanentDeleteItem: (item: TrashItem) => void;
}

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
  return (
    <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
      <CardContent className="tf-card-pad">
        <div className="mb-4.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg text-foreground">
              Soft-Deleted Trash &amp; Recovery Bin
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Items deleted by users or project admins are safely held here. Only Super Admins can restore them or permanently delete them forever.
            </p>
          </div>

          <div className="relative w-full max-w-[280px] flex-1 basis-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search deleted items…"
              value={trashSearch}
              onChange={(e) => onTrashSearchChange(e.target.value)}
              className="h-9 bg-white/[0.03] pl-9 text-[13px]"
            />
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {buildTrashTypeHref || !onTrashTypeFilterChange ? (
            <Button
              render={<Link href={buildTrashTypeHref ? buildTrashTypeHref('all') : '/admin/trash'} />}
              size="sm"
              variant="outline"
              className={
                trashTypeFilter === 'all'
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-400'
                  : 'border-white/10 bg-white/[0.03] text-muted-foreground'
              }
            >
              All ({trashSummary?.total ?? trashItems.length})
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onTrashTypeFilterChange('all')}
              className={
                trashTypeFilter === 'all'
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-400'
                  : 'border-white/10 bg-white/[0.03] text-muted-foreground'
              }
            >
              All ({trashSummary?.total ?? trashItems.length})
            </Button>
          )}

          {(Object.keys(TRASH_TYPE_LABELS) as TrashItemType[]).map((t) => {
            const count = trashSummary?.byType?.[t] || 0;
            if (count === 0 && trashTypeFilter !== t) return null;
            const active = trashTypeFilter === t;
            const activeClass = 'border-amber-400/40 bg-amber-400/15 text-amber-400';
            const idleClass = 'border-white/10 bg-white/[0.03] text-muted-foreground';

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

        <SmoothFilterContainer filterKey={`${trashTypeFilter}|${trashSearch}`}>
          {filteredTrash.length === 0 ? (
            <Empty className="py-11">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ArchiveRestore className="size-6 text-muted-foreground" />
                </EmptyMedia>
                <EmptyTitle>Trash is Empty</EmptyTitle>
                <EmptyDescription>Trash is currently empty.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table className="min-w-[860px] text-[13px]">
              <TableHeader>
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Type</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Deleted Item</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Workspace / Context</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Deleted By</TableHead>
                  <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Deleted At</TableHead>
                  <TableHead className="px-3.5 text-right text-xs font-semibold text-muted-foreground">Recovery Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTrash.map((item) => {
                  const badge = TRASH_TYPE_LABELS[item.type] || { label: item.type, color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' };
                  return (
                    <TableRow key={`${item.type}-${item._id}`} className="border-white/5">
                      <TableCell className="px-3.5 py-3">
                        <Badge variant="secondary" style={{ background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[320px] px-3.5 py-3">
                        <div className="truncate font-semibold text-foreground">{item.title}</div>
                        <div className="truncate text-[11px] text-muted-foreground">{item.subtitle}</div>
                      </TableCell>
                      <TableCell className="px-3.5 py-3 text-xs text-muted-foreground">{item.projectName}</TableCell>
                      <TableCell className="px-3.5 py-3 text-xs">
                        {item.deletedBy ? (
                          <div>
                            <div className="font-medium text-foreground">{item.deletedBy.name}</div>
                            <div className="text-[11px] text-muted-foreground">{item.deletedBy.email}</div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">System / Unknown</span>
                        )}
                      </TableCell>
                      <TableCell className="px-3.5 py-3 text-xs text-muted-foreground">
                        {new Date(item.deletedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </TableCell>
                      <TableCell className="px-3.5 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => onRestoreItem(item)}
                            disabled={actionLoading === item._id}
                            className="border-emerald-400/35 bg-emerald-400/15 text-emerald-400 hover:bg-emerald-400/25"
                          >
                            <RotateCcw className="size-3" /> Restore
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="destructive"
                            onClick={() => onPermanentDeleteItem(item)}
                            disabled={actionLoading === item._id}
                          >
                            <Trash2 className="size-3" /> Delete Forever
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
