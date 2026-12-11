'use client';
import { useState, FormEvent } from 'react';
import { meetingsApi, tasksApi, Meeting, User, getPersonalizedMeetLink } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { runOptimistic } from '@/lib/optimistic';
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

    await runOptimistic({
      snapshot: () => meeting,
      apply: () => onMeetingUpdated(updatedMeeting),
      commit: () => meetingsApi.update(meeting._id, { agenda: updatedAgenda }),
      rollback: (prevMeeting) => onMeetingUpdated(prevMeeting),
      onError: (err) => {
        console.error(err);
        toast('Failed to update agenda item', 'error');
      },
    });
  };

  const addAgendaItemToViewing = async () => {
    const rawInput = newAgendaItemTitle;
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    const updatedAgenda = [
      ...(meeting.agenda || []),
      { title: trimmed, completed: false },
    ];
    const updatedMeeting = { ...meeting, agenda: updatedAgenda };

    await runOptimistic({
      snapshot: () => ({ prevMeeting: meeting, prevInput: rawInput }),
      apply: () => {
        setNewAgendaItemTitle('');
        onMeetingUpdated(updatedMeeting);
      },
      commit: () => meetingsApi.update(meeting._id, { agenda: updatedAgenda }),
      rollback: (snap) => {
        onMeetingUpdated(snap.prevMeeting);
        setNewAgendaItemTitle(snap.prevInput);
      },
      onSuccess: () => {
        toast('Agenda item added', 'success');
      },
      onError: (err) => {
        console.error(err);
        toast('Failed to add agenda item', 'error');
      },
    });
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
    await runOptimistic({
      snapshot: () => meeting,
      apply: () => onMeetingUpdated({ ...meeting, status: newStatus as Meeting['status'] }),
      commit: () => meetingsApi.update(meeting._id, { status: newStatus }),
      rollback: (prevMeeting) => onMeetingUpdated(prevMeeting),
      onSuccess: (res) => {
        onMeetingUpdated(res.meeting);
        toast(`Meeting marked as ${newStatus}`, 'success');
      },
      onError: (err) => {
        console.error(err);
        toast('Failed to update meeting status', 'error');
      },
    });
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              {meeting.project && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                    color: 'var(--color-text-muted)',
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
                className="badge capitalize"
                style={{
                  background:
                    meeting.status === 'ongoing'
                      ? 'var(--color-primary-soft)'
                      : meeting.status === 'cancelled'
                      ? 'var(--color-danger-bg)'
                      : 'var(--color-neutral-soft)',
                  color:
                    meeting.status === 'ongoing'
                      ? 'var(--color-primary)'
                      : meeting.status === 'cancelled'
                      ? 'var(--color-danger-text)'
                      : 'var(--color-neutral-text)',
                }}
              >
                {meeting.status === 'ongoing' && (
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-success)' }} />
                )}
                {meeting.status}
              </span>
            </div>

            <div
              style={{
                fontSize: 12,
                color: 'var(--color-text-muted)',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {meeting.createdBy?.avatar ? (
                  <Avatar className="size-[1.2857rem] after:hidden">
                    <AvatarImage src={meeting.createdBy.avatar} alt={meeting.createdBy.name} />
                  </Avatar>
                ) : null}
                <span>Host: {meeting.createdBy?.name || 'Organizer'}</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button variant="outline" size="sm" onClick={() => onCopyLink(meeting)}>
              <Copy size={14} />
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
        <Separator className="bg-border" style={{ marginBottom: 16 }} />

        {/* Description */}
        {meeting.description && (
          <p
            style={{
              fontSize: 14,
              color: 'var(--color-text-muted)',
              lineHeight: 1.6,
              marginBottom: 16,
            }}
          >
            {meeting.description}
          </p>
        )}

        {/* Participants list */}
        {meeting.participants && meeting.participants.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Participants ({meeting.participants.length}):
            </span>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {meeting.participants.map((p, idx) => (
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
            </div>
          </div>
        )}

        {/* Live Agenda Checklist */}
        <div style={{ marginBottom: 24 }}>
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
                fontSize: 14,
                color: 'var(--color-text)',
                fontWeight: 600,
              }}
            >
              Meeting Agenda & Discussion Topics
            </span>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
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
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: item.completed
                    ? 'var(--color-bg)'
                    : 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s',
                }}
              >
                {item.completed ? (
                  <CheckCircle2 size={16} color="var(--color-success)" />
                ) : (
                  <Circle size={16} color="var(--color-text-muted)" />
                )}
                <span
                  style={{
                    fontSize: 14,
                    color: item.completed ? 'var(--color-text-muted)' : 'var(--color-text)',
                    textDecoration: item.completed ? 'line-through' : 'none',
                    flex: 1,
                  }}
                >
                  {item.title}
                </span>
              </div>
            ))}
          </div>

          {/* Add Topic Inline */}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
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
              background: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              boxShadow: 'none',
              marginBottom: 24,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Sparkles size={14} color="var(--color-primary)" />
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 500,
                  color: 'var(--color-text)',
                }}
              >
                Add Action Item to {meeting.project.name}
              </span>
            </div>
            <form
              onSubmit={handleCreateTaskFromMeeting}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <Input
                type="text"
                placeholder="e.g. Kumar to update auth cookies by tomorrow"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                className="flex-1 min-w-[14.2857rem]"
              />
              <Button type="submit" variant="outline" disabled={creatingTask}>
                {creatingTask ? 'Adding…' : '+ Create Task'}
              </Button>
            </form>
          </Card>
        )}

        {/* Modal Bottom Actions */}
        <Separator className="bg-border" />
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
                className="text-success-strong"
              >
                ✓ Mark as Completed
              </Button>
            )}
            {meeting.status !== 'cancelled' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleUpdateStatus('cancelled')}
                className="text-danger hover:bg-danger-soft hover:text-danger"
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
