'use client';
import { Fragment, useState } from 'react';
import { ApiActivityItem, AdminActivityResponse } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '@/components/ui/empty';
import {
  Activity,
  Search,
  X,
  Globe,
  Braces,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
  UserCheck,
} from 'lucide-react';

function formatJsonBlock(value: unknown): string {
  if (value === undefined || value === null) {
    return 'null';
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

const METHOD_COLORS: Record<string, { color: string; bg: string }> = {
  GET: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
  POST: { color: '#4ade80', bg: 'rgba(74, 222, 128, 0.14)' },
  PATCH: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
  PUT: { color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)' },
  DELETE: { color: '#f87171', bg: 'rgba(248, 113, 113, 0.14)' },
};

const CATEGORY_STYLES: Record<string, { label: string; color: string; bg: string; border: string }> = {
  CREATE: { label: 'Created', color: '#4ade80', bg: 'rgba(74, 222, 128, 0.14)', border: 'rgba(74, 222, 128, 0.3)' },
  UPDATE: { label: 'Updated', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)', border: 'rgba(251, 191, 36, 0.3)' },
  DELETE: { label: 'Deleted', color: '#f87171', bg: 'rgba(248, 113, 113, 0.14)', border: 'rgba(248, 113, 113, 0.3)' },
  READ: { label: 'Read', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.28)' },
  AUTH: { label: 'Auth', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)', border: 'rgba(192, 132, 252, 0.3)' },
};

const CATEGORY_TABS = [
  { id: 'ALL', label: 'All Activity', color: '#e2e8f0', bg: 'rgba(255,255,255,0.08)', border: 'rgba(255,255,255,0.22)' },
  { id: 'CREATE', ...CATEGORY_STYLES.CREATE },
  { id: 'UPDATE', ...CATEGORY_STYLES.UPDATE },
  { id: 'DELETE', ...CATEGORY_STYLES.DELETE },
  { id: 'READ', ...CATEGORY_STYLES.READ },
  { id: 'AUTH', ...CATEGORY_STYLES.AUTH },
] as const;

function resolveFallbackCategory(method: string): string {
  const m = String(method || '').toUpperCase();
  if (m === 'POST') return 'CREATE';
  if (m === 'PATCH' || m === 'PUT') return 'UPDATE';
  if (m === 'DELETE') return 'DELETE';
  return 'READ';
}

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
  activityCategory?: string;
  activityStatus: string;
  activityRange: '24h' | '7d' | 'all';
  activityUserFilter: { id: string; label: string } | null;
  onSearchChange: (val: string) => void;
  onMethodChange: (val: string) => void;
  onCategoryChange?: (val: string) => void;
  onStatusChange: (val: string) => void;
  onRangeChange: (val: '24h' | '7d' | 'all') => void;
  onSelectUserFilter?: (user: { id: string; label: string }) => void;
  onClearUserFilter: () => void;
  onResetFilters?: () => void;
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
  activityCategory = 'ALL',
  activityStatus,
  activityRange,
  activityUserFilter,
  onSearchChange,
  onMethodChange,
  onCategoryChange,
  onStatusChange,
  onRangeChange,
  onSelectUserFilter,
  onClearUserFilter,
  onResetFilters,
  onPageChange,
}: ApiActivityTabProps) {
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const toggleRow = (id: string) => {
    setExpandedLogId((prev) => (prev === id ? null : id));
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyJson = async (key: string, value: unknown) => {
    await handleCopyText(key, formatJsonBlock(value));
  };

  const resolvedFilterKey =
    filterKey ?? `${activityMethod}|${activityCategory}|${activityStatus}|${activityRange}|${activityPage}|${activityUserFilter?.id || ''}|${activitySearch}`;
  const rangeLabel = activityRange === '24h' ? '24h' : activityRange === '7d' ? '7d' : 'All';
  const matchingRequestsCount = activityStats?.totalMatching ?? activityTotalCount;
  const uniqueIpsCount = activityStats?.uniqueIpsCount ?? activityStats?.uniqueIpsLast24h ?? 0;
  const errorsCount = activityStats?.errorsCount ?? activityStats?.errorsLast24h ?? 0;
  const hasActiveFilters =
    Boolean(activitySearch.trim()) ||
    activityMethod !== 'ALL' ||
    activityCategory !== 'ALL' ||
    activityStatus !== 'all' ||
    activityRange !== 'all' ||
    Boolean(activityUserFilter);

  return (
    <div className="flex flex-col gap-5">
      {activityStats && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-4.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Matching Requests ({rangeLabel})
                </span>
                <Activity size={15} color="#94a3b8" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-foreground">
                {matchingRequestsCount.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {activityStats.totalLast24h.toLocaleString('en-IN')} in last 24h
              </div>
            </CardContent>
          </Card>

          <Card className="border-sky-400/20 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-4.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Unique Client IPs ({rangeLabel})
                </span>
                <Globe size={15} color="#38bdf8" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-sky-400">
                {uniqueIpsCount.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Server-verified sources</div>
            </CardContent>
          </Card>

          <Card className="border-red-400/20 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-4.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-red-300">
                  4xx / 5xx Errors ({rangeLabel})
                </span>
                <AlertTriangle size={15} color="#f87171" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-red-400">
                {errorsCount.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {errorsCount === 0 ? 'Healthy response rate' : 'Click rows below to debug'}
              </div>
            </CardContent>
          </Card>

          <Card className="border-emerald-400/20 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-4.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  TTL Auto-Retention
                </span>
                <ShieldCheck size={15} color="#4ade80" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-emerald-400">
                {activityStats.retentionDays ?? 60} days
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Payload &amp; PII redaction active</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
        <CardContent className="tf-card-pad">
          {/* Tier 1: Quick Category Segmented Pills & User / Reset Chips */}
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
            {onCategoryChange ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="CRUD category">
                {CATEGORY_TABS.map((tab) => {
                  const active = activityCategory.toUpperCase() === tab.id;
                  return (
                    <Button
                      key={tab.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onCategoryChange(tab.id)}
                      style={{
                        background: active ? tab.bg : 'rgba(255, 255, 255, 0.03)',
                        borderColor: active ? tab.border : 'rgba(255, 255, 255, 0.08)',
                        color: active ? tab.color : 'var(--text-secondary)',
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      {tab.label}
                    </Button>
                  );
                })}
              </div>
            ) : (
              <div className="text-[13px] font-semibold text-foreground">Request Audit Log</div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {activityUserFilter && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onClearUserFilter}
                  className="border-indigo-400/35 bg-indigo-400/15 text-indigo-300 hover:bg-indigo-400/25"
                >
                  User: {activityUserFilter.label} <X className="size-3" />
                </Button>
              )}

              {hasActiveFilters && onResetFilters && (
                <Button type="button" size="sm" variant="outline" onClick={onResetFilters}>
                  <RotateCcw className="size-3" /> Reset
                </Button>
              )}
            </div>
          </div>

          {/* Tier 2: Search & Attribute Selects */}
          <div className="mb-4.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-4">
            <div className="relative w-full max-w-[360px] flex-1 basis-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search IP, path, action, user or email…"
                value={activitySearch}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-9 bg-white/[0.03] pl-9 pr-8 text-[13px]"
              />
              {activitySearch && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Clear search"
                  onClick={() => onSearchChange('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  <X className="size-3" />
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect
                value={activityRange}
                onChange={(e) => onRangeChange(e.target.value as '24h' | '7d' | 'all')}
                aria-label="Time window"
                size="sm"
                className="w-auto text-xs"
              >
                <NativeSelectOption value="all">All Retention ({activityStats?.retentionDays ?? 60}d)</NativeSelectOption>
                <NativeSelectOption value="24h">Last 24 Hours</NativeSelectOption>
                <NativeSelectOption value="7d">Last 7 Days</NativeSelectOption>
              </NativeSelect>

              <NativeSelect
                value={activityMethod}
                onChange={(e) => onMethodChange(e.target.value)}
                aria-label="HTTP method"
                size="sm"
                className="w-auto text-xs"
              >
                <NativeSelectOption value="ALL">All Methods</NativeSelectOption>
                <NativeSelectOption value="GET">GET</NativeSelectOption>
                <NativeSelectOption value="POST">POST</NativeSelectOption>
                <NativeSelectOption value="PATCH">PATCH</NativeSelectOption>
                <NativeSelectOption value="PUT">PUT</NativeSelectOption>
                <NativeSelectOption value="DELETE">DELETE</NativeSelectOption>
              </NativeSelect>

              <NativeSelect
                value={activityStatus}
                onChange={(e) => onStatusChange(e.target.value)}
                aria-label="HTTP status"
                size="sm"
                className="w-auto text-xs"
              >
                <NativeSelectOption value="all">All Statuses</NativeSelectOption>
                <NativeSelectOption value="2xx">2xx Success</NativeSelectOption>
                <NativeSelectOption value="4xx">4xx Client Errors</NativeSelectOption>
                <NativeSelectOption value="5xx">5xx Server Errors</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>

          <SmoothFilterContainer filterKey={resolvedFilterKey} loading={loadingActivity}>
            {activityLogs.length === 0 ? (
              <Empty className="py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Activity className="size-6 text-muted-foreground" />
                  </EmptyMedia>
                  <EmptyTitle>
                    {loadingActivity ? 'Loading API request logs…' : 'No Matching Activity'}
                  </EmptyTitle>
                  <EmptyDescription>
                    {loadingActivity
                      ? 'Fetching recent platform API traffic…'
                      : 'No API activity records match your current filters.'}
                  </EmptyDescription>
                </EmptyHeader>
                {!loadingActivity && hasActiveFilters && onResetFilters && (
                  <EmptyContent>
                    <Button type="button" variant="outline" size="sm" onClick={onResetFilters}>
                      Reset filters
                    </Button>
                  </EmptyContent>
                )}
              </Empty>
            ) : (
              <>
                <Table className="min-w-[860px] text-[13px]">
                  <TableHeader>
                    <TableRow className="border-white/10 hover:bg-transparent">
                      <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Time</TableHead>
                      <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Activity</TableHead>
                      <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Endpoint &amp; Outcome</TableHead>
                      <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Actor</TableHead>
                      <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Client IP</TableHead>
                      <TableHead className="px-3 text-right text-xs font-semibold text-muted-foreground">Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activityLogs.map((log) => {
                      const mc = METHOD_COLORS[log.method] || { color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' };
                      const catKey = (log.category || resolveFallbackCategory(log.method)).toUpperCase();
                      const cs = CATEGORY_STYLES[catKey] || CATEGORY_STYLES.READ;
                      const isErr = log.statusCode >= 400;
                      const displayUserName = log.user?.name || log.userName;
                      const displayUserEmail = log.user?.email || log.userEmail;
                      const authIp = log.serverIp || log.ip;
                      const repIp = log.clientReportedIp;
                      const differs = Boolean(authIp && repIp && authIp !== repIp);
                      const isExpanded = expandedLogId === log._id;
                      const requestCopyKey = `request:${log._id}`;
                      const responseCopyKey = `response:${log._id}`;
                      const pathCopyKey = `path:${log._id}`;
                      const hasResponsePayload = log.responsePayload !== undefined && log.responsePayload !== null;
                      const resolvedResponseValue = hasResponsePayload
                        ? log.responsePayload
                        : log.outcomeMessage
                        ? { message: log.outcomeMessage }
                        : null;
                      const createdDate = new Date(log.createdAt);

                      return (
                        <Fragment key={log._id}>
                          <TableRow
                            role="button"
                            tabIndex={0}
                            aria-expanded={isExpanded}
                            onClick={() => toggleRow(log._id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleRow(log._id);
                              }
                            }}
                            title={isExpanded ? 'Click to collapse payload & response' : 'Click to inspect metadata, payload & response JSON'}
                            className={`cursor-pointer border-white/5 ${
                              isExpanded ? 'bg-sky-400/10 hover:bg-sky-400/10' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <TableCell className="whitespace-nowrap px-3">
                              <div className="text-[12.5px] font-medium text-foreground">
                                {createdDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                                {createdDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap px-3">
                              <Badge
                                variant="outline"
                                className="rounded-md px-2 py-0 text-[10.5px] font-bold"
                                style={{ color: cs.color, background: cs.bg, borderColor: cs.border }}
                              >
                                {cs.label}
                              </Badge>
                              {log.actionLabel && (
                                <div className="mt-1 text-xs font-medium text-muted-foreground">{log.actionLabel}</div>
                              )}
                            </TableCell>

                            <TableCell className="max-w-[360px] whitespace-normal px-3" title={log.path}>
                              <div className="flex min-w-0 items-center gap-1.5">
                                <Badge
                                  variant="secondary"
                                  className="shrink-0 rounded-md px-1.5 py-0 font-mono text-[10.5px] font-bold"
                                  style={{ color: mc.color, background: mc.bg }}
                                >
                                  {log.method}
                                </Badge>
                                <span className="truncate font-mono text-xs text-foreground">{log.path}</span>
                              </div>
                              {log.outcomeMessage && (
                                <div className={`mt-1 truncate text-[11.5px] ${isErr ? 'text-red-300' : 'text-muted-foreground'}`}>
                                  {log.outcomeMessage}
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="px-3 text-[12.5px]">
                              {displayUserName || displayUserEmail ? (
                                <div>
                                  <div className="font-medium text-foreground">
                                    {displayUserName || displayUserEmail}
                                    {log.impersonatedBy && (
                                      <Badge variant="outline" className="ml-1.5 border-amber-400/30 bg-amber-400/20 px-1.5 text-[10px] text-amber-400">
                                        via {log.impersonatedBy.name}
                                      </Badge>
                                    )}
                                  </div>
                                  {displayUserName && displayUserEmail && (
                                    <div className="mt-0.5 text-[11px] text-muted-foreground">{displayUserEmail}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs italic text-muted-foreground">Public / Unauthenticated</span>
                              )}
                            </TableCell>

                            <TableCell className="px-3">
                              <div className="flex flex-col items-start gap-1">
                                {authIp ? (
                                  <Badge
                                    variant="outline"
                                    className="gap-1 rounded-md border-sky-400/25 bg-sky-400/10 font-mono text-[11.5px] text-sky-400"
                                    title="Authoritative server-observed IP"
                                  >
                                    <Globe className="size-3" /> {authIp}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                                {differs && (
                                  <Badge
                                    variant="outline"
                                    className="rounded-md border-amber-400/25 bg-amber-400/10 font-mono text-[10px] text-amber-400"
                                    title="Client-reported IP header differs from server-observed IP"
                                  >
                                    Client: {repIp}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap px-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Badge
                                  variant="secondary"
                                  className={`rounded-md px-2 font-mono text-[11px] font-bold ${
                                    isErr ? 'bg-red-400/15 text-red-400' : 'bg-emerald-400/15 text-emerald-400'
                                  }`}
                                >
                                  {log.statusCode}
                                </Badge>
                                <span className="min-w-[38px] text-right font-mono text-[11.5px] text-muted-foreground">
                                  {log.durationMs}ms
                                </span>
                                {isExpanded ? <ChevronUp size={14} color="#38bdf8" /> : <ChevronDown size={14} className="text-muted-foreground" />}
                              </div>
                            </TableCell>
                          </TableRow>

                          {isExpanded && (
                            <TableRow className="border-b border-sky-400/20 bg-[#0a0e18]/75 hover:bg-[#0a0e18]/75">
                              <TableCell colSpan={6} className="whitespace-normal p-4">
                                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3.5 py-2.5 text-xs">
                                  <div className="flex flex-wrap items-center gap-4">
                                    <div>
                                      <span className="text-muted-foreground">Timestamp: </span>
                                      <span className="font-mono text-foreground">{createdDate.toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="inline-flex items-center gap-1.5">
                                      <span className="text-muted-foreground">Endpoint: </span>
                                      <code className="font-mono text-sky-300">{log.path}</code>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleCopyText(pathCopyKey, log.path);
                                        }}
                                        title="Copy path"
                                        className={copiedKey === pathCopyKey ? 'text-emerald-400' : 'text-muted-foreground'}
                                      >
                                        {copiedKey === pathCopyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                      </Button>
                                    </div>
                                    {log.userAgent && (
                                      <div className="max-w-[320px] truncate" title={log.userAgent}>
                                        <span className="text-muted-foreground">Agent: </span>
                                        <span className="text-muted-foreground">{log.userAgent}</span>
                                      </div>
                                    )}
                                  </div>

                                  {onSelectUserFilter && log.user?._id && activityUserFilter?.id !== log.user._id && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectUserFilter({
                                          id: log.user!._id,
                                          label: displayUserName || displayUserEmail || log.user!._id,
                                        });
                                      }}
                                      className="border-indigo-400/30 bg-indigo-400/15 text-indigo-300 hover:bg-indigo-400/25"
                                    >
                                      <UserCheck className="size-3" /> Filter by User
                                    </Button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                                  <div className="flex flex-col overflow-hidden rounded-xl border border-sky-400/20 bg-[#060a12]/90">
                                    <div className="flex items-center justify-between border-b border-white/5 bg-sky-400/5 px-3 py-2">
                                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                                        <Braces size={13} /> Request Payload (JSON)
                                      </span>
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="outline"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleCopyJson(requestCopyKey, log.requestPayload ?? null);
                                        }}
                                        className={copiedKey === requestCopyKey ? 'text-emerald-400' : 'text-muted-foreground'}
                                      >
                                        {copiedKey === requestCopyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                        {copiedKey === requestCopyKey ? 'Copied' : 'Copy'}
                                      </Button>
                                    </div>
                                    <pre
                                      className={`m-0 max-h-[320px] overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed ${
                                        log.requestPayload ? 'text-slate-200' : 'text-muted-foreground'
                                      }`}
                                    >
                                      <code>
                                        {log.requestPayload
                                          ? formatJsonBlock(log.requestPayload)
                                          : '// No request body or query payload (or logged before payload capture)'}
                                      </code>
                                    </pre>
                                  </div>

                                  <div
                                    className={`flex flex-col overflow-hidden rounded-xl border bg-[#060a12]/90 ${
                                      isErr ? 'border-red-400/25' : 'border-emerald-400/20'
                                    }`}
                                  >
                                    <div
                                      className={`flex items-center justify-between border-b border-white/5 px-3 py-2 ${
                                        isErr ? 'bg-red-400/5' : 'bg-emerald-400/5'
                                      }`}
                                    >
                                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${isErr ? 'text-red-300' : 'text-emerald-300'}`}>
                                        <Braces size={13} /> Response (JSON)
                                      </span>
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="outline"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleCopyJson(responseCopyKey, resolvedResponseValue);
                                        }}
                                        className={copiedKey === responseCopyKey ? 'text-emerald-400' : 'text-muted-foreground'}
                                      >
                                        {copiedKey === responseCopyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                        {copiedKey === responseCopyKey ? 'Copied' : 'Copy'}
                                      </Button>
                                    </div>
                                    <pre
                                      className={`m-0 max-h-[320px] overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed ${
                                        hasResponsePayload ? 'text-slate-200' : 'text-muted-foreground'
                                      }`}
                                    >
                                      <code>
                                        {resolvedResponseValue
                                          ? formatJsonBlock(resolvedResponseValue)
                                          : '// No JSON response body recorded (or logged before payload capture)'}
                                      </code>
                                    </pre>
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>

                <div className="mt-4.5 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3.5">
                  <span className="text-xs text-muted-foreground">
                    Page {activityPage} of {activityTotalPages} • {activityTotalCount.toLocaleString('en-IN')} matching requests
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={activityPage <= 1 || loadingActivity}
                      onClick={() => onPageChange(Math.max(1, activityPage - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={activityPage >= activityTotalPages || loadingActivity}
                      onClick={() => onPageChange(Math.min(activityTotalPages, activityPage + 1))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            )}
          </SmoothFilterContainer>
        </CardContent>
      </Card>
    </div>
  );
}
