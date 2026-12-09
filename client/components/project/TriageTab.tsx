'use client';
import { useState } from 'react';
import Link from 'next/link';
import { IntakeTicket, ticketStatusUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Inbox, Check, Copy, ExternalLink, Search, User, Mail, Building, CheckCircle2, ArrowUpRight, Sparkles, Trash2, Radar } from 'lucide-react';

interface TriageTabProps {
  projectId: string;
  intakeTickets: IntakeTicket[];
  filteredTickets: IntakeTicket[];
  pendingTicketsCount: number;
  copiedIntakeLink: boolean;
  ticketStatusFilter: string;
  ticketCategoryFilter: string;
  ticketSearch: string;
  myRole: 'admin' | 'member';
  isLocked: boolean;
  buildStatusHref?: (status: string) => string;
  boardHref?: string;
  onCopyIntakeLink: () => void;
  onStatusFilterChange: (val: string) => void;
  onCategoryFilterChange: (val: string) => void;
  onSearchChange: (val: string) => void;
  onViewBoard: () => void;
  onDeclineTicket: (ticket: IntakeTicket) => void;
  onConvertTicket: (ticket: IntakeTicket) => void;
  onDeleteTicket: (ticket: IntakeTicket) => void;
}

export default function TriageTab({
  projectId,
  intakeTickets,
  filteredTickets,
  pendingTicketsCount,
  copiedIntakeLink,
  ticketStatusFilter,
  ticketCategoryFilter,
  ticketSearch,
  myRole,
  isLocked,
  buildStatusHref,
  boardHref,
  onCopyIntakeLink,
  onStatusFilterChange,
  onCategoryFilterChange,
  onSearchChange,
  onViewBoard,
  onDeclineTicket,
  onConvertTicket,
  onDeleteTicket,
}: TriageTabProps) {
  const [copiedStatusId, setCopiedStatusId] = useState<string | null>(null);
  const copyStatusLink = async (ticket: IntakeTicket) => {
    if (!ticket.trackingToken) return;
    try {
      await navigator.clipboard.writeText(ticketStatusUrl(ticket.trackingToken));
      setCopiedStatusId(ticket._id);
      setTimeout(() => setCopiedStatusId((cur) => (cur === ticket._id ? null : cur)), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div style={{ maxWidth: 1100, ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}) }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Inbox size={18} color="var(--color-primary)" /> Client Intake & CRM Triage
            {pendingTicketsCount > 0 && (
              <Badge variant="warning" className="h-auto">
                {pendingTicketsCount} pending
              </Badge>
            )}
          </h3>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: 14 }}>
            External clients and stakeholders can submit feature requests, bug reports, and inquiries directly into this queue.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="outline"
            onClick={onCopyIntakeLink}
            className="gap-2"
          >
            {copiedIntakeLink ? <Check size={14} color="var(--color-success)" /> : <Copy size={14} />}
            <span>{copiedIntakeLink ? 'Link Copied!' : 'Copy Public Intake Link'}</span>
          </Button>
          <Button
            variant="outline"
            className="gap-2"
            render={
              <a
                href={`/intake/${projectId}`}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <ExternalLink size={14} />
            <span>Open Public Portal</span>
          </Button>
        </div>
      </div>

      {/* Sub-bar: Status and Category Filters */}
      <Card className="overflow-visible py-0 ring-0" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12, background: 'var(--color-surface)', padding: '12px 16px', borderRadius: 12, border: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { key: 'all', label: `All (${intakeTickets.length})` },
            { key: 'pending_review', label: `Pending Review (${pendingTicketsCount})` },
            { key: 'accepted', label: `Accepted (${intakeTickets.filter(t => t.status === 'accepted').length})` },
            { key: 'declined', label: `Declined (${intakeTickets.filter(t => t.status === 'declined').length})` },
          ].map((filter) =>
            buildStatusHref ? (
              <Link
                key={filter.key}
                href={buildStatusHref(filter.key)}
                style={{
                  textDecoration: 'none',
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: ticketStatusFilter === filter.key ? 'var(--color-primary-soft)' : 'transparent',
                  color: ticketStatusFilter === filter.key ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  transition: 'all 0.15s ease',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {filter.label}
              </Link>
            ) : (
              <Button
                key={filter.key}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onStatusFilterChange(filter.key)}
                className="text-xs"
                style={{
                  background: ticketStatusFilter === filter.key ? 'var(--color-primary-soft)' : 'transparent',
                  color: ticketStatusFilter === filter.key ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  transition: 'all 0.15s ease',
                }}
              >
                {filter.label}
              </Button>
            )
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: '1 1 240px', justifyContent: 'flex-end' }}>
          <NativeSelect
            size="sm"
            value={ticketCategoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            aria-label="Filter by category"
            className="w-auto"
          >
            <NativeSelectOption value="all">All Categories</NativeSelectOption>
            <NativeSelectOption value="feature_request">Feature Requests</NativeSelectOption>
            <NativeSelectOption value="bug_report">Bug Reports</NativeSelectOption>
            <NativeSelectOption value="inquiry">Client Inquiries</NativeSelectOption>
            <NativeSelectOption value="support">Support Tickets</NativeSelectOption>
          </NativeSelect>

          <div style={{ position: 'relative', flex: '1 1 160px', minWidth: 140, maxWidth: 220 }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', zIndex: 1, pointerEvents: 'none' }} />
            <Input
              type="text"
              placeholder="Search tickets..."
              value={ticketSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-8 pl-7"
            />
          </div>
        </div>
      </Card>

      <SmoothFilterContainer filterKey={`${ticketStatusFilter}|${ticketCategoryFilter}|${ticketSearch}`}>
        {filteredTickets.length === 0 ? (
          <Card
            className="block gap-0 py-0 ring-0"
            style={{
              background: 'var(--color-surface)',
              border: '1px dashed var(--color-border)',
              borderRadius: 12,
              padding: '48px 24px',
              textAlign: 'center',
              maxWidth: 540,
              margin: '32px auto',
            }}
          >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: 'var(--color-primary-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Inbox size={24} color="var(--color-primary)" />
          </div>
          <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px' }}>
            No Intake Tickets Found
          </h4>
          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', lineHeight: 1.5, margin: '0 0 24px' }}>
            Share your project&apos;s public intake form link with clients to receive feature requests, bug reports, and inquiries directly into this triage queue.
          </p>
          <Button
            type="button"
            onClick={onCopyIntakeLink}
            className="gap-2"
          >
            <Copy size={14} /> Copy Public Link
          </Button>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredTickets.map((t) => {
            const categoryColors: Record<string, { bg: string; text: string; label: string }> = {
              feature_request: { bg: 'var(--color-primary-soft)', text: 'var(--color-primary)', label: 'Feature Request' },
              bug_report:      { bg: 'var(--color-danger-bg)',    text: 'var(--color-danger-text)', label: 'Bug Report' },
              inquiry:         { bg: 'var(--color-neutral-soft)', text: 'var(--color-neutral-text)', label: 'Client Inquiry' },
              support:         { bg: 'var(--color-neutral-soft)', text: 'var(--color-neutral-text)', label: 'Support' },
            };
            const cat = categoryColors[t.category] || categoryColors.feature_request;

            return (
              <Card
                key={t._id}
                className="py-0 ring-0"
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  boxShadow: 'var(--shadow-card)',
                  borderRadius: 12,
                  padding: '16px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Badge variant="secondary" className="h-auto" style={{ background: cat.bg, color: cat.text }}>
                      {cat.label}
                    </Badge>
                    <Badge variant="secondary" className="h-auto capitalize" style={{
                      background: t.priority === 'urgent' ? 'var(--color-danger-bg)' : t.priority === 'high' ? 'var(--color-danger-bg)' : 'var(--color-neutral-soft)',
                      color: t.priority === 'urgent' ? 'var(--color-danger-text)' : t.priority === 'high' ? 'var(--color-danger-text)' : 'var(--color-neutral-text)',
                    }}>
                      {t.priority}
                    </Badge>
                    {t.status === 'pending_review' && (
                      <Badge variant="warning" className="h-auto">
                        ⏳ Pending Review
                      </Badge>
                    )}
                    {t.status === 'accepted' && (
                      <Badge variant="success" className="h-auto">
                        ✓ Converted to Task
                      </Badge>
                    )}
                    {t.status === 'declined' && (
                      <Badge variant="danger" className="h-auto">
                        ✕ Declined
                      </Badge>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    {new Date(t.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <div>
                  <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 4px' }}>
                    {t.title}
                  </h4>
                  <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                    {t.description}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 12, color: 'var(--color-text-muted)', paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--color-text)' }}>
                    <User size={14} color="var(--color-text-muted)" /> {t.clientName}
                  </span>
                  <a
                    href={`mailto:${t.clientEmail}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--color-primary)', textDecoration: 'none' }}
                  >
                    <Mail size={14} /> {t.clientEmail}
                  </a>
                  {t.company && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Building size={14} /> {t.company}
                    </span>
                  )}
                  {t.trackingToken && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => copyStatusLink(t)}
                      className="ml-auto text-xs"
                      title="Copy the public link the client can use to follow progress"
                    >
                      {copiedStatusId === t._id ? <Check size={12} /> : <Radar size={12} />}
                      {copiedStatusId === t._id ? 'Copied' : 'Copy client status link'}
                    </Button>
                  )}
                </div>

                {t.status === 'accepted' && t.convertedToTask && (
                  <div style={{ background: 'var(--color-success-bg)', borderRadius: 8, padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <CheckCircle2 size={16} color="var(--color-success)" />
                      <span style={{ color: 'var(--color-success-text)' }}>
                        Active Task: <strong>{typeof t.convertedToTask === 'object' ? t.convertedToTask.title : 'Kanban Task'}</strong>
                      </span>
                    </div>
                    {boardHref ? (
                      <Button
                        variant="outline"
                        size="xs"
                        className="text-xs"
                        render={<Link href={boardHref} />}
                      >
                        <span>View on Board</span> <ArrowUpRight size={12} />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={onViewBoard}
                        className="text-xs"
                      >
                        <span>View on Board</span> <ArrowUpRight size={12} />
                      </Button>
                    )}
                  </div>
                )}

                {t.status === 'declined' && t.declineReason && (
                  <div style={{ background: 'var(--color-danger-bg)', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: 'var(--color-danger-text)' }}>
                    <span style={{ fontWeight: 600 }}>Decline Reason:</span> {t.declineReason}
                  </div>
                )}

                {myRole === 'admin' && !isLocked && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                    {t.status === 'pending_review' && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onDeclineTicket(t)}
                          className="text-danger hover:bg-danger-soft hover:text-danger"
                        >
                          Decline
                        </Button>
                        <Button
                          type="button"
                          onClick={() => onConvertTicket(t)}
                        >
                          <Sparkles size={14} /> Accept & Convert to Task
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onDeleteTicket(t)}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                      title="Delete ticket"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
        )}
      </SmoothFilterContainer>
    </div>
  );
}
