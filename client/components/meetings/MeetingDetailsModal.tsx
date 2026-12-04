'use client';
import { useState, FormEvent } from 'react';
import { meetingsApi, tasksApi, Meeting, User, getPersonalizedMeetLink } from '@/lib/api';
import { useToast } from '@/components/Toast';
import Modal from '@/components/Model';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Video,
  CheckCircle2,
  Circle,
  ExternalLink,
  Copy,
  Sparkles,
} from 'lucide-react';

interface MeetingDetailsModalProps {
  meeting: Meeting;
  currentUser: User | null;
  onClose: () => void;
  onCopyLink: (meeting: Meeting) => void;
  onMeetingUpdated: (updated: Meeting) => void;
}

export default function MeetingDetailsModal({
  meeting,
  currentUser,
  onClose,
  onCopyLink,
  onMeetingUpdated,
}: MeetingDetailsModalProps) {
  const toast = useToast();
  const [newAgendaItemTitle, setNewAgendaItemTitle] = useState('');
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  const toggleAgendaItem = async (index: number) => {
    const updatedAgenda = [...(meeting.agenda || [])];
    updatedAgenda[index] = {
      ...updatedAgenda[index],
      completed: !updatedAgenda[index].completed,
    };
    const updatedMeeting = { ...meeting, agenda: updatedAgenda };
    onMeetingUpdated(updatedMeeting);

    try {
      await meetingsApi.update(meeting._id, { agenda: updatedAgenda });
    } catch (err: unknown) {
      console.error(err);
      toast('Failed to update agenda item', 'error');
    }
  };

  const addAgendaItemToViewing = async () => {
    if (!newAgendaItemTitle.trim()) return;
    const updatedAgenda = [
      ...(meeting.agenda || []),
      { title: newAgendaItemTitle.trim(), completed: false },
    ];
    setNewAgendaItemTitle('');

    const updatedMeeting = { ...meeting, agenda: updatedAgenda };
    onMeetingUpdated(updatedMeeting);

    try {
      await meetingsApi.update(meeting._id, { agenda: updatedAgenda });
      toast('Agenda item added', 'success');
    } catch (err: unknown) {
      console.error(err);
      toast('Failed to add agenda item', 'error');
    }
  };

  const handleCreateTaskFromMeeting = async (e: FormEvent) => {
    e.preventDefault();
    if (!meeting.project?._id) {
      toast('This meeting is not linked to a project. Cannot create task.', 'error');
      return;
    }
    if (!quickTaskTitle.trim()) {
      toast('Please enter an action item / task title', 'error');
      return;
    }

    try {
      setCreatingTask(true);
      await tasksApi.create(meeting.project._id, {
        title: quickTaskTitle.trim(),
        description: `Action item from meeting "${meeting.title}" on ${new Date(meeting.startTime).toLocaleDateString('en-IN')}`,
        priority: 'high',
      });
      toast(`Task "${quickTaskTitle.trim()}" created in project!`, 'success');
      setQuickTaskTitle('');
    } catch (err: unknown) {
      console.error(err);
      toast('Failed to create task from meeting', 'error');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleUpdateStatus = async (newStatus: string) => {
    try {
      const res = await meetingsApi.update(meeting._id, { status: newStatus });
      onMeetingUpdated(res.meeting);
      toast(`Meeting marked as ${newStatus}`, 'success');
    } catch (err: unknown) {
      console.error(err);
      toast('Failed to update meeting status', 'error');
    }
  };

  return (
    <Modal title={meeting.title} onClose={onClose} width={640}>
      <div>
        {/* Meta bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: 16,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              {meeting.project && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: meeting.project.color || 'var(--accent-primary)',
                    }}
                  />
                  {meeting.project.name}
                </span>
              )}

              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  color:
                    meeting.status === 'ongoing'
                      ? '#22c55e'
                      : meeting.status === 'completed'
                      ? 'var(--text-muted)'
                      : '#818cf8',
                }}
              >
                ● {meeting.status}
              </span>
            </div>

            <div
              style={{
                fontSize: 13,
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <span>
                {new Date(meeting.startTime).toLocaleString('en-IN', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span>•</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {meeting.createdBy?.avatar ? (
                  <Avatar className="size-[18px] after:hidden">
                    <AvatarImage src={meeting.createdBy.avatar} alt={meeting.createdBy.name} />
                  </Avatar>
                ) : null}
                <span>Host: {meeting.createdBy?.name || 'Organizer'}</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button variant="outline" size="sm" onClick={() => onCopyLink(meeting)}>
              <Copy size={13} />
              Copy Link
            </Button>

            <Button
              render={
                <a
                  href={getPersonalizedMeetLink(meeting.meetLink, currentUser?.name, currentUser?.avatar)}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <Video size={14} />
              Join Call
              <ExternalLink size={12} />
            </Button>
          </div>
        </div>
        <Separator className="bg-white/[0.06]" style={{ marginBottom: 20 }} />

        {/* Description */}
        {meeting.description && (
          <p
            style={{
              fontSize: 14,
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              marginBottom: 16,
            }}
          >
            {meeting.description}
          </p>
        )}

        {/* Participants list */}
        {meeting.participants && meeting.participants.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
              Participants ({meeting.participants.length}):
            </span>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {meeting.participants.map((p, idx) => (
                <Avatar
                  key={p._id || idx}
                  title={p.name}
                  className="size-[26px] overflow-hidden after:hidden"
                  style={{
                    marginLeft: idx > 0 ? -6 : 0,
                    border: '2px solid #0f111a',
                  }}
                >
                  {p.avatar && <AvatarImage src={p.avatar} alt={p.name} />}
                  <AvatarFallback
                    className="text-[11px] font-semibold text-white"
                    style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                  >
                    {p.name?.[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
          </div>
        )}

        {/* Live Agenda Checklist */}
        <div style={{ marginBottom: 28 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
                textTransform: 'uppercase',
                fontWeight: 600,
              }}
            >
              Meeting Agenda & Discussion Topics
            </span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Click to check off discussed items
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(meeting.agenda || []).map((item, idx) => (
              <div
                key={item._id || idx}
                onClick={() => toggleAgendaItem(idx)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: item.completed
                    ? 'rgba(34, 197, 94, 0.05)'
                    : 'rgba(255, 255, 255, 0.02)',
                  border: item.completed
                    ? '1px solid rgba(34, 197, 94, 0.2)'
                    : '1px solid rgba(255, 255, 255, 0.05)',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {item.completed ? (
                  <CheckCircle2 size={16} color="#4ade80" />
                ) : (
                  <Circle size={16} color="var(--text-muted)" />
                )}
                <span
                  style={{
                    fontSize: 14,
                    color: item.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: item.completed ? 'line-through' : 'none',
                    fontFamily: 'Outfit, sans-serif',
                    flex: 1,
                  }}
                >
                  {item.title}
                </span>
              </div>
            ))}
          </div>

          {/* Add Topic Inline */}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <Input
              type="text"
              placeholder="Add a new agenda topic…"
              value={newAgendaItemTitle}
              onChange={(e) => setNewAgendaItemTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addAgendaItemToViewing();
                }
              }}
              className="flex-1"
            />
            <Button type="button" variant="outline" onClick={addAgendaItemToViewing}>
              Add Topic
            </Button>
          </div>
        </div>

        {/* Quick Action Item -> Project Task Converter */}
        {meeting.project?._id && (
          <Card
            className="gap-0 ring-0"
            style={{
              padding: 16,
              borderRadius: 12,
              background: 'rgba(129, 140, 248, 0.04)',
              border: '1px solid rgba(129, 140, 248, 0.15)',
              marginBottom: 20,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Sparkles size={14} color="var(--accent-primary)" />
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  color: 'var(--text-primary)',
                  fontFamily: 'Outfit, sans-serif',
                }}
              >
                Add Action Item to {meeting.project.name}
              </span>
            </div>
            <form
              onSubmit={handleCreateTaskFromMeeting}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
            >
              <Input
                type="text"
                placeholder="e.g. Kumar to update auth cookies by tomorrow"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                className="flex-1 min-w-[200px]"
              />
              <Button type="submit" disabled={creatingTask}>
                {creatingTask ? 'Adding…' : '+ Create Task'}
              </Button>
            </form>
          </Card>
        )}

        {/* Modal Bottom Actions */}
        <Separator className="bg-white/[0.06]" />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 16,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            {meeting.status !== 'completed' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleUpdateStatus('completed')}
                className="border-green-500/20 bg-green-500/10 text-green-400 hover:bg-green-500/20 hover:text-green-400 dark:border-green-500/20 dark:bg-green-500/10 dark:hover:bg-green-500/20"
              >
                ✓ Mark as Completed
              </Button>
            )}
            {meeting.status !== 'cancelled' && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => handleUpdateStatus('cancelled')}
              >
                Cancel Meeting
              </Button>
            )}
          </div>

          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
