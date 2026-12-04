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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}>
        <div>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, color: 'var(--text-primary)', margin: 0 }}>Project Video Syncs</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', marginTop: 4 }}>
            Schedule video calls, share instant rooms, and review agendas for this project.
          </p>
        </div>
        {!isLocked && (
          <Button onClick={onScheduleMeeting} size="lg" className="gap-2 px-5 text-[13px]">
            <Plus size={16} /> Schedule Sync
          </Button>
        )}
      </div>

      {loadingMeetings ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          {[1, 2].map((i) => (
            <Card key={i} className="border-border/80 bg-card/60 backdrop-blur-xl" style={{ height: 180, opacity: 0.5, animation: 'pulse 1.5s infinite' }} />
          ))}
        </div>
      ) : projectMeetings.length === 0 ? (
        <Card className="block gap-0 py-0 ring-0" style={{ padding: '60px 20px', textAlign: 'center', background: 'rgba(255,255,255,0.01)', border: '1px dashed rgba(255,255,255,0.08)', borderRadius: 16 }}>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(129, 140, 248, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Video size={22} color="var(--accent-primary)" />
          </div>
          <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', marginBottom: 6 }}>No meetings scheduled yet</h4>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, maxWidth: 360, margin: '0 auto 20px' }}>
            Keep everyone aligned on deliverables by setting up a quick standup or review call.
          </p>
          <Button onClick={onScheduleMeeting} size="lg" className="px-5 text-[13px]">
            Schedule First Sync
          </Button>
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 20 }}>
          {projectMeetings.map((m) => {
            const start = new Date(m.startTime);
            const end = new Date(m.endTime);
            const durMin = Math.round((end.getTime() - start.getTime()) / 60000);
            const isHost = m.createdBy?._id === currentUserId || myRole === 'admin';
            const isOngoing = m.status === 'ongoing';

            return (
              <Card
                key={m._id}
                className="gap-0 border border-border/80 bg-card/60 py-0 ring-0 backdrop-blur-xl"
                style={{
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative',
                  borderColor: isOngoing ? 'rgba(34, 197, 94, 0.4)' : undefined,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Badge
                      variant="secondary"
                      className="h-auto"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        color: isOngoing ? '#4ade80' : m.status === 'completed' ? 'var(--text-muted)' : '#818cf8',
                        background: isOngoing ? '#22c55e15' : 'rgba(255,255,255,0.04)',
                        padding: '3px 8px',
                        borderRadius: 6,
                      }}
                    >
                      ● {m.status}
                    </Badge>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{durMin}m duration</span>
                  </div>

                  <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 17, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                    {m.title}
                  </h4>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 12 }}>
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
                              border: '1.5px solid #0f111a',
                            }}
                          >
                            {p.avatar && <AvatarImage src={p.avatar} alt={p.name} />}
                            <AvatarFallback
                              className="text-[9px] font-semibold text-white"
                              style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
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
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600, display: 'block', marginBottom: 6 }}>
                        Agenda ({m.agenda.filter(a => a.completed).length}/{m.agenda.length})
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {m.agenda.slice(0, 3).map((a, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: a.completed ? 'var(--text-muted)' : 'var(--text-secondary)' }}>
                            <span style={{ color: a.completed ? '#4ade80' : 'var(--text-muted)' }}>•</span>
                            <span style={{ textDecoration: a.completed ? 'line-through' : 'none' }}>{a.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onCopyLink(m)}
                      style={{ color: copiedMeetingId === m._id ? '#4ade80' : 'var(--text-muted)' }}
                      title="Copy link"
                    >
                      {copiedMeetingId === m._id ? <Check size={14} /> : <Copy size={14} />}
                    </Button>
                    {isHost && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDeleteMeeting(m._id)}
                        className="text-muted-foreground hover:text-destructive"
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
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 14px',
                      background: isOngoing ? 'linear-gradient(135deg, #22c55e, #16a34a)' : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                      borderRadius: 8,
                      color: '#fff',
                      fontSize: 12,
                      fontWeight: 500,
                      textDecoration: 'none',
                      boxShadow: isOngoing ? '0 0 15px rgba(34, 197, 94, 0.4)' : '0 0 10px var(--accent-glow)',
                    }}
                  >
                    <Video size={13} /> Join Call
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
