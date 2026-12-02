'use client';
import { Calendar, Clock, Video, Trash2, Copy, Check, CheckSquare } from 'lucide-react';
import { Meeting, getPersonalizedMeetLink } from '@/lib/api';

interface MeetingCardProps {
  meeting: Meeting;
  currentUserId?: string;
  currentUserName?: string;
  currentUserAvatar?: string | null;
  copiedId: string | null;
  onView: (meeting: Meeting) => void;
  onCopyLink: (meeting: Meeting, e?: React.MouseEvent) => void;
  onDelete: (id: string, e?: React.MouseEvent) => void;
}

export default function MeetingCard({
  meeting: m,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  copiedId,
  onView,
  onCopyLink,
  onDelete,
}: MeetingCardProps) {
  const start = new Date(m.startTime);
  const end = new Date(m.endTime);
  const durationMin = Math.round((end.getTime() - start.getTime()) / 60000);
  const completedAgenda = (m.agenda || []).filter((a) => a.completed).length;
  const totalAgenda = m.agenda?.length || 0;
  const isHost = currentUserId === m.createdBy?._id;

  const statusColor =
    m.status === 'ongoing'
      ? '#22c55e'
      : m.status === 'completed'
      ? 'var(--text-muted)'
      : m.status === 'cancelled'
      ? '#ef4444'
      : '#818cf8';

  return (
    <div
      className="glass-panel"
      style={{
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'all 0.25s',
        position: 'relative',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.12)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.05)';
        e.currentTarget.style.transform = 'none';
      }}
    >
      <div>
        {/* Top Row: Project badge & Status */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          {m.project ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 500,
                color: 'var(--text-secondary)',
                background: 'rgba(255,255,255,0.03)',
                padding: '3px 8px',
                borderRadius: 6,
                border: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: m.project.color || 'var(--accent-primary)',
                }}
              />
              {m.project.name}
            </span>
          ) : (
            <span
              style={{
                fontSize: 12,
                color: 'var(--text-muted)',
                background: 'rgba(255,255,255,0.02)',
                padding: '3px 8px',
                borderRadius: 6,
              }}
            >
              Workspace Sync
            </span>
          )}

          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: statusColor,
              background: `${statusColor}15`,
              padding: '3px 8px',
              borderRadius: 6,
              border: `1px solid ${statusColor}30`,
            }}
          >
            {m.status}
          </span>
        </div>

        {/* Title */}
        <h3
          onClick={() => onView(m)}
          style={{
            fontFamily: 'Fraunces, serif',
            fontSize: 18,
            fontWeight: 500,
            color: 'var(--text-primary)',
            margin: '0 0 8px 0',
            cursor: 'pointer',
            lineHeight: 1.3,
          }}
        >
          {m.title}
        </h3>

        {/* Time & Duration */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            color: 'var(--text-muted)',
            fontSize: 12,
            fontFamily: 'Outfit, sans-serif',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Calendar size={13} />
            <span>
              {start.toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                weekday: 'short',
              })}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Clock size={13} />
            <span>
              {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({durationMin}m)
            </span>
          </div>
        </div>

        {/* Description excerpt */}
        {m.description && (
          <p
            style={{
              fontSize: 13,
              color: 'var(--text-secondary)',
              margin: '0 0 16px 0',
              lineHeight: 1.5,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {m.description}
          </p>
        )}

        {/* Agenda Progress Pill */}
        {totalAgenda > 0 && (
          <div
            onClick={() => onView(m)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.05)',
              fontSize: 12,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              marginBottom: 16,
            }}
          >
            <CheckSquare size={13} color="var(--accent-primary)" />
            <span>
              {completedAgenda}/{totalAgenda} agenda items completed
            </span>
          </div>
        )}
      </div>

      {/* Bottom Row: Attendees & Action buttons */}
      <div
        style={{
          paddingTop: 14,
          borderTop: '1px solid rgba(255, 255, 255, 0.05)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: 8,
        }}
      >
        {/* Attendees avatars */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {(m.participants || []).slice(0, 4).map((p, idx) => (
            <div
              key={p._id || idx}
              title={p.name}
              style={{
                width: 26,
                height: 26,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 600,
                marginLeft: idx > 0 ? -6 : 0,
                border: '2px solid #0f111a',
                overflow: 'hidden',
              }}
            >
              {p.avatar ? (
                <img src={p.avatar} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                p.name?.[0]?.toUpperCase()
              )}
            </div>
          ))}
          {(m.participants?.length || 0) > 4 && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>
              +{(m.participants?.length || 0) - 4}
            </span>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={(e) => onCopyLink(m, e)}
            title="Copy meeting link"
            style={{
              background: 'none',
              border: 'none',
              color: copiedId === m._id ? '#4ade80' : 'var(--text-muted)',
              cursor: 'pointer',
              padding: 6,
              borderRadius: 6,
            }}
          >
            {copiedId === m._id ? <Check size={14} /> : <Copy size={14} />}
          </button>

          {isHost && (
            <button
              onClick={(e) => onDelete(m._id, e)}
              title="Delete meeting"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 6,
                borderRadius: 6,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
            >
              <Trash2 size={14} />
            </button>
          )}

          <a
            href={getPersonalizedMeetLink(m.meetLink, currentUserName, currentUserAvatar)}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              background:
                m.status === 'ongoing'
                  ? 'linear-gradient(135deg, #22c55e, #16a34a)'
                  : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              borderRadius: 8,
              color: '#fff',
              fontSize: 12,
              fontWeight: 500,
              textDecoration: 'none',
              boxShadow:
                m.status === 'ongoing'
                  ? '0 0 15px rgba(34, 197, 94, 0.4)'
                  : '0 0 12px var(--accent-glow)',
            }}
          >
            <Video size={13} />
            Join
          </a>
        </div>
      </div>
    </div>
  );
}
