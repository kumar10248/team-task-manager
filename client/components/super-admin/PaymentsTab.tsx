'use client';
import { useState } from 'react';
import { adminApi, AdminMetrics, AdminPaymentsResponse, AdminPaymentGatewayFilter, triggerBlobDownload } from '@/lib/api';
import { useToast } from '@/components/Toast';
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
  Download,
  RefreshCw,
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
  const toast = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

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
    <div className="flex flex-col gap-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Estimated MRR</span>
              <TrendingUp size={16} className="text-muted-foreground" />
            </div>
            <div className="text-2xl font-semibold tabular-nums text-teal">
              ₹{metrics.estimatedMRR.toLocaleString('en-IN')}
              <span className="text-xs font-normal text-muted-foreground"> / mo</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {metrics.subscriptions.activeStandard} Standard • {metrics.subscriptions.activePro} Pro paid
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Razorpay Revenue</span>
              <CreditCard size={16} className="text-muted-foreground" />
            </div>
            <div className="text-2xl font-semibold tabular-nums text-teal">
              ₹{summary.totalRevenue.toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {summary.razorpayCount} gateway charge{summary.razorpayCount === 1 ? '' : 's'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Admin Overrides</span>
              <ShieldCheck size={16} className="text-muted-foreground" />
            </div>
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {summary.adminGrantCount}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {metrics.subscriptions.lifetime} Lifetime VIP • {metrics.subscriptions.trialing} Trialing
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Active Plans</span>
              <Receipt size={16} className="text-muted-foreground" />
            </div>
            <div className="text-2xl font-semibold tabular-nums text-foreground">
              {metrics.subscriptions.active}
              <span className="text-xs font-normal text-muted-foreground"> / {metrics.subscriptions.total}</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {summary.totalTransactions} total ledger event{summary.totalTransactions === 1 ? '' : 's'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Ledger Card */}
      <Card>
        <CardContent className="tf-card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All (${counts.all})`, activeClass: 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary' },
                  { id: 'razorpay', label: `Razorpay (${counts.razorpay})`, activeClass: 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary' },
                  { id: 'admin', label: `Admin Overrides (${counts.admin})`, activeClass: 'border-primary/30 bg-primary/8 text-primary hover:bg-primary/8 hover:text-primary' },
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
                    className={active ? tab.activeClass : 'text-muted-foreground'}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </div>

            <div className="relative w-full max-w-[24.2857rem] flex-1 basis-[17.1429rem]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search user, email, plan, or ID…"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-9 pl-9 pr-8"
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
            <Empty className="py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Receipt className="size-6 text-muted-foreground" />
                </EmptyMedia>
                <EmptyTitle>No Transactions Recorded</EmptyTitle>
                <EmptyDescription>No Razorpay transactions or Super Admin overrides recorded yet.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : transactions.length === 0 ? (
            <Empty className="py-12">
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
              <Table className="min-w-[62.8571rem]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Date &amp; Time</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Customer</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Plan &amp; Source</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Amount</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Reference ID</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Invoice</TableHead>
                    <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Access Scope</TableHead>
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
                      <TableRow key={rowKey}>
                        <TableCell className="whitespace-nowrap px-4 py-3">
                          <div className="text-sm font-medium text-foreground">
                            {dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </div>
                          <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                            {dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3">
                          <div className="font-medium text-foreground">{tx.userName || 'User'}</div>
                          {tx.userEmail && <div className="mt-0.5 text-xs text-muted-foreground">{tx.userEmail}</div>}
                        </TableCell>

                        <TableCell className="whitespace-normal px-4 py-3">
                          <div className="text-sm font-medium text-foreground">{tx.plan}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant={isAdminPanel ? 'warning' : 'default'}>
                              {tx.gateway || 'Razorpay'}
                            </Badge>
                            {tx.method && (
                              <Badge variant="neutral">
                                {tx.method}
                              </Badge>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap px-4 py-3 tabular-nums">
                          {isPaid ? (
                            <span className="text-sm font-semibold text-teal">
                              ₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-muted-foreground">
                                ₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                              </span>
                              <Badge variant="neutral">Grant</Badge>
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="px-4 py-3">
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
                                  className={copiedId === copyKey ? 'text-success' : 'text-muted-foreground'}
                                >
                                  {copiedId === copyKey ? <Check className="size-3" /> : <Copy className="size-3" />}
                                </Button>
                              </div>
                              {tx.orderId && (
                                <div className="mt-0.5 font-mono text-xs text-muted-foreground">Order: {tx.orderId}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>

                        <TableCell className="px-4 py-3">
                          {(() => {
                            const uid = tx.userId ? String(tx.userId) : '';
                            const invoiceRef =
                              tx.paymentId ||
                              tx.orderId ||
                              (typeof tx.historyIndex === 'number' ? `idx-${tx.historyIndex}` : '');
                            const dlKey = `${uid}:${invoiceRef}:${idx}`;
                            const isDownloading = downloadingKey === dlKey;
                            if (!uid || !invoiceRef) {
                              return <span className="text-xs text-muted-foreground">—</span>;
                            }
                            return (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isDownloading}
                                onClick={async () => {
                                  setDownloadingKey(dlKey);
                                  try {
                                    const { blob, filename } = await adminApi.downloadInvoice(uid, invoiceRef);
                                    triggerBlobDownload(blob, filename);
                                  } catch (err) {
                                    toast(err instanceof Error ? err.message : 'Failed to download invoice', 'error');
                                  } finally {
                                    setDownloadingKey((prev) => (prev === dlKey ? null : prev));
                                  }
                                }}
                                title="Download Payment Invoice PDF"
                              >
                                {isDownloading ? (
                                  <>
                                    <RefreshCw className="size-3 animate-spin" /> Downloading…
                                  </>
                                ) : (
                                  <>
                                    <Download className="size-3" /> Invoice
                                  </>
                                )}
                              </Button>
                            );
                          })()}
                        </TableCell>

                        <TableCell className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <Badge variant={isCustomScope ? 'default' : 'success'}>
                              {isCustomScope ? `Custom (${enabledCount}/${ALL_PAGE_KEYS.length})` : 'Everything'}
                            </Badge>
                            {onManageUserAccess && tx.userId && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={actionLoading === String(tx.userId)}
                                onClick={() => onManageUserAccess(String(tx.userId))}
                                title="Configure Page-Wise Access (Does Not Change Subscription)"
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

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
                <span>
                  Page {page} of {totalPages} • {totalCount.toLocaleString('en-IN')} matching entr{totalCount === 1 ? 'y' : 'ies'}
                  {' '}• Filtered Gateway Volume:{' '}
                  <strong className="font-semibold text-teal">₹{filteredRevenue.toLocaleString('en-IN')}</strong>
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
