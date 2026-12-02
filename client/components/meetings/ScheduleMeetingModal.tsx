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
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontFamily: 'Outfit, sans-serif',
              letterSpacing: '0.06em',
              color: 'var(--text-secondary)',
              textTransform: 'uppercase',
              marginBottom: 8,
              fontWeight: 500,
            }}
          >
            Meeting Topic / Title *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Sprint Kickoff & Roadmap Review"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
          />
        </div>

        {/* Project Picker */}
        <div style={{ marginBottom: 18 }}>
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontFamily: 'Outfit, sans-serif',
              letterSpacing: '0.06em',
              color: 'var(--text-secondary)',
              textTransform: 'uppercase',
              marginBottom: 8,
              fontWeight: 500,
            }}
          >
            Linked Project (Optional)
          </label>
          <select
            value={formProject}
            onChange={(e) => setFormProject(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 8,
              color: 'var(--text-primary)',
              fontSize: 14,
              fontFamily: 'Outfit, sans-serif',
            }}
          >
            <option value="">None (Workspace General Meeting)</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Date/Time & Duration */}
        <div className="tf-grid-title-priority" style={{ gap: 14, marginBottom: 18 }}>
          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
                textTransform: 'uppercase',
                marginBottom: 8,
                fontWeight: 500,
              }}
            >
              <Calendar size={13} color="var(--accent-primary)" />
              Start Date & Time *
            </label>
            <input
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
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
                textTransform: 'uppercase',
                marginBottom: 8,
                fontWeight: 500,
              }}
            >
              <Clock size={13} color="var(--accent-primary)" />
              Duration
            </label>
            <select
              value={formDurationMinutes}
              onChange={(e) => setFormDurationMinutes(Number(e.target.value))}
              style={{
                width: '100%',
                padding: '10px 14px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: 8,
                color: 'var(--text-primary)',
                fontSize: 14,
                fontFamily: 'Outfit, sans-serif',
              }}
            >
              <option value={15}>15 mins</option>
              <option value={30}>30 mins</option>
              <option value={45}>45 mins</option>
              <option value={60}>1 hour</option>
              <option value={90}>1.5 hours</option>
            </select>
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
            <label
              style={{
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
                textTransform: 'uppercase',
                fontWeight: 500,
              }}
            >
              Video Call Link
            </label>
            <button
              type="button"
              onClick={() => setFormMeetLink(generateTaskForgeRoomUrl(formTitle))}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-primary)',
                fontSize: 12,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Sparkles size={12} /> Auto-generate room (No login required)
            </button>
          </div>
          <input
            type="url"
            placeholder="Leave blank for instant WebRTC room (no login) or paste Google Meet link"
            value={formMeetLink}
            onChange={(e) => setFormMeetLink(e.target.value)}
          />
        </div>

        {/* Agenda Topics */}
        <div style={{ marginBottom: 18 }}>
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontFamily: 'Outfit, sans-serif',
              letterSpacing: '0.06em',
              color: 'var(--text-secondary)',
              textTransform: 'uppercase',
              marginBottom: 8,
              fontWeight: 500,
            }}
          >
            Agenda Topics
          </label>
          {formAgenda.map((item, idx) => (
            <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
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
                <button
                  type="button"
                  onClick={() => setFormAgenda(formAgenda.filter((_, i) => i !== idx))}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 8,
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setFormAgenda([...formAgenda, ''])}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-primary)',
              fontSize: 12,
              cursor: 'pointer',
              padding: 0,
              marginTop: 4,
            }}
          >
            + Add another topic
          </button>
        </div>

        {/* Participants Picker */}
        {projectMembers.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <label
                style={{
                  fontSize: 12,
                  fontFamily: 'Outfit, sans-serif',
                  letterSpacing: '0.06em',
                  color: 'var(--text-secondary)',
                  textTransform: 'uppercase',
                  fontWeight: 500,
                }}
              >
                {formProject ? 'Project Teammates (Attendees)' : 'Invite Workspace Teammates'}
              </label>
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
                  <button
                    type="button"
                    key={m._id}
                    onClick={() => {
                      if (isSelected) {
                        setFormParticipants(formParticipants.filter((id) => id !== m._id));
                      } else {
                        setFormParticipants([...formParticipants, m._id]);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontSize: 12,
                      background: isSelected
                        ? 'rgba(129, 140, 248, 0.2)'
                        : 'rgba(255, 255, 255, 0.05)',
                      border: isSelected
                        ? '1px solid var(--accent-primary)'
                        : '1px solid rgba(255, 255, 255, 0.08)',
                      color: isSelected ? 'var(--text-primary)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {m.avatar ? (
                      <img src={m.avatar} alt={m.name} style={{ width: 16, height: 16, borderRadius: '50%', objectFit: 'cover' }} />
                    ) : isSelected ? (
                      <Check size={12} color="var(--accent-primary)" />
                    ) : (
                      <div style={{ width: 16, height: 16, borderRadius: '50%', background: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9 }}>
                        {m.name?.[0]?.toUpperCase()}
                      </div>
                    )}
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 28 }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            style={{ padding: '10px 18px' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
            style={{ padding: '10px 24px' }}
          >
            {submitting ? 'Scheduling…' : 'Schedule Meeting'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
