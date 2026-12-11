'use client';
import { Calendar, Clock, Video, Trash2, Copy, Check, CheckSquare } from 'lucide-react';
import { Meeting, getPersonalizedMeetLink } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';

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

  const statusStyle =
    m.status === 'ongoing'
      ? { bg: 'var(--color-primary-soft)', text: 'var(--color-primary)' }
      : m.status === 'completed'
      ? { bg: 'var(--color-neutral-soft)', text: 'var(--color-neutral-text)' }
      : m.status === 'cancelled'
      ? { bg: 'var(--color-danger-bg)', text: 'var(--color-danger-text)' }
      : { bg: 'var(--color-neutral-soft)', text: 'var(--color-neutral-text)' };

  return (
    <Card
      className="glass-panel gap-0"
      style={{
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'border-color 0.15s',
        position: 'relative',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-border-strong)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-border)';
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
            <Badge
              className="h-auto"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--color-neutral-text)',
                background: 'var(--color-neutral-soft)',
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
            </Badge>
          ) : (
            <Badge
              className="h-auto"
              style={{
                color: 'var(--color-neutral-text)',
                background: 'var(--color-neutral-soft)',
              }}
            >
              Workspace Sync
            </Badge>
          )}

          <Badge
            className="h-auto capitalize"
            style={{
              color: statusStyle.text,
              background: statusStyle.bg,
            }}
          >
            {m.status === 'ongoing' && (
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-success)' }} />
            )}
            {m.status}
          </Badge>
        </div>

        {/* Title */}
        <h3
          onClick={() => onView(m)}
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: 'var(--color-text)',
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
            color: 'var(--color-text-muted)',
            fontSize: 12,
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={13} />
            <span>
              {start.toLocaleDateString('en-IN', {
                month: 'short',
                day: 'numeric',
                weekday: 'short',
              })}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Clock size={13} />
            <span>
              {start.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} ({durationMin}m)
            </span>
          </div>
        </div>

        {/* Description excerpt */}
        {m.description && (
          <p
            style={{
              fontSize: 14,
              color: 'var(--color-text-muted)',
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
              gap: 8,
              padding: '4px 12px',
              borderRadius: 8,
              background: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              fontSize: 12,
              color: 'var(--color-text-muted)',
              cursor: 'pointer',
              marginBottom: 16,
            }}
          >
            <CheckSquare size={14} color="var(--color-primary)" />
            <span>
              {completedAgenda}/{totalAgenda} agenda items completed
            </span>
          </div>
        )}
      </div>

      {/* Bottom Row: Attendees & Action buttons */}
      <Separator className="bg-border" style={{ marginTop: 8 }} />
      <div
        style={{
          paddingTop: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {/* Attendees avatars */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {(m.participants || []).slice(0, 4).map((p, idx) => (
            <Avatar
              key={p._id || idx}
              title={p.name}
              className="size-[1.8571rem] overflow-hidden after:hidden"
              style={{
                marginLeft: idx > 0 ? -6 : 0,
                border: '2px solid var(--color-surface)',
              }}
            >
              {p.avatar && <AvatarImage src={p.avatar} alt={p.name} />}
              <AvatarFallback
                className="bg-brand text-[0.8571rem] font-semibold text-white"
              >
                {p.name?.[0]?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
          ))}
          {(m.participants?.length || 0) > 4 && (
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)', marginLeft: 8 }}>
              +{(m.participants?.length || 0) - 4}
            </span>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(e) => onCopyLink(m, e)}
            title="Copy meeting link"
            aria-label="Copy meeting link"
            className={copiedId === m._id ? 'text-success' : 'text-muted-foreground'}
          >
            {copiedId === m._id ? <Check size={14} /> : <Copy size={14} />}
          </Button>

          {isHost && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={(e) => onDelete(m._id, e)}
              title="Delete meeting"
              aria-label="Delete meeting"
              className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 size={14} />
            </Button>
          )}

          {/* Outline: on the Meetings page the live meeting's hero "Join" is the single primary action */}
          <Button
            size="sm"
            variant="outline"
            render={
              <a
                href={getPersonalizedMeetLink(m.meetLink, currentUserName, currentUserAvatar)}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            className="gap-1.5"
          >
            <Video size={14} />
            Join
          </Button>
        </div>
      </div>
    </Card>
  );
}
