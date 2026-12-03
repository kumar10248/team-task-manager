'use client';
import { ApiActivityItem, AdminActivityResponse } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Activity, RefreshCw, Download, Search, X, Globe } from 'lucide-react';

interface ApiActivityTabProps {
  activityLogs: ApiActivityItem[];
  activityStats: AdminActivityResponse['stats'] | null;
  activityPage: number;
  activityTotalPages: number;
  activityTotalCount: number;
  loadingActivity: boolean;
  filterKey?: string;
  activitySearch: string;
  activityMethod: string;
  activityStatus: string;
  activityRange: '24h' | '7d' | 'all';
  activityUserFilter: { id: string; label: string } | null;
  onRefresh: () => void;
  onExportCSV: () => void;
  onSearchChange: (val: string) => void;
  onMethodChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onRangeChange: (val: '24h' | '7d' | 'all') => void;
  onClearUserFilter: () => void;
  onPageChange: (nextPage: number) => void;
}

export default function ApiActivityTab({
  activityLogs,
  activityStats,
  activityPage,
  activityTotalPages,
  activityTotalCount,
  loadingActivity,
  filterKey,
  activitySearch,
  activityMethod,
  activityStatus,
  activityRange,
  activityUserFilter,
  onRefresh,
  onExportCSV,
  onSearchChange,
  onMethodChange,
  onStatusChange,
  onRangeChange,
  onClearUserFilter,
  onPageChange,
}: ApiActivityTabProps) {
  const resolvedFilterKey =
    filterKey ?? `${activityMethod}|${activityStatus}|${activityRange}|${activityPage}|${activityUserFilter?.id || ''}|${activitySearch}`;
  const rangeLabel = activityRange === '24h' ? '24h' : activityRange === '7d' ? '7d' : 'All';
  const matchingRequestsCount = activityStats?.totalMatching ?? activityTotalCount;
  const uniqueIpsCount = activityStats?.uniqueIpsCount ?? activityStats?.uniqueIpsLast24h ?? 0;
  const errorsCount = activityStats?.errorsCount ?? activityStats?.errorsLast24h ?? 0;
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
        <div>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={18} color="#38bdf8" />
            Every API Request & Client IP Activity
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '4px 0 0', fontFamily: 'Outfit, sans-serif' }}>
            Live request trail across all platform endpoints with IP address, user attribution, HTTP status, and response latency.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loadingActivity}
            className="btn-ghost"
            style={{ padding: '7px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid rgba(255,255,255,0.1)' }}
          >
            <RefreshCw size={13} className={loadingActivity ? 'animate-spin' : ''} /> Refresh Logs
          </button>
          <button
            type="button"
            onClick={onExportCSV}
            disabled={activityLogs.length === 0}
            className="btn-secondary"
            style={{ padding: '7px 14px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, opacity: activityLogs.length === 0 ? 0.5 : 1 }}
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Summary Pills (synchronized with active range & filters) */}
      {activityStats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 12, marginBottom: 18 }}>
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Matching Requests ({rangeLabel})
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>
              {matchingRequestsCount.toLocaleString('en-IN')}
            </div>
            {activityRange !== '24h' && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                {activityStats.totalLast24h.toLocaleString('en-IN')} in last 24h
              </div>
            )}
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.2)' }}>
            <div style={{ fontSize: 11, color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Unique IPs ({rangeLabel})
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#38bdf8', marginTop: 2 }}>
              {uniqueIpsCount.toLocaleString('en-IN')}
            </div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.2)' }}>
            <div style={{ fontSize: 11, color: '#fca5a5', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              4xx / 5xx Errors ({rangeLabel})
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#f87171', marginTop: 2 }}>
              {errorsCount.toLocaleString('en-IN')}
            </div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)' }}>
            <div style={{ fontSize: 11, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.05em' }}>TTL Auto-Retention</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#4ade80', marginTop: 2 }}>{activityStats.retentionDays ?? 60} days</div>
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '8px 14px', width: '100%', maxWidth: 340, flex: '1 1 220px' }}>
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search IP, path, user or email…"
            value={activitySearch}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: 13, width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {activityUserFilter && (
            <button
              type="button"
              onClick={onClearUserFilter}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 8,
                background: 'rgba(129,140,248,0.16)',
                border: '1px solid rgba(129,140,248,0.35)',
                color: '#a5b4fc',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              User: {activityUserFilter.label} <X size={12} />
            </button>
          )}

          <select
            value={activityRange}
            onChange={(e) => onRangeChange(e.target.value as '24h' | '7d' | 'all')}
            aria-label="Time window"
            style={{ width: 'auto', padding: '6px 10px', fontSize: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
          >
            <option value="all">All Retention ({activityStats?.retentionDays ?? 60}d)</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
          </select>

          <select
            value={activityMethod}
            onChange={(e) => onMethodChange(e.target.value)}
            style={{ width: 'auto', padding: '6px 10px', fontSize: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
          >
            <option value="ALL">All Methods</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PATCH">PATCH</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
          </select>

          <select
            value={activityStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            style={{ width: 'auto', padding: '6px 10px', fontSize: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
          >
            <option value="all">All Statuses</option>
            <option value="2xx">2xx Success</option>
            <option value="4xx">4xx Client Errors</option>
            <option value="5xx">5xx Server Errors</option>
          </select>
        </div>
      </div>

      <SmoothFilterContainer filterKey={resolvedFilterKey} loading={loadingActivity}>
        {activityLogs.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
            <Activity size={32} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
            <div>{loadingActivity ? 'Loading API request logs…' : 'No API activity records match your filters.'}</div>
          </div>
        ) : (
          <>
            <div className="tf-scroll-x">
              <table style={{ width: '100%', minWidth: 960, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '11px 12px' }}>Timestamp</th>
                    <th style={{ padding: '11px 12px' }}>Method</th>
                    <th style={{ padding: '11px 12px' }}>API Endpoint</th>
                    <th style={{ padding: '11px 12px' }}>Client IP</th>
                    <th style={{ padding: '11px 12px' }}>User</th>
                    <th style={{ padding: '11px 12px' }}>Status</th>
                    <th style={{ padding: '11px 12px', textAlign: 'right' }}>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLogs.map((log) => {
                    const methodColors: Record<string, { color: string; bg: string }> = {
                      GET: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
                      POST: { color: '#4ade80', bg: 'rgba(74, 222, 128, 0.14)' },
                      PATCH: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
                      PUT: { color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)' },
                      DELETE: { color: '#f87171', bg: 'rgba(248, 113, 113, 0.14)' },
                    };
                    const mc = methodColors[log.method] || { color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' };
                    const isErr = log.statusCode >= 400;
                    const displayUserName = log.user?.name || log.userName;
                    const displayUserEmail = log.user?.email || log.userEmail;
                    const authIp = log.serverIp || log.ip;
                    const repIp = log.clientReportedIp;
                    const differs = Boolean(authIp && repIp && authIp !== repIp);

                    return (
                      <tr key={log._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '11px 12px', fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {new Date(log.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </td>
                        <td style={{ padding: '11px 12px' }}>
                          <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6, color: mc.color, background: mc.bg }}>
                            {log.method}
                          </span>
                        </td>
                        <td style={{ padding: '11px 12px', maxWidth: 340 }} title={log.path}>
                          <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {log.path}
                          </div>
                          {log.outcomeMessage && (
                            <div style={{ fontSize: 11, color: isErr ? '#fca5a5' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                              {log.outcomeMessage}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '11px 12px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                            {authIp ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'DM Mono, monospace', fontSize: 12, color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '2px 8px', borderRadius: 6 }} title="Authoritative server-observed IP">
                                <Globe size={11} /> {authIp}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                            {differs && (
                              <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 10, color: '#fbbf24', background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.2)', padding: '1px 6px', borderRadius: 5 }} title="Client-reported IP header differs from server-observed IP">
                                Client: {repIp}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '11px 12px', fontSize: 12 }}>
                          {(displayUserName || displayUserEmail) ? (
                            <div>
                              <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                                {displayUserName || displayUserEmail}
                                {log.impersonatedBy && (
                                  <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 5, background: 'rgba(251,191,36,0.2)', color: '#fbbf24' }}>
                                    via {log.impersonatedBy.name}
                                  </span>
                                )}
                              </div>
                              {displayUserName && displayUserEmail && (
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{displayUserEmail}</div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Public / Unauthenticated</span>
                          )}
                        </td>
                        <td style={{ padding: '11px 12px' }}>
                          <span style={{
                            fontFamily: 'DM Mono, monospace',
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: isErr ? 'rgba(248, 113, 113, 0.14)' : 'rgba(74, 222, 128, 0.14)',
                            color: isErr ? '#f87171' : '#4ade80',
                          }}>
                            {log.statusCode}
                          </span>
                        </td>
                        <td style={{ padding: '11px 12px', textAlign: 'right', fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-muted)' }}>
                          {log.durationMs}ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Page {activityPage} of {activityTotalPages} • {activityTotalCount.toLocaleString('en-IN')} matching requests
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  disabled={activityPage <= 1 || loadingActivity}
                  onClick={() => onPageChange(Math.max(1, activityPage - 1))}
                  className="btn-ghost"
                  style={{ padding: '6px 12px', fontSize: 12, opacity: activityPage <= 1 ? 0.45 : 1 }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={activityPage >= activityTotalPages || loadingActivity}
                  onClick={() => onPageChange(Math.min(activityTotalPages, activityPage + 1))}
                  className="btn-ghost"
                  style={{ padding: '6px 12px', fontSize: 12, opacity: activityPage >= activityTotalPages ? 0.45 : 1 }}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </SmoothFilterContainer>
    </div>
  );
}
