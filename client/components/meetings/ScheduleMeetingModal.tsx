'use client';
import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  meetingsApi,
  projectsApi,
  Meeting,
  Project,
  User,
  generateTaskForgeRoomUrl,
} from '@/lib/api';
import { useToast } from '@/components/Toast';
import Modal from '@/components/Model';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Calendar, Clock, Sparkles, Trash2, Check } from 'lucide-react';

interface ScheduleMeetingModalProps {
  projects: Project[];
  currentUser: User | null;
  onClose: () => void;
  onCreated: (meeting: Meeting) => void;
}

function getDefaultLocalStartIso(): string {
  const nextStart = new Date(Date.now() + 15 * 60000);
  nextStart.setMinutes(Math.ceil(nextStart.getMinutes() / 5) * 5, 0, 0);
  return new Date(nextStart.getTime() - nextStart.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export default function ScheduleMeetingModal({
  projects,
  currentUser,
  onClose,
  onCreated,
}: ScheduleMeetingModalProps) {
  const router = useRouter();
  const toast = useToast();

  const [formTitle, setFormTitle] = useState('');
  const [formProject, setFormProject] = useState('');
  const [formStartTime, setFormStartTime] = useState(() => getDefaultLocalStartIso());
  const [formDurationMinutes, setFormDurationMinutes] = useState(30);
  const [formMeetLink, setFormMeetLink] = useState('');
  const [formAgenda, setFormAgenda] = useState<string[]>(['Review progress and blockers', 'Plan next steps']);
  const [formParticipants, setFormParticipants] = useState<string[]>([]);
  const [projectMembers, setProjectMembers] = useState<User[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!formProject) {
      meetingsApi
        .getTeammates()
        .then((res) => {
          if (!active) return;
          const mates = (res.teammates || []).filter(Boolean);
          setProjectMembers(mates);
          setFormParticipants(mates.map((u) => u._id));
        })
        .catch(console.error);
      return () => {
        active = false;
      };
    }

    projectsApi
      .get(formProject)
      .then((res) => {
        if (!active) return;
        const mems = (res.members || []).map((m) => m.user).filter(Boolean);
        setProjectMembers(mems);
        setFormParticipants(mems.map((u) => u._id));
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [formProject]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      router.push('/login');
      return;
    }
    if (!formTitle.trim()) {
      toast('Please enter a meeting title', 'error');
      return;
    }
    if (!formStartTime) {
      toast('Please select a start date and time', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const startDate = new Date(formStartTime);
      const endDate = new Date(startDate.getTime() + formDurationMinutes * 60000);
      const link = formMeetLink.trim() || generateTaskForgeRoomUrl(formTitle);

      const agendaItems = formAgenda
        .map((t) => t.trim())
        .filter(Boolean)
        .map((title) => ({ title, completed: false }));

      const res = await meetingsApi.create({
        title: formTitle.trim(),
        description: '',
        project: formProject || null,
        startTime: startDate.toISOString(),
        endTime: endDate.toISOString(),
        meetLink: link,
        participants: formParticipants,
        agenda: agendaItems,
      });

      if (res.success) {
        toast('Meeting scheduled successfully!', 'success');
        onCreated(res.meeting);
        onClose();
      }
    } catch (err: unknown) {
      console.error(err);
      toast('Failed to schedule meeting', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Schedule Video Meeting" onClose={onClose} width={540}>
      <form onSubmit={handleSubmit}>
        {/* Title */}
        <div style={{ marginBottom: 18 }}>
          <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-2">
            Meeting Topic / Title *
          </Label>
          <Input
            type="text"
            required
            placeholder="e.g. Sprint Kickoff & Roadmap Review"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
          />
        </div>

        {/* Project Picker */}
        <div style={{ marginBottom: 18 }}>
          <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-2">
            Linked Project (Optional)
          </Label>
          <NativeSelect
            value={formProject}
            onChange={(e) => setFormProject(e.target.value)}
            className="w-full"
          >
            <NativeSelectOption value="">None (Workspace General Meeting)</NativeSelectOption>
            {projects.map((p) => (
              <NativeSelectOption key={p._id} value={p._id}>
                {p.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        {/* Date/Time & Duration */}
        <div className="tf-grid-title-priority" style={{ gap: 14, marginBottom: 18 }}>
          <div>
            <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-2 gap-1.5">
              <Calendar size={13} color="var(--accent-primary)" />
              Start Date & Time *
            </Label>
            <Input
              type="datetime-local"
              required
              value={formStartTime}
              onChange={(e) => setFormStartTime(e.target.value)}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.();
                } catch {}
              }}
              style={{ colorScheme: 'dark', cursor: 'pointer' }}
            />
          </div>

          <div>
            <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-2 gap-1.5">
              <Clock size={13} color="var(--accent-primary)" />
              Duration
            </Label>
            <NativeSelect
              value={formDurationMinutes}
              onChange={(e) => setFormDurationMinutes(Number(e.target.value))}
              className="w-full"
            >
              <NativeSelectOption value={15}>15 mins</NativeSelectOption>
              <NativeSelectOption value={30}>30 mins</NativeSelectOption>
              <NativeSelectOption value={45}>45 mins</NativeSelectOption>
              <NativeSelectOption value={60}>1 hour</NativeSelectOption>
              <NativeSelectOption value={90}>1.5 hours</NativeSelectOption>
            </NativeSelect>
          </div>
        </div>

        {/* Video Call Link */}
        <div style={{ marginBottom: 18 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Video Call Link
            </Label>
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => setFormMeetLink(generateTaskForgeRoomUrl(formTitle))}
              className="h-auto px-0 text-[var(--accent-primary)]"
            >
              <Sparkles size={12} /> Auto-generate room (No login required)
            </Button>
          </div>
          <Input
            type="url"
            placeholder="Leave blank for instant WebRTC room (no login) or paste Google Meet link"
            value={formMeetLink}
            onChange={(e) => setFormMeetLink(e.target.value)}
          />
        </div>

        {/* Agenda Topics */}
        <div style={{ marginBottom: 18 }}>
          <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)] mb-2">
            Agenda Topics
          </Label>
          {formAgenda.map((item, idx) => (
            <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <Input
                type="text"
                placeholder={`Topic #${idx + 1}`}
                value={item}
                onChange={(e) => {
                  const updated = [...formAgenda];
                  updated[idx] = e.target.value;
                  setFormAgenda(updated);
                }}
              />
              {formAgenda.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove topic"
                  onClick={() => setFormAgenda(formAgenda.filter((_, i) => i !== idx))}
                  className="text-[var(--text-muted)]"
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </div>
          ))}
          <Button
            type="button"
            variant="link"
            size="xs"
            onClick={() => setFormAgenda([...formAgenda, ''])}
            className="mt-1 h-auto px-0 text-[var(--accent-primary)]"
          >
            + Add another topic
          </Button>
        </div>

        {/* Participants Picker */}
        {projectMembers.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Label className="text-xs font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                {formProject ? 'Project Teammates (Attendees)' : 'Invite Workspace Teammates'}
              </Label>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {formParticipants.length} selected
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                maxHeight: 120,
                overflowY: 'auto',
                padding: 8,
                background: 'rgba(255, 255, 255, 0.02)',
                borderRadius: 8,
                border: '1px solid rgba(255, 255, 255, 0.05)',
              }}
            >
              {projectMembers.map((m) => {
                const isSelected = formParticipants.includes(m._id);
                return (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    aria-pressed={isSelected}
                    key={m._id}
                    onClick={() => {
                      if (isSelected) {
                        setFormParticipants(formParticipants.filter((id) => id !== m._id));
                      } else {
                        setFormParticipants([...formParticipants, m._id]);
                      }
                    }}
                    className="gap-1.5 rounded-full px-2.5"
                    style={{
                      background: isSelected
                        ? 'rgba(129, 140, 248, 0.2)'
                        : 'rgba(255, 255, 255, 0.05)',
                      border: isSelected
                        ? '1px solid var(--accent-primary)'
                        : '1px solid rgba(255, 255, 255, 0.08)',
                      color: isSelected ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {m.avatar ? (
                      <Avatar className="size-4 after:hidden">
                        <AvatarImage src={m.avatar} alt={m.name} />
                      </Avatar>
                    ) : isSelected ? (
                      <Check size={12} color="var(--accent-primary)" />
                    ) : (
                      <Avatar className="size-4 after:hidden">
                        <AvatarFallback className="bg-white/10 text-[9px] text-inherit">
                          {m.name?.[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <span>{m.name}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 28 }}>
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? 'Scheduling…' : 'Schedule Meeting'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
