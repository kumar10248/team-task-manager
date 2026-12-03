'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import {
  meetingsApi,
  projectsApi,
  Meeting,
  Project,
  getPersonalizedMeetLink,
  generateTaskForgeRoomUrl,
} from '@/lib/api';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import ConfirmModal from '@/components/ConfirmModal';
import MeetingCard from '@/components/meetings/MeetingCard';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import {
  Video,
  Plus,
  Clock,
  Users,
  ExternalLink,
  Search,
  Sparkles,
  Radio,
} from 'lucide-react';

const ScheduleMeetingModal = dynamic(() => import('@/components/meetings/ScheduleMeetingModal'));
const MeetingDetailsModal = dynamic(() => import('@/components/meetings/MeetingDetailsModal'));

type MeetingScope = 'upcoming' | 'past' | 'all';
const VALID_MEETING_SCOPES: MeetingScope[] = ['upcoming', 'past', 'all'];

export default function MeetingsClient({
  initialMeetings,
  initialProjects,
  initialScope = 'upcoming',
  initialProjectId = 'all',
  initialSearch = '',
}: {
  initialMeetings?: Meeting[] | null;
  initialProjects?: Project[] | null;
  initialScope?: MeetingScope;
  initialProjectId?: string;
  initialSearch?: string;
}) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();

  const [meetings, setMeetings] = useState<Meeting[]>(initialMeetings || []);
  const [projects, setProjects] = useState<Project[]>(initialProjects || []);
  const [loading, setLoading] = useState(!initialMeetings);
  const [filtering, setFiltering] = useState(false);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  const rawScope = searchParams?.get('scope') as MeetingScope | null;
  const scope: MeetingScope = rawScope && VALID_MEETING_SCOPES.includes(rawScope) ? rawScope : initialScope;
  const selectedProjectId = searchParams?.get('projectId') || initialProjectId || 'all';
  const urlSearch = searchParams?.get('search') ?? initialSearch;
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const initialHydratedScopeRef = useRef<string | null>(initialMeetings ? initialScope : null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === urlSearch.trim()) return;
    const timer = setTimeout(() => {
      pushWithLoader(
        router,
        buildUrlWithParams('/meetings', searchParams?.toString() || '', {
          search: trimmed || null,
        })
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, urlSearch, router, searchParams]);

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [viewingMeeting, setViewingMeeting] = useState<Meeting | null>(null);
  const [deleteMeetingTarget, setDeleteMeetingTarget] = useState<Meeting | string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    if (initialHydratedScopeRef.current === scope) {
      return;
    }
    initialHydratedScopeRef.current = null;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setFiltering(true);
      meetingsApi
        .list({ scope })
        .then((res) => {
          if (active) setMeetings(res.meetings || []);
        })
        .catch((err: unknown) => {
          console.error(err);
          toast('Failed to load meetings', 'error');
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            setFiltering(false);
          }
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user, scope, toast]);

  useEffect(() => {
    if (!user || initialProjects) return;
    let active = true;
    projectsApi
      .list()
      .then((res) => {
        if (active) setProjects(res.projects || []);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [user, initialProjects]);

  useEffect(() => {
    if (searchParams?.get('action') === 'new') {
      const timer = setTimeout(() => setShowScheduleModal(true), 50);
      return () => clearTimeout(timer);
    }
  }, [searchParams]);

  const handleInstantMeeting = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    try {
      const start = new Date();
      const end = new Date(start.getTime() + 45 * 60000);
      const meetLink = generateTaskForgeRoomUrl('instant-meeting');
      const res = await meetingsApi.create({
        title: `Quick Sync (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        meetLink,
        agenda: [{ title: 'Ad-hoc discussion', completed: false }],
      });

      if (res.success) {
        toast('Instant meeting created! Joining now…', 'success');
        setMeetings((prev) => [res.meeting, ...prev]);
        const personalizedLink = getPersonalizedMeetLink(meetLink, user.name, user.avatar);
        window.open(personalizedLink, '_blank', 'noopener,noreferrer');
      }
    } catch (err: unknown) {
      console.error(err);
      toast('Could not start instant meeting', 'error');
    }
  };

  const handleDeleteMeeting = useCallback((id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const m = meetings.find((meet) => meet._id === id);
    setDeleteMeetingTarget(m || id);
  }, [meetings]);

  const confirmDeleteMeeting = async () => {
    if (!deleteMeetingTarget) return;
    const id = typeof deleteMeetingTarget === 'object' ? deleteMeetingTarget._id : deleteMeetingTarget;
    setIsDeleting(true);
    try {
      const res = await meetingsApi.delete(id);
      setMeetings((prev) => prev.filter((m) => m._id !== id));
      if (viewingMeeting?._id === id) setViewingMeeting(null);
      toast(res.message || 'Meeting cancelled and deleted', 'success');
      setDeleteMeetingTarget(null);
    } catch (err: unknown) {
      console.error(err);
      toast('Failed to delete meeting', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const copyMeetingLink = useCallback((m: Meeting, e?: React.MouseEvent) => {
    e?.stopPropagation();
    navigator.clipboard.writeText(m.meetLink);
    setCopiedId(m._id);
    toast('Meeting link copied to clipboard!', 'success');
    setTimeout(() => setCopiedId(null), 2000);
  }, [toast]);

  const filteredMeetings = useMemo(() => {
    return meetings.filter((m) => {
      if (selectedProjectId !== 'all') {
        if (!m.project || m.project._id !== selectedProjectId) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = m.title.toLowerCase().includes(q);
        const matchesDesc = (m.description || '').toLowerCase().includes(q);
        const matchesProject = (m.project?.name || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesProject) return false;
      }
      return true;
    });
  }, [meetings, selectedProjectId, searchQuery]);

  const activeHeroMeeting = useMemo(() => {
    return meetings.find((m) => {
      if (m.status === 'cancelled' || m.status === 'completed') return false;
      const start = new Date(m.startTime).getTime();
      const end = new Date(m.endTime).getTime();
      const isOngoing = now >= start && now <= end;
      const isStartingSoon = start > now && start - now <= 15 * 60000;
      return isOngoing || isStartingSoon;
    });
  }, [meetings, now]);

  if (authLoading || (!user && loading)) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-canvas)' }}>
        <Sidebar />
        <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px' }}>
          <div className="glass-panel" style={{ height: 260, animation: 'pulse 1.5s infinite', opacity: 0.5 }} />
        </main>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-canvas)' }}>
      <Sidebar />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflowY: 'auto' }}>
        {/* ── Header ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: 32,
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 10px',
                borderRadius: 20,
                background: 'rgba(129, 140, 248, 0.1)',
                border: '1px solid rgba(129, 140, 248, 0.2)',
                color: 'var(--accent-primary)',
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 500,
                marginBottom: 10,
              }}
            >
              <Video size={13} />
              COLLABORATION & SYNC
            </div>
            <h1
              style={{
                fontFamily: 'Fraunces, serif',
                fontSize: 36,
                fontWeight: 500,
                color: 'var(--text-primary)',
                letterSpacing: '-0.02em',
                margin: 0,
              }}
            >
              Meetings & Video Calls
            </h1>
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: 14,
                fontFamily: 'Outfit, sans-serif',
                marginTop: 6,
              }}
            >
              Schedule video rooms, manage live agendas, and turn action items into project tasks.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={handleInstantMeeting}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '11px 18px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: 10,
                color: 'var(--text-primary)',
                fontFamily: 'Outfit, sans-serif',
                fontSize: 14,
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.04)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
              }}
            >
              <Sparkles size={16} color="#fbbf24" />
              Instant Meet
            </button>

            <button
              onClick={() => setShowScheduleModal(true)}
              className="btn-primary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '11px 22px',
                fontSize: 14,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <Plus size={16} />
              Schedule Meeting
            </button>
          </div>
        </div>

        {/* ── Live / Upcoming Hero Banner ── */}
        {activeHeroMeeting && (
          <div
            style={{
              marginBottom: 32,
              padding: '24px 28px',
              borderRadius: 16,
              background:
                'linear-gradient(135deg, rgba(34, 197, 94, 0.12) 0%, rgba(129, 140, 248, 0.08) 100%)',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              boxShadow: '0 10px 40px -10px rgba(34, 197, 94, 0.15)',
              position: 'relative',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 20,
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: -40,
                right: -40,
                width: 140,
                height: 140,
                background: '#22c55e',
                filter: 'blur(70px)',
                opacity: 0.15,
                borderRadius: '50%',
                pointerEvents: 'none',
              }}
            />

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '3px 10px',
                    borderRadius: 12,
                    background: '#22c55e20',
                    border: '1px solid #22c55e50',
                    color: '#4ade80',
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  <Radio size={12} className="animate-pulse" />
                  {activeHeroMeeting.status === 'ongoing' ? 'Meeting Live Now' : 'Starts In <15 Mins'}
                </span>
                {activeHeroMeeting.project && (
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
                        background: activeHeroMeeting.project.color || 'var(--accent-primary)',
                      }}
                    />
                    {activeHeroMeeting.project.name}
                  </span>
                )}
              </div>

              <h2
                style={{
                  fontFamily: 'Fraunces, serif',
                  fontSize: 22,
                  fontWeight: 500,
                  color: 'var(--text-primary)',
                  margin: '0 0 6px 0',
                }}
              >
                {activeHeroMeeting.title}
              </h2>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  color: 'var(--text-muted)',
                  fontSize: 13,
                  fontFamily: 'Outfit, sans-serif',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} />
                  <span>
                    {new Date(activeHeroMeeting.startTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    –{' '}
                    {new Date(activeHeroMeeting.endTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <span>•</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {activeHeroMeeting.participants && activeHeroMeeting.participants.length > 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      {activeHeroMeeting.participants.slice(0, 3).map((p, idx) => (
                        <div
                          key={p._id || idx}
                          title={p.name}
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 9,
                            fontWeight: 600,
                            marginLeft: idx > 0 ? -6 : 0,
                            border: '1.5px solid #0f111a',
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
                    </div>
                  ) : (
                    <Users size={14} />
                  )}
                  <span>{activeHeroMeeting.participants?.length || 1} participant(s)</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                onClick={() => setViewingMeeting(activeHeroMeeting)}
                style={{
                  padding: '10px 18px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: 10,
                  color: 'var(--text-primary)',
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Open Agenda
              </button>

              <a
                href={getPersonalizedMeetLink(activeHeroMeeting.meetLink, user?.name, user?.avatar)}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '11px 24px',
                  background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                  color: '#fff',
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 600,
                  fontFamily: 'Outfit, sans-serif',
                  textDecoration: 'none',
                  boxShadow: '0 4px 20px rgba(34, 197, 94, 0.4)',
                  transition: 'all 0.2s',
                }}
              >
                <Video size={16} />
                Join Video Call Now
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
        )}

        {/* ── Tabs & Filter Controls ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 28,
            flexWrap: 'wrap',
            gap: 16,
            borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
            paddingBottom: 16,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            {(
              [
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'past', label: 'Past & Done' },
                { id: 'all', label: 'All Syncs' },
              ] as const
            ).map((t) => (
              <Link
                key={t.id}
                href={buildUrlWithParams('/meetings', searchParams?.toString() || '', {
                  scope: t.id === 'upcoming' ? null : t.id,
                })}
                style={{
                  textDecoration: 'none',
                  background: scope === t.id ? 'rgba(255,255,255,0.08)' : 'transparent',
                  border:
                    scope === t.id
                      ? '1px solid rgba(255,255,255,0.12)'
                      : '1px solid transparent',
                  borderRadius: 8,
                  padding: '8px 16px',
                  color: scope === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {t.label}
              </Link>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search
                size={14}
                color="var(--text-muted)"
                style={{ position: 'absolute', left: 12, pointerEvents: 'none' }}
              />
              <input
                type="text"
                placeholder="Search meetings…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  padding: '8px 14px 8px 34px',
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: 8,
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontFamily: 'Outfit, sans-serif',
                  width: 200,
                  outline: 'none',
                }}
              />
            </div>

            <select
              value={selectedProjectId}
              onChange={(e) => {
                const nextPid = e.target.value;
                pushWithLoader(
                  router,
                  buildUrlWithParams('/meetings', searchParams?.toString() || '', {
                    projectId: nextPid === 'all' ? null : nextPid,
                  })
                );
              }}
              style={{
                padding: '8px 12px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: 8,
                color: 'var(--text-primary)',
                fontSize: 13,
                fontFamily: 'Outfit, sans-serif',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ── Meeting Cards Grid ── */}
        <SmoothFilterContainer filterKey={`${scope}|${selectedProjectId}|${urlSearch}`} loading={filtering}>
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: 20 }}>
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="glass-panel"
                  style={{ height: 210, opacity: 0.5, animation: 'pulse 1.5s infinite' }}
                />
              ))}
            </div>
          ) : filteredMeetings.length === 0 ? (
            <div
              style={{
                padding: '64px 20px',
                textAlign: 'center',
                background: 'rgba(255, 255, 255, 0.01)',
                border: '1px dashed rgba(255, 255, 255, 0.08)',
                borderRadius: 16,
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  background: 'rgba(129, 140, 248, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <Video size={24} color="var(--accent-primary)" />
              </div>
              <h3
                style={{
                  fontFamily: 'Fraunces, serif',
                  fontSize: 20,
                  fontWeight: 500,
                  color: 'var(--text-primary)',
                  marginBottom: 8,
                }}
              >
                No {scope === 'upcoming' ? 'upcoming' : ''} meetings found
              </h3>
              <p
                style={{
                  color: 'var(--text-secondary)',
                  fontSize: 14,
                  fontFamily: 'Outfit, sans-serif',
                  maxWidth: 400,
                  margin: '0 auto 24px',
                }}
              >
                Get your team together for a sprint review, daily standup, or design discussion.
              </p>
              <button
                onClick={() => setShowScheduleModal(true)}
                className="btn-primary"
                style={{ padding: '10px 22px', fontSize: 13 }}
              >
                Schedule First Meeting
              </button>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))',
                gap: 20,
              }}
            >
              {filteredMeetings.map((m) => (
                <MeetingCard
                  key={m._id}
                  meeting={m}
                  currentUserId={user?._id}
                  currentUserName={user?.name}
                  currentUserAvatar={user?.avatar}
                  copiedId={copiedId}
                  onView={setViewingMeeting}
                  onCopyLink={copyMeetingLink}
                  onDelete={handleDeleteMeeting}
                />
              ))}
            </div>
          )}
        </SmoothFilterContainer>
      </main>

      {showScheduleModal && (
        <ScheduleMeetingModal
          projects={projects}
          currentUser={user}
          onClose={() => setShowScheduleModal(false)}
          onCreated={(meeting) => setMeetings((prev) => [meeting, ...prev])}
        />
      )}

      {viewingMeeting && (
        <MeetingDetailsModal
          meeting={viewingMeeting}
          currentUser={user}
          onClose={() => setViewingMeeting(null)}
          onCopyLink={copyMeetingLink}
          onMeetingUpdated={(updated) => {
            setViewingMeeting(updated);
            setMeetings((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
          }}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deleteMeetingTarget)}
        title="Delete Meeting"
        confirmText="Delete Meeting"
        variant="danger"
        iconType="trash"
        isLoading={isDeleting}
        onClose={() => setDeleteMeetingTarget(null)}
        onConfirm={confirmDeleteMeeting}
        message={
          <>
            Are you sure you want to delete{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {typeof deleteMeetingTarget === 'object' && deleteMeetingTarget
                ? deleteMeetingTarget.title
                : 'this meeting'}
            </strong>?
            The meeting link will be deactivated and removed from all participants&apos; schedules.
          </>
        }
      />
    </div>
  );
}
