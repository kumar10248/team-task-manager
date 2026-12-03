'use client';
import Link from 'next/link';
import { TrashItem, TrashSummary, TrashItemType } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { TRASH_TYPE_LABELS } from './adminShared';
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
    <div
      className="tf-card-pad"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--bg-border)',
        borderRadius: 18,
        backdropFilter: 'blur(16px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0 }}>
            Soft-Deleted Trash & Recovery Bin
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '4px 0 0', fontFamily: 'Outfit, sans-serif' }}>
            Items deleted by users or project admins are safely held here. Only Super Admins can restore them or permanently delete them forever.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 10, padding: '8px 14px', width: '100%', maxWidth: 280, flex: '1 1 200px' }}>
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search deleted items…"
            value={trashSearch}
            onChange={(e) => onTrashSearchChange(e.target.value)}
            style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: 13, width: '100%' }}
          />
        </div>
      </div>

      {/* Trash Type Filters */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        {buildTrashTypeHref || !onTrashTypeFilterChange ? (
          <Link
            href={buildTrashTypeHref ? buildTrashTypeHref('all') : '/admin/trash'}
            style={{
              textDecoration: 'none',
              background: trashTypeFilter === 'all' ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
              border: trashTypeFilter === 'all' ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
              color: trashTypeFilter === 'all' ? '#fbbf24' : 'var(--text-secondary)',
              borderRadius: 8,
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            All ({trashSummary?.total ?? trashItems.length})
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onTrashTypeFilterChange('all')}
            style={{
              background: trashTypeFilter === 'all' ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
              border: trashTypeFilter === 'all' ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
              color: trashTypeFilter === 'all' ? '#fbbf24' : 'var(--text-secondary)',
              borderRadius: 8,
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            All ({trashSummary?.total ?? trashItems.length})
          </button>
        )}
        {(Object.keys(TRASH_TYPE_LABELS) as TrashItemType[]).map((t) => {
          const count = trashSummary?.byType?.[t] || 0;
          if (count === 0 && trashTypeFilter !== t) return null;
          if (buildTrashTypeHref || !onTrashTypeFilterChange) {
            return (
              <Link
                key={t}
                href={buildTrashTypeHref ? buildTrashTypeHref(t) : `/admin/trash?type=${t}`}
                style={{
                  textDecoration: 'none',
                  background: trashTypeFilter === t ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                  border: trashTypeFilter === t ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                  color: trashTypeFilter === t ? '#fbbf24' : 'var(--text-secondary)',
                  borderRadius: 8,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {TRASH_TYPE_LABELS[t].label} ({count})
              </Link>
            );
          }
          return (
            <button
              key={t}
              type="button"
              onClick={() => onTrashTypeFilterChange(t)}
              style={{
                background: trashTypeFilter === t ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                border: trashTypeFilter === t ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                color: trashTypeFilter === t ? '#fbbf24' : 'var(--text-secondary)',
                borderRadius: 8,
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              {TRASH_TYPE_LABELS[t].label} ({count})
            </button>
          );
        })}
      </div>

      <SmoothFilterContainer filterKey={`${trashTypeFilter}|${trashSearch}`}>
        {filteredTrash.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
            <ArchiveRestore size={34} style={{ margin: '0 auto 10px', opacity: 0.4 }} />
            <div>Trash is currently empty.</div>
          </div>
        ) : (
          <div className="tf-scroll-x">
          <table style={{ width: '100%', minWidth: 860, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
                <th style={{ padding: '12px 14px' }}>Type</th>
                <th style={{ padding: '12px 14px' }}>Deleted Item</th>
                <th style={{ padding: '12px 14px' }}>Workspace / Context</th>
                <th style={{ padding: '12px 14px' }}>Deleted By</th>
                <th style={{ padding: '12px 14px' }}>Deleted At</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Recovery Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrash.map((item) => {
                const badge = TRASH_TYPE_LABELS[item.type] || { label: item.type, color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' };
                return (
                  <tr key={`${item.type}-${item._id}`} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                    <td style={{ padding: '13px 14px' }}>
                      <span style={{
                        padding: '3px 9px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        background: badge.bg,
                        color: badge.color,
                        whiteSpace: 'nowrap',
                      }}>
                        {badge.label}
                      </span>
                    </td>
                    <td style={{ padding: '13px 14px', maxWidth: 320 }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.subtitle}
                      </div>
                    </td>
                    <td style={{ padding: '13px 14px', color: 'var(--text-secondary)', fontSize: 12 }}>
                      {item.projectName}
                    </td>
                    <td style={{ padding: '13px 14px', fontSize: 12 }}>
                      {item.deletedBy ? (
                        <div>
                          <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{item.deletedBy.name}</div>
                          <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{item.deletedBy.email}</div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>System / Unknown</span>
                      )}
                    </td>
                    <td style={{ padding: '13px 14px', color: 'var(--text-muted)', fontSize: 12 }}>
                      {new Date(item.deletedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => onRestoreItem(item)}
                          disabled={actionLoading === item._id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '6px 12px',
                            borderRadius: 8,
                            background: 'rgba(74, 222, 128, 0.14)',
                            border: '1px solid rgba(74, 222, 128, 0.35)',
                            color: '#4ade80',
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => onPermanentDeleteItem(item)}
                          disabled={actionLoading === item._id}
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
        )}
      </SmoothFilterContainer>
    </div>
  );
}
