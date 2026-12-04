'use client';
import Link from 'next/link';
import { IntakeTicket } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Inbox, Check, Copy, ExternalLink, Search, User, Mail, Building, CheckCircle2, ArrowUpRight, Sparkles, Trash2 } from 'lucide-react';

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
  return (
    <div style={{ maxWidth: 1100, ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}) }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Inbox size={22} color="#f97316" /> Client Intake & CRM Triage
            {pendingTicketsCount > 0 && (
              <Badge variant="secondary" className="h-auto" style={{ background: 'rgba(249, 115, 22, 0.2)', color: '#fb923c', fontSize: 12, padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>
                {pendingTicketsCount} pending
              </Badge>
            )}
          </h3>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
            External clients and stakeholders can submit feature requests, bug reports, and inquiries directly into this queue.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onCopyIntakeLink}
            className="gap-2 px-4 text-xs"
          >
            {copiedIntakeLink ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            <span>{copiedIntakeLink ? 'Link Copied!' : 'Copy Public Intake Link'}</span>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="gap-2 px-4 text-xs"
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
      <Card className="overflow-visible py-0 ring-0" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12, background: 'rgba(255,255,255,0.02)', padding: '12px 16px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: ticketStatusFilter === filter.key ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.04)',
                  color: ticketStatusFilter === filter.key ? '#fb923c' : 'var(--text-secondary)',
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
                  fontFamily: 'Outfit, sans-serif',
                  background: ticketStatusFilter === filter.key ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.04)',
                  color: ticketStatusFilter === filter.key ? '#fb923c' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease',
                }}
              >
                {filter.label}
              </Button>
            )
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 240px', justifyContent: 'flex-end' }}>
          <NativeSelect
            size="sm"
            value={ticketCategoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            aria-label="Filter by category"
            className="w-auto text-xs"
          >
            <NativeSelectOption value="all">All Categories</NativeSelectOption>
            <NativeSelectOption value="feature_request">Feature Requests</NativeSelectOption>
            <NativeSelectOption value="bug_report">Bug Reports</NativeSelectOption>
            <NativeSelectOption value="inquiry">Client Inquiries</NativeSelectOption>
            <NativeSelectOption value="support">Support Tickets</NativeSelectOption>
          </NativeSelect>

          <div style={{ position: 'relative', flex: '1 1 160px', minWidth: 140, maxWidth: 220 }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', zIndex: 1, pointerEvents: 'none' }} />
            <Input
              type="text"
              placeholder="Search tickets..."
              value={ticketSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-7 pl-7 text-xs md:text-xs"
            />
          </div>
        </div>
      </Card>

      <SmoothFilterContainer filterKey={`${ticketStatusFilter}|${ticketCategoryFilter}|${ticketSearch}`}>
        {filteredTickets.length === 0 ? (
          <Card
            className="block gap-0 py-0 ring-0"
            style={{
              background: 'rgba(255,255,255,0.02)',
              border: '1px dashed rgba(255,255,255,0.1)',
              borderRadius: 14,
              padding: '48px 24px',
              textAlign: 'center',
              maxWidth: 540,
              margin: '32px auto',
            }}
          >
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              background: 'rgba(249, 115, 22, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Inbox size={26} color="#f97316" />
          </div>
          <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            No Intake Tickets Found
          </h4>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.5, margin: '0 0 20px' }}>
            Share your project&apos;s public intake form link with clients to receive feature requests, bug reports, and inquiries directly into this triage queue.
          </p>
          <Button
            type="button"
            onClick={onCopyIntakeLink}
            size="lg"
            className="gap-2 px-5 text-[13px] text-white hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #f97316, #ea580c)' }}
          >
            <Copy size={14} /> Copy Public Link
          </Button>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredTickets.map((t) => {
            const categoryColors: Record<string, { bg: string; text: string; label: string }> = {
              feature_request: { bg: 'rgba(168, 85, 247, 0.15)', text: '#c084fc', label: 'Feature Request' },
              bug_report:      { bg: 'rgba(239, 68, 68, 0.15)',   text: '#f87171', label: 'Bug Report' },
              inquiry:         { bg: 'rgba(56, 189, 248, 0.15)',  text: '#38bdf8', label: 'Client Inquiry' },
              support:         { bg: 'rgba(16, 185, 129, 0.15)',  text: '#34d399', label: 'Support' },
            };
            const cat = categoryColors[t.category] || categoryColors.feature_request;

            return (
              <Card
                key={t._id}
                className="py-0 ring-0"
                style={{
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: 14,
                  padding: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Badge variant="secondary" className="h-auto" style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 6, background: cat.bg, color: cat.text }}>
                      {cat.label}
                    </Badge>
                    <Badge variant="secondary" className="h-auto" style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '3px 8px',
                      borderRadius: 6,
                      background: t.priority === 'urgent' ? 'rgba(239, 68, 68, 0.2)' : t.priority === 'high' ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.06)',
                      color: t.priority === 'urgent' ? '#f87171' : t.priority === 'high' ? '#fb923c' : 'var(--text-secondary)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}>
                      {t.priority}
                    </Badge>
                    {t.status === 'pending_review' && (
                      <Badge variant="secondary" className="h-auto" style={{ fontSize: 11, fontWeight: 500, padding: '3px 8px', borderRadius: 6, background: 'rgba(249, 115, 22, 0.15)', color: '#fb923c' }}>
                        ⏳ Pending Review
                      </Badge>
                    )}
                    {t.status === 'accepted' && (
                      <Badge variant="secondary" className="h-auto" style={{ fontSize: 11, fontWeight: 500, padding: '3px 8px', borderRadius: 6, background: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>
                        ✓ Converted to Task
                      </Badge>
                    )}
                    {t.status === 'declined' && (
                      <Badge variant="secondary" className="h-auto" style={{ fontSize: 11, fontWeight: 500, padding: '3px 8px', borderRadius: 6, background: 'rgba(107, 114, 128, 0.2)', color: 'var(--text-muted)' }}>
                        ✕ Declined
                      </Badge>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {new Date(t.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <div>
                  <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                    {t.title}
                  </h4>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                    {t.description}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-muted)', paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
                    <User size={13} color="var(--accent-primary)" /> {t.clientName}
                  </span>
                  <a
                    href={`mailto:${t.clientEmail}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#38bdf8', textDecoration: 'none' }}
                  >
                    <Mail size={13} /> {t.clientEmail}
                  </a>
                  {t.company && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Building size={13} /> {t.company}
                    </span>
                  )}
                </div>

                {t.status === 'accepted' && t.convertedToTask && (
                  <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <CheckCircle2 size={15} color="#10b981" />
                      <span style={{ color: 'var(--text-primary)' }}>
                        Active Task: <strong>{typeof t.convertedToTask === 'object' ? t.convertedToTask.title : 'Kanban Task'}</strong>
                      </span>
                    </div>
                    {boardHref ? (
                      <Button
                        variant="outline"
                        size="xs"
                        className="text-[11px] text-emerald-400 hover:text-emerald-300"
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
                        className="text-[11px] text-emerald-400 hover:text-emerald-300"
                      >
                        <span>View on Board</span> <ArrowUpRight size={12} />
                      </Button>
                    )}
                  </div>
                )}

                {t.status === 'declined' && t.declineReason && (
                  <div style={{ background: 'rgba(239, 68, 68, 0.06)', border: '1px solid rgba(239, 68, 68, 0.15)', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>
                    <span style={{ color: '#f87171', fontWeight: 600 }}>Decline Reason:</span> {t.declineReason}
                  </div>
                )}

                {myRole === 'admin' && !isLocked && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
                    {t.status === 'pending_review' && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onDeclineTicket(t)}
                          className="px-3 text-xs text-muted-foreground"
                        >
                          Decline
                        </Button>
                        <Button
                          type="button"
                          onClick={() => onConvertTicket(t)}
                          className="px-4 text-xs text-white hover:opacity-90"
                          style={{ background: 'linear-gradient(135deg, #f97316, #ea580c)' }}
                        >
                          <Sparkles size={13} /> Accept & Convert to Task
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => onDeleteTicket(t)}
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
