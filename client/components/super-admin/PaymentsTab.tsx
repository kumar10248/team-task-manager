'use client';
import { useState } from 'react';
import { AdminMetrics, AdminPaymentsResponse, AdminPaymentGatewayFilter } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { ALL_PAGE_KEYS } from '@/lib/pageAccess';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '@/components/ui/empty';
import {
  Layers,
  TrendingUp,
  CreditCard,
  ShieldCheck,
  Receipt,
  Search,
  X,
  Copy,
  Check,
} from 'lucide-react';

interface PaymentsTabProps {
  metrics: AdminMetrics;
  /** Server-filtered, paginated ledger page. */
  payments: AdminPaymentsResponse;
  loading?: boolean;
  filterKey: string;
  search: string;
  gateway: AdminPaymentGatewayFilter;
  onSearchChange: (value: string) => void;
  onGatewayChange: (value: AdminPaymentGatewayFilter) => void;
  onPageChange: (page: number) => void;
  onResetFilters: () => void;
  actionLoading?: string | null;
  onManageUserAccess?: (userId: string) => void;
}

export default function PaymentsTab({
  metrics,
  payments,
  loading = false,
  filterKey,
  search,
  gateway,
  onSearchChange,
  onGatewayChange,
  onPageChange,
  onResetFilters,
  actionLoading,
  onManageUserAccess,
}: PaymentsTabProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Platform-wide totals for the KPI strip (independent of the ledger filters).
  const summary = metrics.paymentSummary ?? {
    totalTransactions: 0,
    totalRevenue: 0,
    razorpayCount: 0,
    adminGrantCount: 0,
  };
  const { transactions, counts, totalCount, filteredRevenue, page, totalPages } = payments;
  const hasAnyLedgerEntries = summary.totalTransactions > 0;
  const isFiltered = Boolean(search.trim()) || gateway !== 'all';

  const handleCopyId = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-emerald-400/20 bg-card/60 backdrop-blur-xl">
          <CardContent className="p-4.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">Estimated MRR</span>
              <TrendingUp size={15} color="#4ade80" />
            </div>
            <div className="text-2xl font-bold tabular-nums text-emerald-400">
              ₹{metrics.estimatedMRR.toLocaleString('en-IN')}
              <span className="text-xs font-normal text-muted-foreground"> / mo</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {metrics.subscriptions.activeStandard} Standard • {metrics.subscriptions.activePro} Pro paid
            </div>
          </CardContent>
        </Card>

        <Card className="border-sky-400/20 bg-card/60 backdrop-blur-xl">
          <CardContent className="p-4.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">Razorpay Revenue</span>
              <CreditCard size={15} color="#38bdf8" />
            </div>
            <div className="text-2xl font-bold tabular-nums text-sky-400">
              ₹{summary.totalRevenue.toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {summary.razorpayCount} gateway charge{summary.razorpayCount === 1 ? '' : 's'}
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-400/20 bg-card/60 backdrop-blur-xl">
          <CardContent className="p-4.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">Admin Overrides</span>
              <ShieldCheck size={15} color="#fbbf24" />
            </div>
            <div className="text-2xl font-bold tabular-nums text-amber-400">
              {summary.adminGrantCount}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {metrics.subscriptions.lifetime} Lifetime VIP • {metrics.subscriptions.trialing} Trialing
            </div>
          </CardContent>
        </Card>

        <Card className="border-purple-400/20 bg-card/60 backdrop-blur-xl">
          <CardContent className="p-4.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-200">Active Plans</span>
              <Receipt size={15} color="#c084fc" />
            </div>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {metrics.subscriptions.active}
              <span className="text-[13px] font-normal text-muted-foreground"> / {metrics.subscriptions.total}</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {summary.totalTransactions} total ledger event{summary.totalTransactions === 1 ? '' : 's'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Ledger Card */}
      <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
        <CardContent className="tf-card-pad">
          <div className="mb-4.5 flex flex-wrap items-center justify-between gap-3.5 border-b border-white/5 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All (${counts.all})`, activeClass: 'border-white/25 bg-white/10 text-foreground' },
                  { id: 'razorpay', label: `Razorpay (${counts.razorpay})`, activeClass: 'border-blue-500/35 bg-blue-500/15 text-blue-300' },
                  { id: 'admin', label: `Admin Overrides (${counts.admin})`, activeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-300' },
                ] as const
              ).map((tab) => {
                const active = gateway === tab.id;
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onGatewayChange(tab.id)}
                    className={active ? tab.activeClass : 'border-white/10 bg-white/[0.03] text-muted-foreground'}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </div>

            <div className="relative w-full max-w-[340px] flex-1 basis-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search user, email, plan, or ID…"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-9 bg-white/[0.03] pl-9 pr-8 text-[13px]"
              />
              {search && (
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
          </div>

          <SmoothFilterContainer filterKey={filterKey} loading={loading}>
          {!hasAnyLedgerEntries && !isFiltered ? (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Receipt className="size-6 text-muted-foreground" />
                </EmptyMedia>
                <EmptyTitle>No Transactions Recorded</EmptyTitle>
                <EmptyDescription>No Razorpay transactions or Super Admin overrides recorded yet.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : transactions.length === 0 ? (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search className="size-6 text-muted-foreground" />
                </EmptyMedia>
                <EmptyTitle>No Matching Entries</EmptyTitle>
                <EmptyDescription>No ledger entries match your current filter or search query.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onResetFilters}
                >
                  Reset filters
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <Table className="min-w-[880px] text-[13px]">
                <TableHeader>
                  <TableRow className="border-white/10 hover:bg-transparent">
                    <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Date &amp; Time</TableHead>
                    <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Customer</TableHead>
                    <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Plan &amp; Source</TableHead>
                    <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Amount</TableHead>
                    <TableHead className="px-3 text-xs font-semibold text-muted-foreground">Reference ID</TableHead>
                    <TableHead className="px-3 text-right text-xs font-semibold text-muted-foreground">Access Scope</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((tx, idx) => {
                    const isCustomScope = tx.userAccessScope === 'custom';
                    const enabledCount = Array.isArray(tx.userAllowedPages) ? tx.userAllowedPages.length : 0;
                    const isAdminPanel = tx.gateway === 'Admin Panel';
                    const isPaid = Number(tx.amount || 0) > 0 && !isAdminPanel;
                    const rowKey = `${tx.paymentId || tx.orderId || tx.userId || idx}-${tx.paidAt}`;
                    const copyKey = `pay-${rowKey}`;
                    const dateObj = new Date(tx.paidAt);

                    return (
                      <TableRow key={rowKey} className="border-white/5">
                        <TableCell className="whitespace-nowrap px-3">
                          <div className="text-[12.5px] font-medium text-foreground">
                            {dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </TableCell>

                        <TableCell className="px-3">
                          <div className="font-medium text-foreground">{tx.userName || 'User'}</div>
                          {tx.userEmail && <div className="mt-0.5 text-[11.5px] text-muted-foreground">{tx.userEmail}</div>}
                        </TableCell>

                        <TableCell className="whitespace-normal px-3">
                          <div className="text-[13px] font-semibold text-foreground">{tx.plan}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={
                                isAdminPanel
                                  ? 'border-amber-400/30 bg-amber-400/15 text-[10.5px] text-amber-300'
                                  : 'border-blue-400/30 bg-blue-400/15 text-[10.5px] text-blue-300'
                              }
                            >
                              {tx.gateway || 'Razorpay'}
                            </Badge>
                            {tx.method && (
                              <Badge variant="outline" className="border-purple-400/25 bg-purple-400/10 text-[10.5px] text-purple-300">
                                {tx.method}
                              </Badge>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap px-3 tabular-nums">
                          {isPaid ? (
                            <span className="text-[13.5px] font-bold text-emerald-400">
                              ₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13px] font-semibold text-muted-foreground">
                                ₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                              </span>
                              <Badge variant="secondary" className="text-[10px]">Grant</Badge>
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="px-3">
                          {tx.paymentId ? (
                            <div>
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono text-xs text-muted-foreground">{tx.paymentId}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => void handleCopyId(copyKey, tx.paymentId || '')}
                                  title="Copy reference ID"
                                  className={copiedId === copyKey ? 'text-emerald-400' : 'text-muted-foreground'}
                                >
                                  {copiedId === copyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                </Button>
                              </div>
                              {tx.orderId && (
                                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">Order: {tx.orderId}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>

                        <TableCell className="px-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <Badge
                              variant="outline"
                              className={
                                isCustomScope
                                  ? 'border-sky-400/30 bg-sky-400/15 text-sky-400'
                                  : 'border-emerald-400/25 bg-emerald-400/15 text-emerald-400'
                              }
                            >
                              {isCustomScope ? `Custom (${enabledCount}/${ALL_PAGE_KEYS.length})` : 'Everything'}
                            </Badge>
                            {onManageUserAccess && tx.userId && (
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={actionLoading === String(tx.userId)}
                                onClick={() => onManageUserAccess(String(tx.userId))}
                                title="Configure Page-Wise Access (Does Not Change Subscription)"
                                className="border-sky-400/35 bg-sky-400/15 text-sky-400 hover:bg-sky-400/25"
                              >
                                <Layers className="size-3" /> Access
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/5 pt-3.5 text-xs text-muted-foreground">
                <span>
                  Page {page} of {totalPages} • {totalCount.toLocaleString('en-IN')} matching entr{totalCount === 1 ? 'y' : 'ies'}
                  {' '}• Filtered Gateway Volume:{' '}
                  <strong className="font-semibold text-emerald-400">₹{filteredRevenue.toLocaleString('en-IN')}</strong>
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1 || loading}
                    onClick={() => onPageChange(Math.max(1, page - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages || loading}
                    onClick={() => onPageChange(Math.min(totalPages, page + 1))}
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
