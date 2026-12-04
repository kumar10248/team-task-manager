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
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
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
        title: `Quick Sync (${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})`,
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
          <Card className="glass-panel" style={{ height: 260, animation: 'pulse 1.5s infinite', opacity: 0.5 }} />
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
            <Badge
              className="h-auto"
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
            </Badge>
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

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={handleInstantMeeting} className="gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Instant Meet
            </Button>

            <Button onClick={() => setShowScheduleModal(true)} className="gap-2">
              <Plus className="w-4 h-4" />
              Schedule Meeting
            </Button>
          </div>
        </div>

        {/* ── Live / Upcoming Hero Banner ── */}
        {activeHeroMeeting && (
          <Card className="relative mb-8 overflow-hidden border-emerald-500/35 bg-gradient-to-br from-emerald-500/15 to-indigo-500/10 p-6 shadow-lg">
            <div className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-emerald-500 opacity-15 blur-3xl" />

            <div className="flex flex-wrap items-center justify-between gap-5">
              <div>
                <div className="mb-2 flex items-center gap-2.5">
                  <Badge className="gap-1.5 border-emerald-500/40 bg-emerald-500/20 text-emerald-300 uppercase tracking-wider text-[11px]">
                    <Radio className="w-3 h-3 animate-pulse" />
                    {activeHeroMeeting.status === 'ongoing' ? 'Meeting Live Now' : 'Starts In <15 Mins'}
                  </Badge>
                  {activeHeroMeeting.project && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: activeHeroMeeting.project.color || 'var(--accent-primary)' }}
                      />
                      {activeHeroMeeting.project.name}
                    </span>
                  )}
                </div>

                <h2 className="mb-1.5 font-serif text-2xl font-medium text-foreground">
                  {activeHeroMeeting.title}
                </h2>

                <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {new Date(activeHeroMeeting.startTime).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(activeHeroMeeting.endTime).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <span>•</span>
                  <div className="flex items-center gap-1.5">
                    {activeHeroMeeting.participants && activeHeroMeeting.participants.length > 0 ? (
                      <div className="flex items-center -space-x-1.5">
                        {activeHeroMeeting.participants.slice(0, 3).map((p, idx) => (
                          <Avatar key={p._id || idx} title={p.name} className="h-5 w-5 border border-background">
                            {p.avatar && <AvatarImage src={p.avatar} alt={p.name} />}
                            <AvatarFallback className="text-[9px] bg-indigo-500/30 text-indigo-100">
                              {p.name?.[0]?.toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                      </div>
                    ) : (
                      <Users className="w-3.5 h-3.5" />
                    )}
                    <span>{activeHeroMeeting.participants?.length || 1} participant(s)</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => setViewingMeeting(activeHeroMeeting)}>
                  Open Agenda
                </Button>

                <Button
                  render={
                    <a
                      href={getPersonalizedMeetLink(activeHeroMeeting.meetLink, user?.name, user?.avatar)}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                  className="gap-2 bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-500/25"
                >
                  <Video className="w-4 h-4" />
                  Join Video Call Now
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* ── Tabs & Filter Controls ── */}
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'past', label: 'Past & Done' },
                { id: 'all', label: 'All Syncs' },
              ] as const
            ).map((t) => {
              const active = scope === t.id;
              return (
                <Button
                  key={t.id}
                  variant={active ? 'secondary' : 'ghost'}
                  size="sm"
                  render={
                    <Link
                      href={buildUrlWithParams('/meetings', searchParams?.toString() || '', {
                        scope: t.id === 'upcoming' ? null : t.id,
                      })}
                    />
                  }
                  className={active ? 'border border-border bg-muted/70 text-foreground' : 'text-muted-foreground'}
                >
                  {t.label}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 pointer-events-none" />
              <Input
                type="text"
                placeholder="Search meetings…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 w-52 h-9 text-sm"
              />
            </div>

            <NativeSelect
              size="sm"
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
              className="w-44 h-9"
            >
              <NativeSelectOption value="all">All Projects</NativeSelectOption>
              {projects.map((p) => (
                <NativeSelectOption key={p._id} value={p._id}>
                  {p.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </div>

        {/* ── Meeting Cards Grid ── */}
        <SmoothFilterContainer filterKey={`${scope}|${selectedProjectId}|${urlSearch}`} loading={filtering}>
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[210px] rounded-xl" />
              ))}
            </div>
          ) : filteredMeetings.length === 0 ? (
            <Card className="p-8 border-dashed bg-card/40">
              <Empty className="py-10 border-0">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Video className="w-6 h-6 text-indigo-400" />
                  </EmptyMedia>
                  <EmptyTitle className="font-serif text-xl font-normal">
                    No {scope === 'upcoming' ? 'upcoming' : ''} meetings found
                  </EmptyTitle>
                  <EmptyDescription>
                    Get your team together for a sprint review, daily standup, or design discussion.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => setShowScheduleModal(true)} className="gap-2">
                    <Plus className="w-4 h-4" /> Schedule First Meeting
                  </Button>
                </EmptyContent>
              </Empty>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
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
