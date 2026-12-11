'use client';
import { Meeting, getPersonalizedMeetLink } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Plus, Video, Calendar, Clock, Copy, Check, Trash2 } from 'lucide-react';

interface MeetingsTabProps {
  projectMeetings: Meeting[];
  loadingMeetings: boolean;
  isLocked: boolean;
  myRole: 'admin' | 'member';
  currentUserId?: string;
  currentUserName?: string;
  currentUserAvatar?: string | null;
  copiedMeetingId: string | null;
  onScheduleMeeting: () => void;
  onCopyLink: (meeting: Meeting) => void;
  onDeleteMeeting: (meetingId: string) => void;
}

export default function MeetingsTab({
  projectMeetings,
  loadingMeetings,
  isLocked,
  myRole,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  copiedMeetingId,
  onScheduleMeeting,
  onCopyLink,
  onDeleteMeeting,
}: MeetingsTabProps) {
  return (
    <div style={{ maxWidth: 1000, ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}) }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>Project Video Syncs</h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 4 }}>
            Schedule video calls, share instant rooms, and review agendas for this project.
          </p>
        </div>
        {!isLocked && (
          <Button onClick={onScheduleMeeting} className="gap-2">
            <Plus size={16} /> Schedule Sync
          </Button>
        )}
      </div>

      {loadingMeetings ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          {[1, 2].map((i) => (
            <Card key={i} className="skeleton" style={{ height: 180 }} />
          ))}
        </div>
      ) : projectMeetings.length === 0 ? (
        <Card className="block gap-0 py-0 ring-0" style={{ padding: '48px 24px', textAlign: 'center', background: 'var(--color-surface)', border: '1px dashed var(--color-border)', borderRadius: 12 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'var(--color-primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Video size={24} color="var(--color-primary)" />
          </div>
          <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginBottom: 8 }}>No meetings scheduled yet</h4>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 14, maxWidth: 360, margin: '0 auto 24px' }}>
            Keep everyone aligned on deliverables by setting up a quick standup or review call.
          </p>
          <Button onClick={onScheduleMeeting} variant="outline">
            Schedule First Sync
          </Button>
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          {projectMeetings.map((m) => {
            const start = new Date(m.startTime);
            const end = new Date(m.endTime);
            const durMin = Math.round((end.getTime() - start.getTime()) / 60000);
            const isHost = m.createdBy?._id === currentUserId || myRole === 'admin';
            const isOngoing = m.status === 'ongoing';

            return (
              <Card
                key={m._id}
                className="gap-0 border border-border py-0 ring-0"
                style={{
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative',
                  borderColor: isOngoing ? 'var(--color-primary)' : undefined,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Badge
                      variant="secondary"
                      className="h-auto capitalize"
                      style={{
                        color: isOngoing ? 'var(--color-primary)' : m.status === 'completed' ? 'var(--color-neutral-text)' : 'var(--color-primary)',
                        background: isOngoing ? 'var(--color-primary-soft)' : m.status === 'completed' ? 'var(--color-neutral-soft)' : 'var(--color-primary-soft)',
                      }}
                    >
                      <span style={{ color: isOngoing ? 'var(--color-success)' : 'inherit' }}>●</span> {m.status}
                    </Badge>
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{durMin}m duration</span>
                  </div>

                  <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px 0' }}>
                    {m.title}
                  </h4>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--color-text-muted)', fontSize: 12 }}>
                      <Calendar size={13} />
                      <span>{start.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', weekday: 'short' })}</span>
                      <span>•</span>
                      <Clock size={13} />
                      <span>{start.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {m.participants && m.participants.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        {m.participants.slice(0, 3).map((p, idx) => (
                          <Avatar
                            key={p._id || idx}
                            title={p.name}
                            className="size-5 overflow-hidden"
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
                      </div>
                    )}
                  </div>

                  {m.agenda && m.agenda.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <span style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 500, display: 'block', marginBottom: 8 }}>
                        Agenda ({m.agenda.filter(a => a.completed).length}/{m.agenda.length})
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {m.agenda.slice(0, 3).map((a, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: a.completed ? 'var(--color-text-muted)' : 'var(--color-text)' }}>
                            <span style={{ color: a.completed ? 'var(--color-success)' : 'var(--color-text-muted)' }}>•</span>
                            <span style={{ textDecoration: a.completed ? 'line-through' : 'none' }}>{a.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ paddingTop: 12, borderTop: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onCopyLink(m)}
                      style={{ color: copiedMeetingId === m._id ? 'var(--color-success)' : 'var(--color-text-muted)' }}
                      title="Copy link"
                    >
                      {copiedMeetingId === m._id ? <Check size={14} /> : <Copy size={14} />}
                    </Button>
                    {isHost && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDeleteMeeting(m._id)}
                        className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
                        title="Cancel meeting"
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>

                  <a
                    href={getPersonalizedMeetLink(m.meetLink, currentUserName, currentUserAvatar)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={isOngoing ? 'btn-primary' : 'btn-secondary'}
                    style={{ height: 32, padding: '0 12px', fontSize: 12, textDecoration: 'none' }}
                  >
                    <Video size={14} /> Join Call
                  </a>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
