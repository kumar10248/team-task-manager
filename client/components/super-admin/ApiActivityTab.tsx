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
  GET: { color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
  POST: { color: 'var(--color-success-text)', bg: 'var(--color-success-bg)' },
  PATCH: { color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)' },
  PUT: { color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)' },
  DELETE: { color: 'var(--color-danger-text)', bg: 'var(--color-danger-bg)' },
};

const CATEGORY_STYLES: Record<string, { label: string; color: string; bg: string; border: string }> = {
  CREATE: { label: 'Created', color: 'var(--color-success-text)', bg: 'var(--color-success-bg)', border: 'transparent' },
  UPDATE: { label: 'Updated', color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)', border: 'transparent' },
  DELETE: { label: 'Deleted', color: 'var(--color-danger-text)', bg: 'var(--color-danger-bg)', border: 'transparent' },
  READ: { label: 'Read', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)', border: 'transparent' },
  AUTH: { label: 'Auth', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)', border: 'transparent' },
};

const CATEGORY_TABS = [
  { id: 'ALL', label: 'All Activity', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)', border: 'rgba(37, 71, 208, 0.3)' },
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
    <div className="flex flex-col gap-6">
      {activityStats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Matching Requests ({rangeLabel})
                </span>
                <Activity size={16} className="text-muted-foreground" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {matchingRequestsCount.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {activityStats.totalLast24h.toLocaleString('en-IN')} in last 24h
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Unique Client IPs ({rangeLabel})
                </span>
                <Globe size={16} className="text-muted-foreground" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {uniqueIpsCount.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Server-verified sources</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  4xx / 5xx Errors ({rangeLabel})
                </span>
                <AlertTriangle size={16} className="text-muted-foreground" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {errorsCount.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {errorsCount === 0 ? 'Healthy response rate' : 'Click rows below to debug'}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  TTL Auto-Retention
                </span>
                <ShieldCheck size={16} className="text-muted-foreground" />
              </div>
              <div className="text-2xl font-semibold tabular-nums text-foreground">
                {activityStats.retentionDays ?? 60} days
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Payload &amp; PII redaction active</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardContent className="tf-card-pad">
          {/* Tier 1: Quick Category Segmented Pills & User / Reset Chips */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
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
                        background: active ? tab.bg : 'var(--color-surface)',
                        borderColor: active ? tab.border : 'var(--color-border)',
                        color: active ? tab.color : 'var(--color-text-muted)',
                        fontWeight: 500,
                      }}
                    >
                      {tab.label}
                    </Button>
                  );
                })}
              </div>
            ) : (
              <div className="text-base font-semibold text-foreground">Request Audit Log</div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {activityUserFilter && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onClearUserFilter}
                  className="border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary"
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="relative w-full max-w-[25.7143rem] flex-1 basis-[17.1429rem]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search IP, path, action, user or email…"
                value={activitySearch}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-9 pl-9 pr-8"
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
                className="w-auto"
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
                className="w-auto"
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
                className="w-auto"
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
                <Table className="min-w-[61.4286rem]">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Time</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Activity</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Endpoint &amp; Outcome</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Actor</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Client IP</TableHead>
                      <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activityLogs.map((log) => {
                      const mc = METHOD_COLORS[log.method] || { color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' };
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
                            className={`cursor-pointer ${
                              isExpanded ? 'bg-primary/8 hover:bg-primary/8' : 'hover:bg-page'
                            }`}
                          >
                            <TableCell className="whitespace-nowrap px-4 py-3">
                              <div className="text-sm font-medium text-foreground">
                                {createdDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                              </div>
                              <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                                {createdDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap px-4 py-3">
                              <Badge
                                className="rounded-full"
                                style={{ color: cs.color, background: cs.bg, borderColor: cs.border }}
                              >
                                {cs.label}
                              </Badge>
                              {log.actionLabel && (
                                <div className="mt-1 text-xs font-medium text-muted-foreground">{log.actionLabel}</div>
                              )}
                            </TableCell>

                            <TableCell className="max-w-[25.7143rem] whitespace-normal px-4 py-3" title={log.path}>
                              <div className="flex min-w-0 items-center gap-1.5">
                                <Badge
                                  className="shrink-0 rounded-full font-mono"
                                  style={{ color: mc.color, background: mc.bg }}
                                >
                                  {log.method}
                                </Badge>
                                <span className="truncate font-mono text-xs text-foreground">{log.path}</span>
                              </div>
                              {log.outcomeMessage && (
                                <div className={`mt-1 truncate text-xs ${isErr ? 'text-danger' : 'text-muted-foreground'}`}>
                                  {log.outcomeMessage}
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="px-4 py-3 text-sm">
                              {displayUserName || displayUserEmail ? (
                                <div>
                                  <div className="font-medium text-foreground">
                                    {displayUserName || displayUserEmail}
                                    {log.impersonatedBy && (
                                      <Badge variant="warning" className="ml-1.5">
                                        via {log.impersonatedBy.name}
                                      </Badge>
                                    )}
                                  </div>
                                  {displayUserName && displayUserEmail && (
                                    <div className="mt-0.5 text-xs text-muted-foreground">{displayUserEmail}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs italic text-muted-foreground">Public / Unauthenticated</span>
                              )}
                            </TableCell>

                            <TableCell className="px-4 py-3">
                              <div className="flex flex-col items-start gap-1">
                                {authIp ? (
                                  <Badge
                                    variant="neutral"
                                    className="gap-1 font-mono"
                                    title="Authoritative server-observed IP"
                                  >
                                    <Globe className="size-3" /> {authIp}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                                {differs && (
                                  <Badge
                                    variant="warning"
                                    className="font-mono"
                                    title="Client-reported IP header differs from server-observed IP"
                                  >
                                    Client: {repIp}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Badge
                                  variant={
                                    log.statusCode >= 500 ? 'danger'
                                      : log.statusCode >= 400 ? 'warning'
                                      : log.statusCode >= 300 ? 'default'
                                      : 'success'
                                  }
                                  className="font-mono"
                                >
                                  {log.statusCode}
                                </Badge>
                                <span className="min-w-[2.8571rem] text-right font-mono text-xs text-muted-foreground">
                                  {log.durationMs}ms
                                </span>
                                {isExpanded ? <ChevronUp size={14} className="text-primary" /> : <ChevronDown size={14} className="text-muted-foreground" />}
                              </div>
                            </TableCell>
                          </TableRow>

                          {isExpanded && (
                            <TableRow className="bg-page hover:bg-page">
                              <TableCell colSpan={6} className="whitespace-normal p-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-xs">
                                  <div className="flex flex-wrap items-center gap-4">
                                    <div>
                                      <span className="text-muted-foreground">Timestamp: </span>
                                      <span className="font-mono text-foreground">{createdDate.toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="inline-flex items-center gap-1.5">
                                      <span className="text-muted-foreground">Endpoint: </span>
                                      <code className="font-mono text-foreground">{log.path}</code>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleCopyText(pathCopyKey, log.path);
                                        }}
                                        title="Copy path"
                                        className={copiedKey === pathCopyKey ? 'text-success' : 'text-muted-foreground'}
                                      >
                                        {copiedKey === pathCopyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                      </Button>
                                    </div>
                                    {log.userAgent && (
                                      <div className="max-w-[22.8571rem] truncate" title={log.userAgent}>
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
                                    >
                                      <UserCheck className="size-3" /> Filter by User
                                    </Button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                  <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
                                    <div className="flex items-center justify-between border-b border-border bg-page px-3 py-2">
                                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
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
                                        className={copiedKey === requestCopyKey ? 'text-success' : 'text-muted-foreground'}
                                      >
                                        {copiedKey === requestCopyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                        {copiedKey === requestCopyKey ? 'Copied' : 'Copy'}
                                      </Button>
                                    </div>
                                    <pre
                                      className={`m-0 max-h-[22.8571rem] overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed ${
                                        log.requestPayload ? 'text-foreground' : 'text-muted-foreground'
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
                                    className={`flex flex-col overflow-hidden rounded-xl border bg-surface ${
                                      isErr ? 'border-danger/30' : 'border-border'
                                    }`}
                                  >
                                    <div
                                      className={`flex items-center justify-between border-b border-border px-3 py-2 ${
                                        isErr ? 'bg-danger-soft' : 'bg-page'
                                      }`}
                                    >
                                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${isErr ? 'text-danger-strong' : 'text-foreground'}`}>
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
                                        className={copiedKey === responseCopyKey ? 'text-success' : 'text-muted-foreground'}
                                      >
                                        {copiedKey === responseCopyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                        {copiedKey === responseCopyKey ? 'Copied' : 'Copy'}
                                      </Button>
                                    </div>
                                    <pre
                                      className={`m-0 max-h-[22.8571rem] overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed ${
                                        hasResponsePayload ? 'text-foreground' : 'text-muted-foreground'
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

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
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
