'use client';
import Link from 'next/link';
import { IntakeTicket } from '@/lib/api';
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
              <span style={{ background: 'rgba(249, 115, 22, 0.2)', color: '#fb923c', fontSize: 12, padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>
                {pendingTicketsCount} pending
              </span>
            )}
          </h3>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
            External clients and stakeholders can submit feature requests, bug reports, and inquiries directly into this queue.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onCopyIntakeLink}
            className="btn-ghost"
            style={{ padding: '8px 16px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8, border: '1px solid rgba(255,255,255,0.1)' }}
          >
            {copiedIntakeLink ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            <span>{copiedIntakeLink ? 'Link Copied!' : 'Copy Public Intake Link'}</span>
          </button>
          <a
            href={`/intake/${projectId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost"
            style={{ padding: '8px 16px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
          >
            <ExternalLink size={14} />
            <span>Open Public Portal</span>
          </a>
        </div>
      </div>

      {/* Sub-bar: Status and Category Filters */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12, background: 'rgba(255,255,255,0.02)', padding: '12px 16px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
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
              <button
                key={filter.key}
                type="button"
                onClick={() => onStatusFilterChange(filter.key)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 500,
                  border: 'none',
                  cursor: 'pointer',
                  background: ticketStatusFilter === filter.key ? 'rgba(249, 115, 22, 0.2)' : 'rgba(255,255,255,0.04)',
                  color: ticketStatusFilter === filter.key ? '#fb923c' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease',
                }}
              >
                {filter.label}
              </button>
            )
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 240px', justifyContent: 'flex-end' }}>
          <select
            value={ticketCategoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 8,
              padding: '6px 10px',
              color: 'var(--text-primary)',
              fontSize: 12,
              fontFamily: 'Outfit, sans-serif',
              outline: 'none',
              width: 'auto',
            }}
          >
            <option value="all">All Categories</option>
            <option value="feature_request">Feature Requests</option>
            <option value="bug_report">Bug Reports</option>
            <option value="inquiry">Client Inquiries</option>
            <option value="support">Support Tickets</option>
          </select>

          <div style={{ position: 'relative', flex: '1 1 160px', minWidth: 140, maxWidth: 220 }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search tickets..."
              value={ticketSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{
                padding: '6px 12px 6px 28px',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 8,
                color: 'var(--text-primary)',
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                outline: 'none',
                width: '100%',
              }}
            />
          </div>
        </div>
      </div>

      <SmoothFilterContainer filterKey={`${ticketStatusFilter}|${ticketCategoryFilter}|${ticketSearch}`}>
        {filteredTickets.length === 0 ? (
          <div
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
          <button
            type="button"
            onClick={onCopyIntakeLink}
            className="btn-primary"
            style={{ padding: '10px 20px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8, background: 'linear-gradient(135deg, #f97316, #ea580c)' }}
          >
            <Copy size={14} /> Copy Public Link
          </button>
        </div>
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
              <div
                key={t._id}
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
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 6, background: cat.bg, color: cat.text }}>
                      {cat.label}
                    </span>
                    <span style={{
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
                    </span>
                    {t.status === 'pending_review' && (
                      <span style={{ fontSize: 11, fontWeight: 500, padding: '3px 8px', borderRadius: 6, background: 'rgba(249, 115, 22, 0.15)', color: '#fb923c' }}>
                        ⏳ Pending Review
                      </span>
                    )}
                    {t.status === 'accepted' && (
                      <span style={{ fontSize: 11, fontWeight: 500, padding: '3px 8px', borderRadius: 6, background: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>
                        ✓ Converted to Task
                      </span>
                    )}
                    {t.status === 'declined' && (
                      <span style={{ fontSize: 11, fontWeight: 500, padding: '3px 8px', borderRadius: 6, background: 'rgba(107, 114, 128, 0.2)', color: 'var(--text-muted)' }}>
                        ✕ Declined
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {new Date(t.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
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
                      <Link
                        href={boardHref}
                        className="btn-ghost"
                        style={{ textDecoration: 'none', padding: '4px 10px', fontSize: 11, color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <span>View on Board</span> <ArrowUpRight size={12} />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={onViewBoard}
                        className="btn-ghost"
                        style={{ padding: '4px 10px', fontSize: 11, color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <span>View on Board</span> <ArrowUpRight size={12} />
                      </button>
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
                        <button
                          type="button"
                          onClick={() => onDeclineTicket(t)}
                          className="btn-ghost"
                          style={{ padding: '6px 12px', fontSize: 12, color: 'var(--text-secondary)' }}
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => onConvertTicket(t)}
                          className="btn-primary"
                          style={{ padding: '6px 16px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'linear-gradient(135deg, #f97316, #ea580c)' }}
                        >
                          <Sparkles size={13} /> Accept & Convert to Task
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTicket(t)}
                      className="btn-ghost"
                      style={{ padding: '6px 10px', color: '#ef4444' }}
                      title="Delete ticket"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </SmoothFilterContainer>
    </div>
  );
}
