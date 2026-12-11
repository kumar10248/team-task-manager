'use client';
import { useEffect, useState, useRef, useMemo, FormEvent, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import { browserTimeZone, dueDayKey } from '@/lib/timezone';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import { projectsApi, tasksApi, meetingsApi, generateTaskForgeRoomUrl, cyclesApi, modulesApi, docsApi, intakeApi } from '@/lib/api';
import type {
  Project, ProjectMember, Task, TaskStatus, TaskPriority, ChecklistItem,
  Meeting, Cycle, Module, CycleStatus, ModuleStatus,
  Doc, IntakeTicket,
  MemberCandidate, ProjectInvitation
} from '@/lib/api';
import { useRealtimeEvent } from '@/lib/realtime-context';
import { useToast } from '@/components/Toast';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import Modal from '@/components/Model';
import ConfirmModal from '@/components/ConfirmModal';
import { BoardSkeleton } from '@/components/Skeletons';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { triggerConfetti } from '@/lib/confetti';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  STATUS_COLS,
  PRIORITIES,
  ROLES,
  DEFAULT_TAG_PRESETS,
  getTaskAssignees,
  TaskFormState,
  EMPTY_TASK_FORM,
  FieldLabel,
} from '@/components/project/projectShared';
import {
  Plus, ArrowLeft, ArrowRight, Trash2, Search, X, Clock,
  Calendar, Check, Lock, Zap, Package, GitBranch,
  Inbox, Download, UserPlus, BookOpen, User, AlertCircle
} from 'lucide-react';

const TabSkeleton = () => (
  <Card className="skeleton" style={{ height: 280 }} />
);

const CommentsPanel = dynamic(() => import('@/components/project/CommentsPanel'), { ssr: false });
const BoardTab = dynamic(() => import('@/components/project/BoardTab'), { loading: TabSkeleton, ssr: false });
const ListTab = dynamic(() => import('@/components/project/ListTab'), { loading: TabSkeleton, ssr: false });
const CalendarTab = dynamic(() => import('@/components/project/CalendarTab'), { loading: TabSkeleton, ssr: false });
const GraphTab = dynamic(() => import('@/components/project/GraphTab'), { loading: TabSkeleton, ssr: false });
const CyclesTab = dynamic(() => import('@/components/project/CyclesTab'), { loading: TabSkeleton, ssr: false });
const ModulesTab = dynamic(() => import('@/components/project/ModulesTab'), { loading: TabSkeleton, ssr: false });
const DocsTab = dynamic(() => import('@/components/project/DocsTab'), { loading: TabSkeleton, ssr: false });
const TriageTab = dynamic(() => import('@/components/project/TriageTab'), { loading: TabSkeleton, ssr: false });
const MembersTab = dynamic(() => import('@/components/project/MembersTab'), { loading: TabSkeleton, ssr: false });
const MeetingsTab = dynamic(() => import('@/components/project/MeetingsTab'), { loading: TabSkeleton, ssr: false });
const TaskFormModal = dynamic(() => import('@/components/project/TaskFormModal'), { ssr: false });
const AddMemberModal = dynamic(() => import('@/components/project/AddMemberModal'), { ssr: false });
const CreateDocModal = dynamic(() => import('@/components/project/CreateDocModal'), { ssr: false });

// ─── Main page ────────────────────────────────────────────────────────────────

type ProjectTabKey = 'board' | 'list' | 'calendar' | 'graph' | 'cycles' | 'modules' | 'docs' | 'triage' | 'meetings' | 'members';
const VALID_PROJECT_TABS: ProjectTabKey[] = ['board', 'list', 'calendar', 'graph', 'cycles', 'modules', 'docs', 'triage', 'meetings', 'members'];

export default function ProjectWorkspaceClient({
  initialProject = null,
  initialMembers,
  initialTasks,
  initialCycles,
  initialModules,
  initialDocs,
  initialTickets,
  initialPendingTicketsCount = 0,
  initialTab = 'board',
  initialSearch = '',
  initialDocId = '',
  initialDocTag = '',
  initialDocSearch = '',
  initialTriageStatus = 'all',
  initialTriageCategory = 'all',
  initialTriageSearch = '',
  initialMonth = '',
}: {
  initialProject?: Project | null;
  initialMembers?: ProjectMember[] | null;
  initialTasks?: Task[] | null;
  initialCycles?: Cycle[] | null;
  initialModules?: Module[] | null;
  initialDocs?: Doc[] | null;
  initialTickets?: IntakeTicket[] | null;
  initialPendingTicketsCount?: number;
  initialTab?: ProjectTabKey;
  initialSearch?: string;
  initialDocId?: string;
  initialDocTag?: string;
  initialDocSearch?: string;
  initialTriageStatus?: string;
  initialTriageCategory?: string;
  initialTriageSearch?: string;
  initialMonth?: string;
} = {}) {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast  = useToast();

  const [project, setProject]   = useState<Project | null>(initialProject);
  const [projectTags, setProjectTags] = useState<string[]>(initialProject?.tags || []);
  const [members, setMembers]   = useState<ProjectMember[]>(initialMembers || []);
  const [tasks, setTasks]       = useState<Task[]>(initialTasks || []);
  const [myRole, setMyRole]     = useState<'admin' | 'member'>(initialProject?.myRole ?? 'member');
  // Read by the 30s background refresh, which only admins may use for invitations.
  const myRoleRef = useRef(myRole);
  useEffect(() => { myRoleRef.current = myRole; }, [myRole]);
  const [loading, setLoading]   = useState(!initialProject);
  const skipInitialFetchRef     = useRef<boolean>(Boolean(initialProject));
  const rawTab = searchParams?.get('tab') as ProjectTabKey | null;
  const tab: ProjectTabKey = rawTab && VALID_PROJECT_TABS.includes(rawTab) ? rawTab : initialTab;
  const [nowMs] = useState<number>(() => Date.now());

  // Cycles (Sprints) State
  const [cycles, setCycles]                                   = useState<Cycle[]>(initialCycles || []);
  const [loadingCycles, setLoadingCycles]                     = useState(false);
  const [showCycleModal, setShowCycleModal]                   = useState(false);
  const [editingCycle, setEditingCycle]                       = useState<Cycle | null>(null);
  const [cycleName, setCycleName]                             = useState('');
  const [cycleDescription, setCycleDescription]               = useState('');
  const [cycleStartDate, setCycleStartDate]                   = useState('');
  const [cycleEndDate, setCycleEndDate]                       = useState('');
  const [cycleStatus, setCycleStatus]                         = useState<CycleStatus>('upcoming');
  const [submittingCycle, setSubmittingCycle]                 = useState(false);
  const [deleteCycleTarget, setDeleteCycleTarget]             = useState<Cycle | null>(null);

  // Rollover Cycle State
  const [rolloverModalCycle, setRolloverModalCycle]           = useState<Cycle | null>(null);
  const [rolloverTargetCycleId, setRolloverTargetCycleId]     = useState<string>('');
  const [submittingRollover, setSubmittingRollover]           = useState(false);

  // Feature Modules State
  const [modules, setModules]                                 = useState<Module[]>(initialModules || []);
  const [loadingModules, setLoadingModules]                   = useState(false);
  const [showModuleModal, setShowModuleModal]                 = useState(false);
  const [editingModule, setEditingModule]                     = useState<Module | null>(null);
  const [moduleName, setModuleName]                           = useState('');
  const [moduleDescription, setModuleDescription]             = useState('');
  const [moduleStatus, setModuleStatus]                       = useState<ModuleStatus>('planned');
  const [moduleStartDate, setModuleStartDate]                 = useState('');
  const [moduleTargetDate, setModuleTargetDate]               = useState('');
  const [moduleLead, setModuleLead]                           = useState('');
  const [submittingModule, setSubmittingModule]               = useState(false);
  const [deleteModuleTarget, setDeleteModuleTarget]           = useState<Module | null>(null);

  // Project Docs & Wiki State
  const urlDocId = searchParams?.get('doc') ?? initialDocId;
  const docTagFilter = searchParams?.get('docTag') ?? initialDocTag;
  const urlDocSearch = searchParams?.get('docSearch') ?? initialDocSearch;
  const [docs, setDocs]                                       = useState<Doc[]>(initialDocs || []);
  const [activeDoc, setActiveDoc]                             = useState<Doc | null>(
    (urlDocId && initialDocs ? initialDocs.find((d) => d._id === urlDocId) : null) || initialDocs?.[0] || null
  );
  const [isEditingDoc, setIsEditingDoc]                       = useState(false);
  const [docTitle, setDocTitle]                               = useState('');
  const [docContent, setDocContent]                           = useState('');
  const [docTags, setDocTags]                                 = useState<string[]>([]);
  const [docTagInput, setDocTagInput]                         = useState('');
  const [docIsPinned, setDocIsPinned]                         = useState(false);
  const [docSearch, setDocSearch]                             = useState(urlDocSearch);
  const [showNewDocModal, setShowNewDocModal]                 = useState(false);
  const [submittingDoc, setSubmittingDoc]                     = useState(false);
  const [deleteDocTarget, setDeleteDocTarget]                 = useState<Doc | null>(null);

  // Client Intake & CRM Triage State
  const ticketStatusFilter = searchParams?.get('triageStatus') ?? initialTriageStatus;
  const ticketCategoryFilter = searchParams?.get('triageCategory') ?? initialTriageCategory;
  const urlTriageSearch = searchParams?.get('triageSearch') ?? initialTriageSearch;
  const [intakeTickets, setIntakeTickets]                     = useState<IntakeTicket[]>(initialTickets || []);
  const [pendingTicketsCount, setPendingTicketsCount]         = useState(initialPendingTicketsCount || 0);
  const [ticketSearch, setTicketSearch]                       = useState(urlTriageSearch);
  const [convertTicketTarget, setConvertTicketTarget]         = useState<IntakeTicket | null>(null);
  const [convertPriority, setConvertPriority]                 = useState<TaskPriority>('medium');
  const [convertAssignees, setConvertAssignees]               = useState<string[]>([]);
  const [convertDueDate, setConvertDueDate]                   = useState('');
  const [convertCycle, setConvertCycle]                       = useState('');
  const [convertModule, setConvertModule]                     = useState('');
  const [submittingConvert, setSubmittingConvert]             = useState(false);
  const [declineTicketTarget, setDeclineTicketTarget]         = useState<IntakeTicket | null>(null);
  const [declineReason, setDeclineReason]                     = useState('');
  const [submittingDecline, setSubmittingDecline]             = useState(false);
  const [deleteTicketTarget, setDeleteTicketTarget]           = useState<IntakeTicket | null>(null);
  const [copiedIntakeLink, setCopiedIntakeLink]               = useState(false);

  // Project Meetings Tab State
  const [projectMeetings, setProjectMeetings]                 = useState<Meeting[]>([]);
  const [loadingMeetings, setLoadingMeetings]                 = useState(false);
  const [showProjectMeetingModal, setShowProjectMeetingModal] = useState(false);
  const [meetingTitle, setMeetingTitle]                       = useState('');
  const [meetingStartTime, setMeetingStartTime]               = useState('');
  const [meetingDuration, setMeetingDuration]                 = useState(30);
  const [meetingMeetLink, setMeetingMeetLink]                 = useState('');
  const [meetingAgenda, setMeetingAgenda]                     = useState<string[]>(['Sprint sync & blockers']);
  const [submittingMeeting, setSubmittingMeeting]             = useState(false);
  const [copiedMeetingId, setCopiedMeetingId]                 = useState<string | null>(null);

  // Modals
  const [showTaskModal, setShowTaskModal]       = useState(false);
  const [showMemberModal, setShowMemberModal]   = useState(false);
  const [memberCandidates, setMemberCandidates]           = useState<MemberCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates]         = useState(false);
  const [candidateDropdownOpen, setCandidateDropdownOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate]         = useState<MemberCandidate | null>(null);
  const [memberSearchQuery, setMemberSearchQuery]         = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery]   = useState('');
  const [isSearchingCandidates, setIsSearchingCandidates] = useState(false);
  const candidateDropdownRef                              = useRef<HTMLDivElement>(null);
  const [projectInvitations, setProjectInvitations]       = useState<ProjectInvitation[]>([]);
  const [respondingInviteId, setRespondingInviteId]       = useState<string | null>(null);
  const [editingTask, setEditingTask]           = useState<Task | null>(null);   // null = create, Task = edit
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null);
  const [commentTask, setCommentTask]           = useState<Task | null>(null);
  const [editingMember, setEditingMember]       = useState<ProjectMember | null>(null);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<ProjectMember | null>(null);
  const [cancelInviteTarget, setCancelInviteTarget] = useState<ProjectInvitation | null>(null);
  const [deleteMeetingTarget, setDeleteMeetingTarget] = useState<string | null>(null);
  const [deleteTagTarget, setDeleteTagTarget]   = useState<string | null>(null);
  const [isDeletingItem, setIsDeletingItem]     = useState(false);
  const [isTagDeleteMode, setIsTagDeleteMode]   = useState(false);

  // Filters & Search synced with URL query parameters
  const urlSearch = searchParams?.get('search') ?? initialSearch;
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const filterPriority = searchParams?.get('priority') || '';
  const filterAssignee = searchParams?.get('assignee') || '';
  const filterCycle = searchParams?.get('cycle') || '';
  const filterModule = searchParams?.get('module') || '';
  const onlyMyTasks = searchParams?.get('mine') === '1';
  const monthKey = searchParams?.get('month') ?? initialMonth;

  const updateProjectUrl = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      const href = buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', updates);
      pushWithLoader(router, href);
    },
    [id, router, searchParams]
  );

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === urlSearch.trim()) return;
    const timer = setTimeout(() => {
      updateProjectUrl({ search: trimmed || null });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, urlSearch, updateProjectUrl]);

  useEffect(() => {
    const trimmed = docSearch.trim();
    if (trimmed === urlDocSearch.trim()) return;
    const timer = setTimeout(() => {
      updateProjectUrl({ docSearch: trimmed || null });
    }, 350);
    return () => clearTimeout(timer);
  }, [docSearch, urlDocSearch, updateProjectUrl]);

  useEffect(() => {
    const trimmed = ticketSearch.trim();
    if (trimmed === urlTriageSearch.trim()) return;
    const timer = setTimeout(() => {
      updateProjectUrl({ triageSearch: trimmed || null });
    }, 350);
    return () => clearTimeout(timer);
  }, [ticketSearch, urlTriageSearch, updateProjectUrl]);

  const resolvedActiveDoc = useMemo(() => {
    if (urlDocId) {
      const fromUrl = docs.find((d) => d._id === urlDocId);
      if (fromUrl) return fromUrl;
    }
    return activeDoc;
  }, [docs, urlDocId, activeDoc]);

  const resetFiltersHref = useMemo(
    () =>
      buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
        search: null,
        priority: null,
        assignee: null,
        cycle: null,
        module: null,
        mine: null,
      }),
    [id, searchParams]
  );

  const isFiltering = !!(searchQuery.trim() || filterPriority || filterAssignee || filterCycle || filterModule || onlyMyTasks);

  const resetFilters = () => {
    setSearchQuery('');
    updateProjectUrl({
      search: null,
      priority: null,
      assignee: null,
      cycle: null,
      module: null,
      mine: null,
    });
  };

  // Forms
  const [taskForm, setTaskForm]                   = useState<TaskFormState>(EMPTY_TASK_FORM);
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [newTagInput, setNewTagInput]             = useState('');
  const [memberForm, setMemberForm]               = useState({ email: '', role: 'member' as 'admin' | 'member' });
  const [saving, setSaving]                       = useState(false);

  useEffect(() => { if (!authLoading && !user) router.push('/login'); }, [user, authLoading, router]);

  // ── Data loading ────────────────────────────────────────────────────────────

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [pRes, tRes, cRes, mRes, dRes, meetRes, iRes, invRes] = await Promise.all([
        projectsApi.get(id),
        tasksApi.list(id, { limit: 1000 }),
        cyclesApi.list(id).catch(() => ({ success: false, cycles: [] })),
        modulesApi.list(id).catch(() => ({ success: false, modules: [] })),
        docsApi.list(id).catch(() => ({ success: false, docs: [] })),
        meetingsApi.list({ projectId: id }).catch(() => ({ success: false, meetings: [] })),
        intakeApi.list(id).catch(() => ({ success: false, tickets: [], pendingCount: 0 })),
        projectsApi.getProjectInvitations(id).catch(() => ({ success: false, invitations: [] })),
      ]);
      setProject(pRes.project);
      if (pRes.project?.tags) setProjectTags(pRes.project.tags);
      setMembers(pRes.members);
      setMyRole(pRes.project.myRole ?? 'member');
      setTasks(tRes.tasks);
      if (cRes.success && cRes.cycles) setCycles(cRes.cycles);
      if (mRes.success && mRes.modules) setModules(mRes.modules);
      if (meetRes.success && meetRes.meetings) setProjectMeetings(meetRes.meetings);
      if (dRes.success && dRes.docs) {
        setDocs(dRes.docs);
        setActiveDoc((prev) => prev ? (dRes.docs.find((d) => d._id === prev._id) || dRes.docs[0] || null) : (dRes.docs[0] || null));
      }
      if (iRes.success && iRes.tickets) {
        setIntakeTickets(iRes.tickets);
        setPendingTicketsCount(iRes.pendingCount || 0);
      }
      if (invRes?.success && invRes.invitations) {
        setProjectInvitations(invRes.invitations);
      }
    } catch {
      if (!silent) {
        toast('Failed to load project', 'error');
        router.push('/projects');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id, router, toast]);

  useEffect(() => {
    let active = true;
    if (!user) return;

    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
    } else {
      Promise.all([
        projectsApi.get(id),
        tasksApi.list(id, { limit: 1000 }),
        cyclesApi.list(id).catch(() => ({ success: false, cycles: [] })),
        modulesApi.list(id).catch(() => ({ success: false, modules: [] })),
        docsApi.list(id).catch(() => ({ success: false, docs: [] })),
        meetingsApi.list({ projectId: id }).catch(() => ({ success: false, meetings: [] })),
        intakeApi.list(id).catch(() => ({ success: false, tickets: [], pendingCount: 0 })),
        projectsApi.getProjectInvitations(id).catch(() => ({ success: false, invitations: [] })),
      ])
        .then(([pRes, tRes, cRes, mRes, dRes, meetRes, iRes, invRes]) => {
          if (!active) return;
          setProject(pRes.project);
          if (pRes.project?.tags) setProjectTags(pRes.project.tags);
          setMembers(pRes.members);
          setMyRole(pRes.project.myRole ?? 'member');
          setTasks(tRes.tasks);
          if (cRes.success && cRes.cycles) setCycles(cRes.cycles);
          if (mRes.success && mRes.modules) setModules(mRes.modules);
          if (meetRes.success && meetRes.meetings) {
            setProjectMeetings(meetRes.meetings);
            setLoadingMeetings(false);
          }
          if (dRes.success && dRes.docs) {
            setDocs(dRes.docs);
            setActiveDoc((prev) => prev ? (dRes.docs.find((d) => d._id === prev._id) || dRes.docs[0] || null) : (dRes.docs[0] || null));
          }
          if (iRes.success && iRes.tickets) {
            setIntakeTickets(iRes.tickets);
            setPendingTicketsCount(iRes.pendingCount || 0);
          }
          if (invRes?.success && invRes.invitations) {
            setProjectInvitations(invRes.invitations);
          }
        })
        .catch(() => {
          if (!active) return;
          toast('Failed to load project', 'error');
          router.push('/projects');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    // 30s background revalidation for real-time live updates between teammates
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        tasksApi.list(id, { limit: 1000 })
          .then((tRes) => {
            if (active) setTasks(tRes.tasks);
          })
          .catch(console.error);
        cyclesApi.list(id)
          .then((cRes) => {
            if (active && cRes.cycles) setCycles(cRes.cycles);
          })
          .catch(console.error);
        modulesApi.list(id)
          .then((mRes) => {
            if (active && mRes.modules) setModules(mRes.modules);
          })
          .catch(console.error);
        meetingsApi.list({ projectId: id })
          .then((meetRes) => {
            if (active && meetRes.meetings) setProjectMeetings(meetRes.meetings);
          })
          .catch(console.error);
        docsApi.list(id)
          .then((dRes) => {
            if (active && dRes.docs) setDocs(dRes.docs);
          })
          .catch(console.error);
        intakeApi.list(id)
          .then((iRes) => {
            if (active && iRes.tickets) {
              setIntakeTickets(iRes.tickets);
              setPendingTicketsCount(iRes.pendingCount || 0);
            }
          })
          .catch(console.error);
        if (myRoleRef.current === 'admin') {
          projectsApi.getProjectInvitations(id)
            .then((invRes) => {
              if (active && invRes.invitations) setProjectInvitations(invRes.invitations);
            })
            .catch(console.error);
        }
      }
    }, 30000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, id, router, toast]);

  // Real-time SSE updates for tasks, comments, triage tickets, cycles, modules, and meetings
  const realtimeTaskTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeTriageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeCycleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeModuleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeMeetingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleRealtimeTaskOrComment = useCallback((payload: { projectId?: string }) => {
    if (!user || (payload.projectId && payload.projectId !== id)) return;
    if (realtimeTaskTimerRef.current) clearTimeout(realtimeTaskTimerRef.current);
    realtimeTaskTimerRef.current = setTimeout(() => {
      tasksApi.list(id, { limit: 1000 })
        .then((tRes) => {
          setTasks(tRes.tasks);
          setCommentTask((prev) => (prev ? (tRes.tasks.find((t) => t._id === prev._id) || null) : prev));
        })
        .catch(() => {});
    }, 180);
  }, [user, id]);

  const handleRealtimeTriage = useCallback((payload: { projectId?: string }) => {
    if (!user || (payload.projectId && payload.projectId !== id)) return;
    if (realtimeTriageTimerRef.current) clearTimeout(realtimeTriageTimerRef.current);
    realtimeTriageTimerRef.current = setTimeout(() => {
      intakeApi.list(id)
        .then((iRes) => {
          if (iRes.success && iRes.tickets) {
            setIntakeTickets(iRes.tickets);
            setPendingTicketsCount(iRes.pendingCount || 0);
          }
        })
        .catch(() => {});
    }, 180);
  }, [user, id]);

  const handleRealtimeCycles = useCallback((payload: { projectId?: string }) => {
    if (!user || (payload.projectId && payload.projectId !== id)) return;
    if (realtimeCycleTimerRef.current) clearTimeout(realtimeCycleTimerRef.current);
    realtimeCycleTimerRef.current = setTimeout(() => {
      cyclesApi.list(id)
        .then((cRes) => {
          if (cRes.success && cRes.cycles) setCycles(cRes.cycles);
        })
        .catch(() => {});
    }, 180);
  }, [user, id]);

  const handleRealtimeModules = useCallback((payload: { projectId?: string }) => {
    if (!user || (payload.projectId && payload.projectId !== id)) return;
    if (realtimeModuleTimerRef.current) clearTimeout(realtimeModuleTimerRef.current);
    realtimeModuleTimerRef.current = setTimeout(() => {
      modulesApi.list(id)
        .then((mRes) => {
          if (mRes.success && mRes.modules) setModules(mRes.modules);
        })
        .catch(() => {});
    }, 180);
  }, [user, id]);

  const handleRealtimeMeetings = useCallback((payload: { projectId?: string }) => {
    if (!user || (payload.projectId && payload.projectId !== id)) return;
    if (realtimeMeetingTimerRef.current) clearTimeout(realtimeMeetingTimerRef.current);
    realtimeMeetingTimerRef.current = setTimeout(() => {
      meetingsApi.list({ projectId: id })
        .then((res) => {
          if (res.success) setProjectMeetings(res.meetings || []);
        })
        .catch(() => {});
    }, 180);
  }, [user, id]);

  const lastWorkspaceSyncRef = useRef<number>(0);

  const syncWorkspaceScheduleItems = useCallback((force = false) => {
    if (!user || !id) return;
    const now = Date.now();
    if (!force && now - lastWorkspaceSyncRef.current < 1500) return;
    lastWorkspaceSyncRef.current = now;

    tasksApi.list(id, { limit: 1000 })
      .then((tRes) => {
        setTasks(tRes.tasks);
        setCommentTask((prev) => (prev ? (tRes.tasks.find((t) => t._id === prev._id) || null) : prev));
      })
      .catch(() => {});
    cyclesApi.list(id)
      .then((cRes) => {
        if (cRes.success && cRes.cycles) setCycles(cRes.cycles);
      })
      .catch(() => {});
    modulesApi.list(id)
      .then((mRes) => {
        if (mRes.success && mRes.modules) setModules(mRes.modules);
      })
      .catch(() => {});
    meetingsApi.list({ projectId: id })
      .then((res) => {
        if (res.success) setProjectMeetings(res.meetings || []);
      })
      .catch(() => {})
      .finally(() => setLoadingMeetings(false));
  }, [user, id]);

  useRealtimeEvent('task:updated', handleRealtimeTaskOrComment);
  useRealtimeEvent('comment:updated', handleRealtimeTaskOrComment);
  useRealtimeEvent('triage:updated', handleRealtimeTriage);
  useRealtimeEvent('cycle:updated', handleRealtimeCycles);
  useRealtimeEvent('module:updated', handleRealtimeModules);
  useRealtimeEvent('meeting:updated', handleRealtimeMeetings);
  useRealtimeEvent('connected', () => syncWorkspaceScheduleItems(false));

  useEffect(() => {
    return () => {
      if (realtimeTaskTimerRef.current) clearTimeout(realtimeTaskTimerRef.current);
      if (realtimeTriageTimerRef.current) clearTimeout(realtimeTriageTimerRef.current);
      if (realtimeCycleTimerRef.current) clearTimeout(realtimeCycleTimerRef.current);
      if (realtimeModuleTimerRef.current) clearTimeout(realtimeModuleTimerRef.current);
      if (realtimeMeetingTimerRef.current) clearTimeout(realtimeMeetingTimerRef.current);
    };
  }, []);

  // Refresh tasks, cycles, modules, and meetings whenever returning to the browser tab
  useEffect(() => {
    if (!user || !id || typeof window === 'undefined') return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        syncWorkspaceScheduleItems(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [user, id, syncWorkspaceScheduleItems]);

  // Listen for global real-time time logged events to update task cards & stats instantly
  useEffect(() => {
    const handleGlobalTimeLogged = (e: Event) => {
      const detail = (e as CustomEvent<{ taskId?: string; updatedTask?: Task }>).detail;
      if (detail?.taskId && detail?.updatedTask) {
        const updatedTask = detail.updatedTask;
        setTasks((prev) =>
          prev.map((t) => (t._id === detail.taskId ? updatedTask : t))
        );
      }
    };
    window.addEventListener('taskforge:timelogged', handleGlobalTimeLogged);
    return () => window.removeEventListener('taskforge:timelogged', handleGlobalTimeLogged);
  }, []);

  // Refresh workspace schedule items whenever switching to Calendar / Meetings (or core schedule views)
  useEffect(() => {
    if (tab !== 'meetings' && tab !== 'calendar') return;
    syncWorkspaceScheduleItems(true);
  }, [tab, syncWorkspaceScheduleItems]);

  const openScheduleProjectMeeting = () => {
    const nextStart = new Date(Date.now() + 15 * 60000);
    nextStart.setMinutes(Math.ceil(nextStart.getMinutes() / 5) * 5, 0, 0);
    const localIso = new Date(nextStart.getTime() - nextStart.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setMeetingTitle(`${project?.name || 'Project'} Sync`);
    setMeetingStartTime(localIso);
    setMeetingDuration(30);
    setMeetingMeetLink('');
    setMeetingAgenda(['Review task progress & blockers', 'Next priorities']);
    setShowProjectMeetingModal(true);
  };

  const handleCreateProjectMeeting = async (e: FormEvent) => {
    e.preventDefault();
    if (!meetingTitle.trim() || !meetingStartTime) return;
    try {
      setSubmittingMeeting(true);
      const start = new Date(meetingStartTime);
      const end = new Date(start.getTime() + meetingDuration * 60000);
      const slug = (project?.name || 'project').toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 16);
      const link = meetingMeetLink.trim() || generateTaskForgeRoomUrl(project?.name || 'project');
      const participants = members.map((m) => m.user?._id).filter(Boolean);

      const res = await meetingsApi.create({
        title: meetingTitle.trim(),
        project: id,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        meetLink: link,
        participants,
        agenda: meetingAgenda.filter((a) => a.trim()).map((title) => ({ title, completed: false })),
      });

      if (res.success) {
        toast('Project meeting scheduled! Teammates notified.', 'success');
        setProjectMeetings((prev) => [res.meeting, ...prev]);
        setShowProjectMeetingModal(false);
      }
    } catch (err) {
      console.error(err);
      toast('Failed to schedule meeting', 'error');
    } finally {
      setSubmittingMeeting(false);
    }
  };

  const handleDeleteProjectMeeting = (meetingId: string) => {
    setDeleteMeetingTarget(meetingId);
  };

  const confirmDeleteProjectMeeting = async () => {
    if (!deleteMeetingTarget) return;
    const meetingId = deleteMeetingTarget;
    setIsDeletingItem(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevMeetings: projectMeetings, target: meetingId }),
        apply: () => {
          setProjectMeetings((prev) => prev.filter((m) => m._id !== meetingId));
          setDeleteMeetingTarget(null);
        },
        commit: () => meetingsApi.delete(meetingId),
        rollback: (snap) => {
          setProjectMeetings(snap.prevMeetings);
          setDeleteMeetingTarget(snap.target);
        },
        onSuccess: (res) => {
          toast(res.message || 'Meeting cancelled', 'success');
        },
        onError: (err) => {
          console.error(err);
          toast('Failed to delete meeting', 'error');
        },
      });
    } finally {
      setIsDeletingItem(false);
    }
  };

  const copyProjectMeetingLink = (m: Meeting) => {
    navigator.clipboard.writeText(m.meetLink);
    setCopiedMeetingId(m._id);
    toast('Meeting link copied!', 'success');
    setTimeout(() => setCopiedMeetingId(null), 2000);
  };

  // ── Cycle (Sprint) Actions ──────────────────────────────────────────────────
  const openCreateCycle = () => {
    setEditingCycle(null);
    setCycleName('');
    setCycleDescription('');
    const today = new Date();
    const twoWeeks = new Date(today.getTime() + 14 * 86400000);
    setCycleStartDate(today.toISOString().slice(0, 10));
    setCycleEndDate(twoWeeks.toISOString().slice(0, 10));
    setCycleStatus('upcoming');
    setShowCycleModal(true);
  };

  const openEditCycle = (c: Cycle) => {
    setEditingCycle(c);
    setCycleName(c.name);
    setCycleDescription(c.description || '');
    setCycleStartDate(c.startDate ? c.startDate.slice(0, 10) : '');
    setCycleEndDate(c.endDate ? c.endDate.slice(0, 10) : '');
    setCycleStatus(c.status);
    setShowCycleModal(true);
  };

  const setCyclePresetDuration = (days: number) => {
    const start = cycleStartDate ? new Date(cycleStartDate) : new Date();
    const end = new Date(start.getTime() + days * 86400000);
    setCycleEndDate(end.toISOString().slice(0, 10));
  };

  const saveCycle = async (e: FormEvent) => {
    e.preventDefault();
    if (!cycleName.trim() || !cycleStartDate || !cycleEndDate) return;
    try {
      setSubmittingCycle(true);
      const payload = {
        name: cycleName.trim(),
        description: cycleDescription.trim(),
        startDate: cycleStartDate,
        endDate: cycleEndDate,
        status: cycleStatus,
      };

      if (editingCycle) {
        const res = await cyclesApi.update(id, editingCycle._id, payload);
        if (res.success) {
          toast('Sprint cycle updated', 'success');
          setCycles((prev) => prev.map((c) => (c._id === editingCycle._id ? res.cycle : c)));
          setShowCycleModal(false);
          await load(true);
        }
      } else {
        const res = await cyclesApi.create(id, payload);
        if (res.success) {
          toast('Sprint cycle created', 'success');
          setCycles((prev) => [res.cycle, ...prev]);
          setShowCycleModal(false);
          await load(true);
        }
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to save sprint cycle', 'error');
    } finally {
      setSubmittingCycle(false);
    }
  };

  const handleStartSprintNow = async (cycleId: string) => {
    await runOptimistic({
      snapshot: () => cycles,
      apply: () => {
        setCycles((prev) => prev.map((c) => (c._id === cycleId ? { ...c, status: 'current' } : c)));
      },
      commit: () => cyclesApi.update(id, cycleId, { status: 'current' }),
      rollback: (prevCycles) => {
        setCycles(prevCycles);
      },
      onSuccess: (res) => {
        if (res.success) {
          toast('Sprint is now active! ⚡', 'success');
          void load(true);
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to start sprint'), 'error');
      },
    });
  };

  const openCompleteAndRolloverModal = (cycle: Cycle) => {
    setRolloverModalCycle(cycle);
    // Find next upcoming cycle if any
    const upcoming = cycles.find((c) => c._id !== cycle._id && (c.status === 'upcoming' || c.status === 'draft'));
    setRolloverTargetCycleId(upcoming ? upcoming._id : 'backlog');
  };

  const handleCompleteSprintWithRollover = async () => {
    if (!rolloverModalCycle) return;
    try {
      setSubmittingRollover(true);
      const targetId = rolloverTargetCycleId === 'backlog' ? null : rolloverTargetCycleId;
      const res = await cyclesApi.update(id, rolloverModalCycle._id, {
        status: 'completed',
        rolloverToCycleId: targetId,
      });

      if (res.success) {
        toast(
          res.rolloverCount && res.rolloverCount > 0
            ? `Sprint completed! Rolled over ${res.rolloverCount} unfinished tasks.`
            : 'Sprint completed! 🎉',
          'success'
        );
        triggerConfetti();
        setRolloverModalCycle(null);
        await load(true);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to complete sprint', 'error');
    } finally {
      setSubmittingRollover(false);
    }
  };

  const confirmDeleteCycle = async () => {
    if (!deleteCycleTarget) return;
    const target = deleteCycleTarget;
    await runOptimistic({
      snapshot: () => ({ prevCycles: cycles, target }),
      apply: () => {
        setCycles((prev) => prev.filter((c) => c._id !== target._id));
        setDeleteCycleTarget(null);
      },
      commit: () => cyclesApi.delete(id, target._id),
      rollback: (snap) => {
        setCycles(snap.prevCycles);
        setDeleteCycleTarget(snap.target);
      },
      onSuccess: (res) => {
        toast(res.message || 'Sprint cycle deleted', 'success');
        void load(true);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to delete cycle'), 'error');
      },
    });
  };

  // ── Feature Module Actions ──────────────────────────────────────────────────
  const openCreateModule = () => {
    setEditingModule(null);
    setModuleName('');
    setModuleDescription('');
    setModuleStatus('planned');
    setModuleStartDate('');
    setModuleTargetDate('');
    setModuleLead('');
    setShowModuleModal(true);
  };

  const openEditModule = (m: Module) => {
    setEditingModule(m);
    setModuleName(m.name);
    setModuleDescription(m.description || '');
    setModuleStatus(m.status);
    setModuleStartDate(m.startDate ? m.startDate.slice(0, 10) : '');
    setModuleTargetDate(m.targetDate ? m.targetDate.slice(0, 10) : '');
    const leadId = typeof m.lead === 'object' && m.lead ? m.lead._id : (m.lead || '');
    setModuleLead(leadId);
    setShowModuleModal(true);
  };

  const saveModule = async (e: FormEvent) => {
    e.preventDefault();
    if (!moduleName.trim()) return;
    try {
      setSubmittingModule(true);
      const payload = {
        name: moduleName.trim(),
        description: moduleDescription.trim(),
        status: moduleStatus,
        startDate: moduleStartDate || null,
        targetDate: moduleTargetDate || null,
        lead: moduleLead || null,
      };

      if (editingModule) {
        const res = await modulesApi.update(id, editingModule._id, payload);
        if (res.success) {
          toast('Feature module updated', 'success');
          setModules((prev) => prev.map((m) => (m._id === editingModule._id ? res.module : m)));
          setShowModuleModal(false);
          await load(true);
        }
      } else {
        const res = await modulesApi.create(id, payload);
        if (res.success) {
          toast('Feature module created', 'success');
          setModules((prev) => [res.module, ...prev]);
          setShowModuleModal(false);
          await load(true);
        }
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to save feature module', 'error');
    } finally {
      setSubmittingModule(false);
    }
  };

  const confirmDeleteModule = async () => {
    if (!deleteModuleTarget) return;
    const target = deleteModuleTarget;
    await runOptimistic({
      snapshot: () => ({ prevModules: modules, target }),
      apply: () => {
        setModules((prev) => prev.filter((m) => m._id !== target._id));
        setDeleteModuleTarget(null);
      },
      commit: () => modulesApi.delete(id, target._id),
      rollback: (snap) => {
        setModules(snap.prevModules);
        setDeleteModuleTarget(snap.target);
      },
      onSuccess: (res) => {
        toast(res.message || 'Feature module deleted', 'success');
        void load(true);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to delete module'), 'error');
      },
    });
  };

  // ── Project Docs & Wiki Actions ──────────────────────────────────────────
  const openCreateDoc = () => {
    setDocTitle('');
    setDocContent('');
    setDocTags([]);
    setDocTagInput('');
    setDocIsPinned(false);
    setShowNewDocModal(true);
  };

  const handleSaveNewDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    try {
      setSubmittingDoc(true);
      const res = await docsApi.create(id, {
        title: docTitle.trim(),
        content: docContent,
        tags: docTags,
        isPinned: docIsPinned,
      });
      if (res.success && res.doc) {
        toast('Document created! 📄', 'success');
        setDocs((prev) =>
          [res.doc, ...prev].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0))
        );
        setActiveDoc(res.doc);
        setIsEditingDoc(false);
        setShowNewDocModal(false);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to create document', 'error');
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleDuplicateDoc = async (doc: Doc) => {
    try {
      setSubmittingDoc(true);
      const res = await docsApi.create(id, {
        title: `${doc.title} (Copy)`,
        content: doc.content || '',
        tags: doc.tags || [],
        isPinned: false,
      });
      if (res.success && res.doc) {
        toast('Document duplicated! 📋', 'success');
        setDocs((prev) =>
          [res.doc, ...prev].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0))
        );
        setActiveDoc(res.doc);
        setDocTitle(res.doc.title);
        setDocContent(res.doc.content);
        setDocTags(res.doc.tags || []);
        setDocIsPinned(Boolean(res.doc.isPinned));
        setIsEditingDoc(false);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to duplicate document', 'error');
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleSelectDoc = (doc: Doc) => {
    setActiveDoc(doc);
    setDocTitle(doc.title);
    setDocContent(doc.content);
    setDocTags(doc.tags || []);
    setDocIsPinned(Boolean(doc.isPinned));
    setIsEditingDoc(false);
  };

  const handleStartEditingDoc = () => {
    if (!resolvedActiveDoc) return;
    setDocTitle(resolvedActiveDoc.title);
    setDocContent(resolvedActiveDoc.content);
    setDocTags(resolvedActiveDoc.tags || []);
    setDocIsPinned(Boolean(resolvedActiveDoc.isPinned));
    setIsEditingDoc(true);
  };

  const handleSaveActiveDoc = async () => {
    if (!resolvedActiveDoc || !docTitle.trim()) return;
    const currentDocId = resolvedActiveDoc._id;
    try {
      setSubmittingDoc(true);
      const res = await docsApi.update(id, currentDocId, {
        title: docTitle.trim(),
        content: docContent,
        tags: docTags,
        isPinned: docIsPinned,
      });
      if (res.success && res.doc) {
        toast('Document saved! 💾', 'success');
        setDocs((prev) =>
          prev
            .map((d) => (d._id === currentDocId ? res.doc : d))
            .sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0))
        );
        setActiveDoc(res.doc);
        setIsEditingDoc(false);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to save document', 'error');
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleTogglePinDoc = async (doc: Doc) => {
    const newPinned = !doc.isPinned;
    await runOptimistic({
      snapshot: () => ({ prevDocs: docs, prevActive: resolvedActiveDoc }),
      apply: () => {
        const optimisticDoc = { ...doc, isPinned: newPinned };
        setDocs((prev) =>
          prev
            .map((d) => (d._id === doc._id ? optimisticDoc : d))
            .sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0))
        );
        if (resolvedActiveDoc?._id === doc._id) setActiveDoc(optimisticDoc);
      },
      commit: () => docsApi.update(id, doc._id, { isPinned: newPinned }),
      rollback: (snap) => {
        setDocs(snap.prevDocs);
        if (snap.prevActive && snap.prevActive._id === doc._id) {
          setActiveDoc(snap.prevActive);
        }
      },
      onSuccess: (res) => {
        if (res.success && res.doc) {
          toast(newPinned ? 'Document pinned to top 📌' : 'Document unpinned', 'success');
          setDocs((prev) =>
            prev
              .map((d) => (d._id === doc._id ? res.doc : d))
              .sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0))
          );
          if (resolvedActiveDoc?._id === doc._id) setActiveDoc(res.doc);
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to toggle pin'), 'error');
      },
    });
  };

  const confirmDeleteDoc = async () => {
    if (!deleteDocTarget) return;
    const target = deleteDocTarget;
    const remaining = docs.filter((d) => d._id !== target._id);
    const wasActive = resolvedActiveDoc?._id === target._id;
    await runOptimistic({
      snapshot: () => ({
        prevDocs: docs,
        prevActive: resolvedActiveDoc,
        prevIsEditing: isEditingDoc,
        target,
      }),
      apply: () => {
        setDocs(remaining);
        if (wasActive) {
          setActiveDoc(remaining[0] || null);
          setIsEditingDoc(false);
        }
        setDeleteDocTarget(null);
      },
      commit: () => docsApi.delete(id, target._id),
      rollback: (snap) => {
        setDocs(snap.prevDocs);
        if (wasActive) {
          setActiveDoc(snap.prevActive || null);
          setIsEditingDoc(snap.prevIsEditing);
        }
        setDeleteDocTarget(snap.target);
      },
      onSuccess: (res) => {
        toast(res.message || 'Document deleted', 'success');
        if (wasActive && urlDocId === target._id) {
          updateProjectUrl({ doc: remaining[0]?._id || null });
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to delete document'), 'error');
      },
    });
  };

  const downloadDocMarkdown = (doc: Doc) => {
    const filename = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'document'}.md`;
    const blob = new Blob([doc.content || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast(`Downloaded ${filename}`, 'success');
  };

  const insertMarkdownSyntax = (
    prefix: string,
    suffix: string = '',
    textareaId: string = 'doc-editor-textarea'
  ) => {
    const textarea = document.getElementById(textareaId) as HTMLTextAreaElement | null;
    if (!textarea) {
      setDocContent((prev) => prev + prefix + suffix);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selection = docContent.substring(start, end);
    const replacement = prefix + (selection || 'text') + suffix;
    const updated = docContent.substring(0, start) + replacement + docContent.substring(end);
    setDocContent(updated);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selection ? selection.length : 4));
    }, 50);
  };

  // ── Client Intake & CRM Triage Actions ─────────────────────────────────────
  const copyPublicIntakeLink = () => {
    const url = `${window.location.origin}/intake/${id}`;
    navigator.clipboard.writeText(url);
    setCopiedIntakeLink(true);
    toast('Public client portal link copied! 📋', 'success');
    setTimeout(() => setCopiedIntakeLink(false), 2500);
  };

  const openConvertTicketModal = (ticket: IntakeTicket) => {
    setConvertTicketTarget(ticket);
    setConvertPriority(ticket.priority || 'medium');
    setConvertAssignees([]);
    setConvertDueDate('');
    setConvertCycle('');
    setConvertModule('');
  };

  const handleConvertTicketToTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!convertTicketTarget) return;
    try {
      setSubmittingConvert(true);
      const res = await intakeApi.convertToTask(id, convertTicketTarget._id, {
        priority: convertPriority,
        assignedTo: convertAssignees,
        dueDate: convertDueDate || undefined,
        cycle: convertCycle || undefined,
        module: convertModule || undefined,
      });
      if (res.success) {
        toast('Converted to active Kanban Task! 🚀', 'success');
        setIntakeTickets((prev) =>
          prev.map((t) => (t._id === convertTicketTarget._id ? res.ticket : t))
        );
        setPendingTicketsCount((prev) => Math.max(0, prev - 1));
        setConvertTicketTarget(null);
        await load(true);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to convert ticket', 'error');
    } finally {
      setSubmittingConvert(false);
    }
  };

  const openDeclineTicketModal = (ticket: IntakeTicket) => {
    setDeclineTicketTarget(ticket);
    setDeclineReason('');
  };

  const handleDeclineTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!declineTicketTarget) return;
    try {
      setSubmittingDecline(true);
      const res = await intakeApi.updateStatus(id, declineTicketTarget._id, {
        status: 'declined',
        declineReason: declineReason.trim() || undefined,
      });
      if (res.success) {
        toast('Ticket marked as declined', 'success');
        setIntakeTickets((prev) =>
          prev.map((t) => (t._id === declineTicketTarget._id ? res.ticket : t))
        );
        setPendingTicketsCount((prev) => Math.max(0, prev - 1));
        setDeclineTicketTarget(null);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to decline ticket', 'error');
    } finally {
      setSubmittingDecline(false);
    }
  };

  const confirmDeleteTicket = async () => {
    if (!deleteTicketTarget) return;
    try {
      const res = await intakeApi.delete(id, deleteTicketTarget._id);
      toast(res.message || 'Ticket deleted', 'success');
      setIntakeTickets((prev) => prev.filter((t) => t._id !== deleteTicketTarget._id));
      if (deleteTicketTarget.status === 'pending_review') {
        setPendingTicketsCount((prev) => Math.max(0, prev - 1));
      }
      setDeleteTicketTarget(null);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to delete ticket', 'error');
    }
  };

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return docs.filter((d) => {
      const matchesSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        Boolean(d.content && d.content.toLowerCase().includes(q)) ||
        Boolean(d.tags && d.tags.some((tg) => tg.toLowerCase().includes(q))) ||
        Boolean(d.createdBy?.name && d.createdBy.name.toLowerCase().includes(q));
      const matchesTag = !docTagFilter || (d.tags && d.tags.includes(docTagFilter));
      return matchesSearch && matchesTag;
    });
  }, [docs, docSearch, docTagFilter]);

  const allDocTags = useMemo(() => {
    const set = new Set<string>();
    docs.forEach((d) => d.tags?.forEach((t) => set.add(t)));
    return Array.from(set);
  }, [docs]);

  const filteredTickets = useMemo(() => {
    return intakeTickets.filter((t) => {
      const matchesStatus = ticketStatusFilter === 'all' || t.status === ticketStatusFilter;
      const matchesCategory = ticketCategoryFilter === 'all' || t.category === ticketCategoryFilter;
      const matchesSearch = !ticketSearch.trim() ||
        t.title.toLowerCase().includes(ticketSearch.toLowerCase()) ||
        t.description.toLowerCase().includes(ticketSearch.toLowerCase()) ||
        t.clientName.toLowerCase().includes(ticketSearch.toLowerCase()) ||
        t.clientEmail.toLowerCase().includes(ticketSearch.toLowerCase()) ||
        (t.company && t.company.toLowerCase().includes(ticketSearch.toLowerCase()));
      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [intakeTickets, ticketStatusFilter, ticketCategoryFilter, ticketSearch]);

  const openCreateTask = useCallback((defaultDueDate?: string | React.MouseEvent) => {
    setEditingTask(null);
    setTaskForm({
      ...EMPTY_TASK_FORM,
      dueDate: typeof defaultDueDate === 'string' ? defaultDueDate : '',
    });
    setNewChecklistTitle('');
    setNewTagInput('');
    setIsTagDeleteMode(false);
    setShowTaskModal(true);
  }, []);

  const openEditTask = useCallback((task: Task) => {
    setEditingTask(task);
    setTaskForm({
      title:          task.title,
      description:    task.description ?? '',
      priority:       task.priority,
      dueDate:        dueDayKey(task),
      dueTime:        task.dueTime || '',
      dueTimezone:    task.dueTimezone || '',
      assignedTo:     getTaskAssignees(task).map((u) => u._id),
      status:         task.status,
      tags:           task.tags ? [...task.tags] : [],
      checklist:      task.checklist ? task.checklist.map((c) => ({ ...c })) : [],
      estimatedHours: task.estimatedHours ?? 0,
      cycle:          typeof task.cycle === 'object' && task.cycle ? task.cycle._id : (typeof task.cycle === 'string' ? task.cycle : ''),
      module:         typeof task.module === 'object' && task.module ? task.module._id : (typeof task.module === 'string' ? task.module : ''),
      blockedBy:      (task.blockedBy || []).map((b) => (typeof b === 'string' ? b : (b as { _id: string })._id)),
    });
    setNewChecklistTitle('');
    setNewTagInput('');
    setIsTagDeleteMode(false);
    setShowTaskModal(true);
  }, []);

  // Global project keyboard shortcuts (Esc, N)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        setIsTagDeleteMode(false);
      setShowTaskModal(false);
        setIsTagDeleteMode(false);
        setEditingTask(null);
        setShowMemberModal(false);
        setDeleteTaskTarget(null);
        setCommentTask(null);
      } else if (e.key.toLowerCase() === 'n' && !isInput && !showTaskModal && !commentTask && !showMemberModal) {
        if (myRole === 'admin') {
          e.preventDefault();
          openCreateTask();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showTaskModal, commentTask, showMemberModal, myRole, openCreateTask]);

  // ── Task helpers ────────────────────────────────────────────────────────────

  const filteredTasks = tasks.filter((t) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = t.title.toLowerCase().includes(q);
      const matchDesc  = t.description ? t.description.toLowerCase().includes(q) : false;
      if (!matchTitle && !matchDesc) return false;
    }
    if (onlyMyTasks) {
      const assignees = getTaskAssignees(t);
      const isAssignedToMe = user?._id ? assignees.some((u) => u._id === user._id) : false;
      if (!isAssignedToMe) return false;
    }
    if (filterPriority && t.priority !== filterPriority) {
      return false;
    }
    if (filterAssignee) {
      const assignees = getTaskAssignees(t);
      if (filterAssignee === 'unassigned') {
        if (assignees.length > 0) return false;
      } else if (!assignees.some((u) => u._id === filterAssignee)) {
        return false;
      }
    }
    if (filterCycle) {
      if (filterCycle === 'unassigned') {
        if (t.cycle) return false;
      } else {
        const cId = typeof t.cycle === 'object' && t.cycle ? t.cycle._id : t.cycle;
        if (cId !== filterCycle) return false;
      }
    }
    if (filterModule) {
      if (filterModule === 'unassigned') {
        if (t.module) return false;
      } else {
        const mId = typeof t.module === 'object' && t.module ? t.module._id : t.module;
        if (mId !== filterModule) return false;
      }
    }
    return true;
  });

  /** Recompute task stats locally based on filtered tasks so the board header counts update instantly */
  const tasksByStatus = STATUS_COLS.reduce<Record<string, Task[]>>((acc, col) => {
    acc[col.key] = filteredTasks.filter((t) => t.status === col.key);
    return acc;
  }, {});

  const addChecklistItem = () => {
    const title = newChecklistTitle.trim();
    if (!title) return;
    setTaskForm((prev) => ({
      ...prev,
      checklist: [...prev.checklist, { title, completed: false }],
    }));
    setNewChecklistTitle('');
  };

  const toggleChecklistItem = (idx: number) => {
    setTaskForm((prev) => ({
      ...prev,
      checklist: prev.checklist.map((item, i) =>
        i === idx ? { ...item, completed: !item.completed } : item
      ),
    }));
  };

  const removeChecklistItem = (idx: number) => {
    setTaskForm((prev) => ({
      ...prev,
      checklist: prev.checklist.filter((_, i) => i !== idx),
    }));
  };

  // Unique available tags for THIS specific project (case-insensitive deduplication)
  const availableTags = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();

    const pushUnique = (raw: string) => {
      if (!raw) return;
      const clean = raw.trim().replace(/^#/, '');
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(clean);
      }
    };

    DEFAULT_TAG_PRESETS.forEach(pushUnique);
    projectTags.forEach(pushUnique);
    (project?.tags || []).forEach(pushUnique);

    return list;
  }, [projectTags, project?.tags]);

  const addTag = async (tag: string) => {
    const clean = tag.trim().replace(/^#/, '');
    if (!clean) return;
    const lower = clean.toLowerCase();

    const isAlreadySelected = taskForm.tags.some((t) => t.trim().toLowerCase() === lower);
    const isAlreadyInProject = projectTags.some((t) => t.trim().toLowerCase() === lower);

    if (isAlreadyInProject) {
      if (!isAlreadySelected) {
        setTaskForm((prev) => ({ ...prev, tags: [...prev.tags, clean] }));
      }
      setNewTagInput('');
      return;
    }

    await runOptimistic({
      snapshot: () => ({
        prevTaskTags: taskForm.tags,
        prevProjectTags: projectTags,
        prevInput: newTagInput,
      }),
      apply: () => {
        if (!isAlreadySelected) {
          setTaskForm((prev) => ({ ...prev, tags: [...prev.tags, clean] }));
        }
        setProjectTags((prev) => [...prev, clean]);
        setNewTagInput('');
      },
      commit: () => projectsApi.addTag(id, clean),
      rollback: (snap) => {
        setTaskForm((prev) => ({ ...prev, tags: snap.prevTaskTags }));
        setProjectTags(snap.prevProjectTags);
        setNewTagInput(snap.prevInput);
      },
      onSuccess: (res) => {
        if (res.success && res.tags) {
          setProjectTags(res.tags);
        }
      },
      onError: (err) => {
        console.error('Failed to save custom tag to project:', err);
        toast(getErrorMessage(err, 'Failed to save custom tag'), 'error');
      },
    });
  };

  const toggleTag = (tag: string) => {
    const lower = tag.trim().toLowerCase();
    const isSelected = taskForm.tags.some((t) => t.trim().toLowerCase() === lower);
    if (isSelected) {
      removeTag(tag);
    } else {
      addTag(tag);
    }
  };

  const removeTag = (tag: string) => {
    const lower = tag.trim().toLowerCase();
    setTaskForm((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t.trim().toLowerCase() !== lower),
    }));
  };

  const handleDeleteTaglineFromDb = (tag: string) => {
    const clean = tag.trim().replace(/^#/, '');
    if (!clean) return;
    setDeleteTagTarget(clean);
  };

  const confirmDeleteTagline = async () => {
    if (!deleteTagTarget) return;
    const clean = deleteTagTarget;
    const lower = clean.toLowerCase();
    setIsDeletingItem(true);
    try {
      await runOptimistic({
        snapshot: () => ({
          prevProjectTags: projectTags,
          prevProject: project,
          prevTaskTags: taskForm.tags,
          prevTasks: tasks,
          target: clean,
        }),
        apply: () => {
          setProjectTags((prev) => prev.filter((t) => t.trim().toLowerCase() !== lower));
          if (project?.tags) {
            setProject((prev) =>
              prev ? { ...prev, tags: (prev.tags || []).filter((t) => t.trim().toLowerCase() !== lower) } : null
            );
          }
          setTaskForm((prev) => ({
            ...prev,
            tags: prev.tags.filter((t) => t.trim().toLowerCase() !== lower),
          }));
          setTasks((prev) =>
            prev.map((t) => ({
              ...t,
              tags: (t.tags || []).filter((tg) => tg.trim().toLowerCase() !== lower),
            }))
          );
          setDeleteTagTarget(null);
        },
        commit: () => projectsApi.deleteTag(id, clean),
        rollback: (snap) => {
          setProjectTags(snap.prevProjectTags);
          setProject(snap.prevProject);
          setTaskForm((prev) => ({ ...prev, tags: snap.prevTaskTags }));
          setTasks(snap.prevTasks);
          setDeleteTagTarget(snap.target);
        },
        onSuccess: (res) => {
          if (res.success) {
            toast(`Tagline "${clean}" deleted from database`, 'success');
          }
        },
        onError: (err) => {
          console.error(err);
          toast(getErrorMessage(err, 'Failed to delete tagline'), 'error');
        },
      });
    } finally {
      setIsDeletingItem(false);
    }
  };

  const exportTasksCSV = () => {
    if (!tasks || tasks.length === 0) {
      toast('No tasks to export', 'error');
      return;
    }

    const headers = [
      'Title',
      'Status',
      'Priority',
      'Assignee Name',
      'Assignee Email',
      'Due Date',
      'Subtasks Completed',
      'Subtasks Total',
      'Tags',
      'Created Date',
    ];

    const escapeCSV = (val: string | number | boolean | null | undefined): string => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = tasks.map((t) => {
      const assignees = getTaskAssignees(t);
      const assigneeName = assignees.length > 0 ? assignees.map((u) => u.name).join('; ') : 'Unassigned';
      const assigneeEmail = assignees.length > 0 ? assignees.map((u) => u.email).join('; ') : 'N/A';
      const dueDate = t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : 'None';
      const checklistDone = t.checklist ? t.checklist.filter((c) => c.completed).length : 0;
      const checklistTotal = t.checklist ? t.checklist.length : 0;
      const tagsStr = (t.tags || []).join('; ');
      const createdDate = new Date(t.createdAt).toLocaleDateString('en-IN');

      return [
        escapeCSV(t.title),
        escapeCSV(t.status),
        escapeCSV(t.priority),
        escapeCSV(assigneeName),
        escapeCSV(assigneeEmail),
        escapeCSV(dueDate),
        escapeCSV(checklistDone),
        escapeCSV(checklistTotal),
        escapeCSV(tagsStr),
        escapeCSV(createdDate),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `${(project?.name || 'project').toLowerCase().replace(/\s+/g, '_')}_tasks_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast('Tasks exported to CSV');
  };

  /** Deadline zone default: the first assignee's zone, else the viewer's. */
  const defaultDueZone = (assigneeIds: string[]) => {
    const first = members.find((m) => assigneeIds.includes(m.user._id) && m.user.timezone);
    return first?.user.timezone || browserTimeZone();
  };

  const saveTask = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      ...taskForm,
      assignedTo: taskForm.assignedTo.length > 0 ? taskForm.assignedTo : undefined,
      dueDate:    taskForm.dueDate    || undefined,
      dueTime:    taskForm.dueDate && taskForm.dueTime ? taskForm.dueTime : null,
      dueTimezone: taskForm.dueDate && taskForm.dueTime
        ? (taskForm.dueTimezone || defaultDueZone(taskForm.assignedTo))
        : null,
      cycle:      taskForm.cycle      || null,
      module:     taskForm.module     || null,
    };
    try {
      if (editingTask) {
        const res = await tasksApi.update(id, editingTask._id, payload);
        toast('Task updated');
        setTasks((prev) => prev.map((t) => (t._id === editingTask._id ? res.task : t)));
      } else {
        const res = await tasksApi.create(id, payload);
        toast('Task created');
        setTasks((prev) => [res.task, ...prev]);
      }
      if (taskForm.tags && taskForm.tags.length > 0) {
        setProjectTags((prev) => {
          const list = [...prev];
          taskForm.tags.forEach((t) => {
            const clean = t.trim().replace(/^#/, '');
            if (!list.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
              list.push(clean);
            }
          });
          return list;
        });
      }
      setIsTagDeleteMode(false);
      setShowTaskModal(false);
      setEditingTask(null);
      setTaskForm(EMPTY_TASK_FORM);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save task', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    const prevTask = tasks.find((t) => t._id === taskId);
    if (!prevTask || prevTask.status === status) return;

    await runOptimistic({
      snapshot: () => prevTask.status,
      apply: () => {
        setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status } : t)));
        if (commentTask && commentTask._id === taskId) {
          setCommentTask((prev) => (prev ? { ...prev, status } : null));
        }
        if (status === 'done') {
          toast('Task completed! 🎉');
          triggerConfetti();
        }
      },
      commit: () => tasksApi.update(id, taskId, { status }),
      rollback: (prevStatus) => {
        setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status: prevStatus } : t)));
        if (commentTask && commentTask._id === taskId) {
          setCommentTask((prev) => (prev ? { ...prev, status: prevStatus } : null));
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update'), 'error');
      },
    });
  };

  const handleChecklistUpdate = async (taskId: string, newChecklist: ChecklistItem[]) => {
    const prevTask = tasks.find((t) => t._id === taskId);
    await runOptimistic({
      snapshot: () => ({
        prevChecklist: prevTask?.checklist || [],
        prevCommentTask: commentTask,
      }),
      apply: () => {
        setTasks((prev) =>
          prev.map((t) => (t._id === taskId ? { ...t, checklist: newChecklist } : t))
        );
        if (commentTask && commentTask._id === taskId) {
          setCommentTask((prev) => (prev ? { ...prev, checklist: newChecklist } : null));
        }
      },
      commit: () => tasksApi.update(id, taskId, { checklist: newChecklist }),
      rollback: (snap) => {
        setTasks((prev) =>
          prev.map((t) => (t._id === taskId ? { ...t, checklist: snap.prevChecklist } : t))
        );
        if (snap.prevCommentTask && snap.prevCommentTask._id === taskId) {
          setCommentTask(snap.prevCommentTask);
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update subtasks'), 'error');
      },
    });
  };

  const confirmDeleteTask = async () => {
    if (!deleteTaskTarget) return;
    const target = deleteTaskTarget;
    const targetId = target._id;
    await runOptimistic({
      snapshot: () => ({
        prevTasks: tasks,
        prevCommentTask: commentTask,
        target,
      }),
      apply: () => {
        setTasks((prev) => prev.filter((t) => t._id !== targetId));
        if (commentTask && commentTask._id === targetId) {
          setCommentTask(null);
        }
        setDeleteTaskTarget(null);
      },
      commit: () => tasksApi.delete(id, targetId),
      rollback: (snap) => {
        setTasks(snap.prevTasks);
        setCommentTask(snap.prevCommentTask);
        setDeleteTaskTarget(snap.target);
      },
      onSuccess: (res) => {
        toast(res.message || 'Task deleted');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to delete'), 'error');
      },
    });
  };

  // ── Member helpers ──────────────────────────────────────────────────────────

  const openAddMemberModal = () => {
    setMemberForm({ email: '', role: 'member' });
    setMemberSearchQuery('');
    setDebouncedSearchQuery('');
    setMemberCandidates([]);
    setSelectedCandidate(null);
    setCandidateDropdownOpen(false);
    setShowMemberModal(true);
  };

  // Debounce member search query (300ms)
  useEffect(() => {
    if (!memberSearchQuery.trim()) {
      const resetTimer = setTimeout(() => {
        setDebouncedSearchQuery('');
        setMemberCandidates([]);
        setCandidateDropdownOpen(false);
        setIsSearchingCandidates(false);
      }, 0);
      return () => clearTimeout(resetTimer);
    }
    const timer = setTimeout(() => {
      setIsSearchingCandidates(true);
      setDebouncedSearchQuery(memberSearchQuery.trim());
      setIsSearchingCandidates(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [memberSearchQuery]);

  // Fetch candidates from backend only when debounced query is present
  useEffect(() => {
    if (!debouncedSearchQuery || !showMemberModal) {
      const resetTimer = setTimeout(() => {
        setMemberCandidates([]);
        setCandidateDropdownOpen(false);
      }, 0);
      return () => clearTimeout(resetTimer);
    }
    let active = true;
    const startTimer = setTimeout(() => {
      if (active) setLoadingCandidates(true);
    }, 0);
    projectsApi.getCandidates(id, debouncedSearchQuery)
      .then((res) => {
        if (active && res.success && res.candidates) {
          setMemberCandidates(res.candidates);
          setCandidateDropdownOpen(true);
        }
      })
      .catch((err) => {
        console.error('Failed to search candidate members:', err);
      })
      .finally(() => {
        if (active) setLoadingCandidates(false);
      });
    return () => {
      active = false;
      clearTimeout(startTimer);
    };
  }, [debouncedSearchQuery, showMemberModal, id]);

  // Close candidate dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (candidateDropdownRef.current && !candidateDropdownRef.current.contains(e.target as Node)) {
        setCandidateDropdownOpen(false);
      }
    };
    if (candidateDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [candidateDropdownOpen]);

  const activeMatchedCandidate = useMemo(() => {
    if (selectedCandidate) return selectedCandidate;
    const query = memberForm.email.trim().toLowerCase();
    if (!query) return null;
    return memberCandidates.find((c) => c.email.toLowerCase() === query) || null;
  }, [selectedCandidate, memberCandidates, memberForm.email]);

  const addMember = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!memberForm.email.trim()) return;

    // Check if target user has privacy set to 'nobody'
    const matched = memberCandidates.find(
      (c) => c.email.toLowerCase() === memberForm.email.trim().toLowerCase()
    );
    if (matched && matched.projectAddPrivacy === 'nobody') {
      toast(`${matched.name}'s privacy settings do not allow anyone to add them to projects.`, 'error');
      return;
    }
    if (matched && matched.isAlreadyMember) {
      toast(`${matched.name} is already a member of this project.`, 'error');
      return;
    }
    if (matched && matched.isPendingInvitation) {
      toast(`An invitation is already pending for ${matched.name}.`, 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await projectsApi.addMember(id, memberForm);
      if (res.requiresApproval) {
        toast(res.message || 'Invitation request sent! They will be added once they accept.', 'success');
      } else {
        toast('Member added successfully! 🎉', 'success');
      }
      setShowMemberModal(false);
      setMemberForm({ email: '', role: 'member' });
      setMemberSearchQuery('');
      setDebouncedSearchQuery('');
      setSelectedCandidate(null);
      setMemberCandidates([]);
      setCandidateDropdownOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add member', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelProjectInvite = (invId: string) => {
    const inv = projectInvitations.find((i) => i._id === invId);
    if (inv) setCancelInviteTarget(inv);
  };

  const confirmCancelProjectInvite = async () => {
    if (!cancelInviteTarget) return;
    const target = cancelInviteTarget;
    const invId = target._id;
    setRespondingInviteId(invId);
    setIsDeletingItem(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevInvitations: projectInvitations, target }),
        apply: () => {
          setProjectInvitations((prev) => prev.filter((i) => i._id !== invId));
          setCancelInviteTarget(null);
        },
        commit: () => projectsApi.cancelInvitation(invId),
        rollback: (snap) => {
          setProjectInvitations(snap.prevInvitations);
          setCancelInviteTarget(snap.target);
        },
        onSuccess: () => {
          toast('Invitation revoked successfully', 'success');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to cancel invitation'), 'error');
        },
      });
    } finally {
      setRespondingInviteId(null);
      setIsDeletingItem(false);
    }
  };

  const handleResendProjectInvite = async (invId: string) => {
    setRespondingInviteId(invId);
    try {
      await projectsApi.resendInvitation(invId);
      toast('Invitation reminder notification sent! ✉️', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to resend invitation', 'error');
    } finally {
      setRespondingInviteId(null);
    }
  };

  const saveRoleChange = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingMember) return;
    const target = editingMember;
    const ownerId = typeof project?.createdBy === 'object' ? project?.createdBy?._id : project?.createdBy;
    if (target.user?._id === ownerId && target.role !== 'admin') {
      toast('The project creator/owner cannot be demoted', 'error');
      return;
    }
    setSaving(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevMembers: members, prevEditing: target }),
        apply: () => {
          setMembers((prev) =>
            prev.map((m) => (m.user?._id === target.user._id ? { ...m, role: target.role } : m))
          );
          setEditingMember(null);
        },
        commit: () => projectsApi.updateMemberRole(id, target.user._id, { role: target.role }),
        rollback: (snap) => {
          setMembers(snap.prevMembers);
          setEditingMember(snap.prevEditing);
        },
        onSuccess: () => {
          toast('Role updated');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to update role'), 'error');
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const removeMember = async (uid: string) => {
    const mem = members.find((m) => m.user?._id === uid);
    if (mem) {
      setRemoveMemberTarget(mem);
    }
  };

  const confirmRemoveMember = async () => {
    if (!removeMemberTarget) return;
    const target = removeMemberTarget;
    const uid = target.user._id;
    const ownerId = typeof project?.createdBy === 'object' ? project?.createdBy?._id : project?.createdBy;
    if (uid === ownerId) {
      toast('The project creator/owner cannot be removed from the project', 'error');
      setRemoveMemberTarget(null);
      return;
    }
    setIsDeletingItem(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevMembers: members, target }),
        apply: () => {
          setMembers((prev) => prev.filter((m) => m.user?._id !== uid));
          setRemoveMemberTarget(null);
        },
        commit: () => projectsApi.removeMember(id, uid),
        rollback: (snap) => {
          setMembers(snap.prevMembers);
          setRemoveMemberTarget(snap.target);
        },
        onSuccess: () => {
          toast('Member removed successfully');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to remove'), 'error');
        },
      });
    } finally {
      setIsDeletingItem(false);
    }
  };

  // ── Loading state ───────────────────────────────────────────────────────────

  const isSuperAdminView = isAuthorizedSuperAdminAccount(user);

  if (loading) return (
    <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)' }}>
      <BoardSkeleton />
    </div>
  );

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)', position: 'relative' }}>
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 48px', overflowX: 'clip', display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 1 }}>

        <div className="animate-fade-in" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>

          {/* ── Header ── */}
          <div style={{ marginBottom: 24 }}>
            <Link href={isSuperAdminView ? '/admin/projects' : '/projects'} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: 'var(--color-text-muted)', textDecoration: 'none', marginBottom: 16, transition: 'color 0.15s' }}
                        onMouseEnter={(e) => ((e.currentTarget as HTMLAnchorElement).style.color = 'var(--color-text)')}
                        onMouseLeave={(e) => ((e.currentTarget as HTMLAnchorElement).style.color = 'var(--color-text-muted)')}>
              <ArrowLeft size={14} /> {isSuperAdminView ? 'Back to Workspaces' : 'Back to Projects'}
            </Link>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
                <div style={{ width: 12, height: 12, borderRadius: '50%', background: project?.color ?? 'var(--color-primary)', flexShrink: 0 }} />
                <h1 className="tf-page-title">{project?.name}</h1>
                <Badge variant="secondary" className={`badge badge-${myRole} h-auto`}>
                  {project && (typeof project.createdBy === 'object' ? project.createdBy?._id : project.createdBy) === user?._id ? 'Owner' : myRole}
                </Badge>
                {project?.hasActiveSubscription === false && (
                  <Badge
                    className="h-auto"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                      fontWeight: 500,
                      padding: '2px 10px',
                      borderRadius: 999,
                      background: 'var(--color-danger-bg)',
                      color: 'var(--color-danger-text)',
                      border: 'none',
                    }}
                  >
                    <Lock size={12} /> Subscription Inactive
                  </Badge>
                )}
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {project?.hasActiveSubscription === false && myRole === 'admin' && (
                  <Button
                    render={<Link href="/billing" />}
                    variant="outline"
                    size="lg"
                    className="gap-2 px-4 no-underline"
                  >
                    <Lock size={14} /> Upgrade to Unlock
                  </Button>
                )}
                {project?.hasActiveSubscription !== false && (
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={exportTasksCSV}
                    className="gap-2 px-4"
                    title="Export all project tasks to CSV"
                  >
                    <Download size={16} /> Export CSV
                  </Button>
                )}
                {myRole === 'admin' && project?.hasActiveSubscription !== false && (
                  <>
                    <Button variant="outline" size="lg" onClick={openAddMemberModal} className="gap-2 px-4">
                      <UserPlus size={16} /> Add Member
                    </Button>
                    <Button size="lg" onClick={openCreateTask} className="gap-2 px-4">
                      <Plus size={16} /> Add Task
                    </Button>
                  </>
                )}
              </div>
            </div>
            {project?.description && (
              <p style={{ marginTop: 8, color: 'var(--color-text-muted)', fontSize: 14, lineHeight: 1.6, maxWidth: 800 }}>{project.description}</p>
            )}
          </div>

          {/* ── Tabs ── */}
          <div className="tf-tabs-bar">
            {(['board', 'list', 'calendar', 'graph', 'cycles', 'modules', 'docs', 'triage', 'meetings', 'members'] as const).map((t) => {
              const activeCount = t === 'cycles'
                ? cycles.filter(c => c.status === 'current').length
                : t === 'modules'
                ? modules.filter(m => m.status === 'in_progress').length
                : t === 'triage'
                ? pendingTicketsCount
                : null;
              return (
                <Link
                  key={t}
                  href={buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    tab: t === 'board' ? null : t,
                  })}
                  className="tf-tab-btn"
                  style={{
                    textDecoration: 'none',
                    fontSize: 14,
                    fontWeight: 500,
                    textTransform: 'capitalize',
                    color: tab === t ? 'var(--color-primary)' : 'var(--color-text-muted)',
                    borderBottom: tab === t ? '2px solid var(--color-primary)' : '2px solid transparent',
                    marginBottom: -1,
                    transition: 'color 0.15s, border-color 0.15s',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t === 'graph' && <GitBranch size={14} color="currentColor" />}
                  {t === 'cycles' && <Zap size={14} color="currentColor" />}
                  {t === 'modules' && <Package size={14} color="currentColor" />}
                  {t === 'docs' && <BookOpen size={14} color="currentColor" />}
                  {t === 'triage' && <Inbox size={14} color="currentColor" />}
                  <span>{t}</span>
                  {activeCount !== null && activeCount > 0 && (
                    <span style={{
                      fontSize: 12,
                      padding: '0 8px',
                      borderRadius: 999,
                      background: t === 'triage' ? 'var(--color-warning-bg)' : 'var(--color-primary-soft)',
                      color: t === 'triage' ? 'var(--color-warning-text)' : 'var(--color-primary)',
                      fontWeight: 500
                    }}>
                      {activeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* ── Search & Filter Bar (shown on Board, List & Calendar tabs) ── */}
          {(tab === 'board' || tab === 'list' || tab === 'calendar') && (
            <Card
              className="flex-row ring-0"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
                marginBottom: 24,
                padding: '12px 16px',
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 12,
                boxShadow: 'var(--shadow-card)',
              }}
            >
              {/* Search input */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '8px 12px',
                  minWidth: 0,
                  width: '100%',
                  flex: '1 1 200px',
                  maxWidth: 340,
                }}
              >
                <Search size={16} color="var(--color-text-muted)" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks by title or details…"
                  aria-label="Search tasks"
                  className="h-auto w-full border-0 bg-transparent p-0 text-sm md:text-sm shadow-none focus-visible:ring-0"
                  style={{ color: 'var(--color-text)' }}
                />
                {searchQuery && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="text-muted-foreground"
                  >
                    <X size={14} />
                  </Button>
                )}
              </div>

              {/* Only My Tasks toggle */}
              <Link
                href={buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                  mine: onlyMyTasks ? null : '1',
                })}
                style={{
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 14,
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'background-color 0.15s, border-color 0.15s, color 0.15s',
                  background: onlyMyTasks ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                  border: onlyMyTasks ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                  color: onlyMyTasks ? 'var(--color-primary)' : 'var(--color-text-muted)',
                }}
              >
                {user?.avatar ? (
                  <Avatar className="size-4 after:hidden">
                    <AvatarImage src={user.avatar} alt="Me" />
                  </Avatar>
                ) : (
                  <User size={14} color="currentColor" />
                )}
                My Tasks
              </Link>

              {/* Priority filter */}
              <NativeSelect
                size="sm"
                value={filterPriority}
                onChange={(e) => updateProjectUrl({ priority: e.target.value || null })}
                aria-label="Filter by priority"
                style={{
                  fontSize: 14,
                  background: filterPriority ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                  borderColor: filterPriority ? 'var(--color-primary)' : 'var(--color-border)',
                  color: filterPriority ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  cursor: 'pointer',
                }}
              >
                <NativeSelectOption value="">All Priorities</NativeSelectOption>
                {PRIORITIES.map((p) => (
                  <NativeSelectOption key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)} Priority
                  </NativeSelectOption>
                ))}
              </NativeSelect>

              {/* Assignee filter */}
              {members.length > 0 && (
                <NativeSelect
                  size="sm"
                  value={filterAssignee}
                  onChange={(e) => updateProjectUrl({ assignee: e.target.value || null })}
                  aria-label="Filter by assignee"
                  style={{
                    fontSize: 14,
                    background: filterAssignee ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                    borderColor: filterAssignee ? 'var(--color-primary)' : 'var(--color-border)',
                    color: filterAssignee ? 'var(--color-primary)' : 'var(--color-text-muted)',
                    cursor: 'pointer',
                  }}
                >
                  <NativeSelectOption value="">All Assignees</NativeSelectOption>
                  <NativeSelectOption value="unassigned">Unassigned</NativeSelectOption>
                  {members.map((m) => (
                    <NativeSelectOption key={m.user._id} value={m.user._id}>
                      {m.user.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}

              {/* Sprint Cycle filter */}
              {cycles.length > 0 && (
                <NativeSelect
                  size="sm"
                  value={filterCycle}
                  onChange={(e) => updateProjectUrl({ cycle: e.target.value || null })}
                  aria-label="Filter by sprint"
                  style={{
                    fontSize: 14,
                    background: filterCycle ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                    borderColor: filterCycle ? 'var(--color-primary)' : 'var(--color-border)',
                    color: filterCycle ? 'var(--color-primary)' : 'var(--color-text-muted)',
                    cursor: 'pointer',
                  }}
                >
                  <NativeSelectOption value="">All Sprints</NativeSelectOption>
                  <NativeSelectOption value="unassigned">No Sprint (Backlog)</NativeSelectOption>
                  {cycles.map((c) => (
                    <NativeSelectOption key={c._id} value={c._id}>
                      ⚡ {c.name} ({c.status === 'current' ? 'Active' : c.status})
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}

              {/* Feature Module filter */}
              {modules.length > 0 && (
                <NativeSelect
                  size="sm"
                  value={filterModule}
                  onChange={(e) => updateProjectUrl({ module: e.target.value || null })}
                  aria-label="Filter by module"
                  style={{
                    fontSize: 14,
                    background: filterModule ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                    borderColor: filterModule ? 'var(--color-primary)' : 'var(--color-border)',
                    color: filterModule ? 'var(--color-primary)' : 'var(--color-text-muted)',
                    cursor: 'pointer',
                  }}
                >
                  <NativeSelectOption value="">All Modules</NativeSelectOption>
                  <NativeSelectOption value="unassigned">No Module</NativeSelectOption>
                  {modules.map((m) => (
                    <NativeSelectOption key={m._id} value={m._id}>
                      📦 {m.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}

              {/* Clear filters & match count */}
              {isFiltering && (
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    Showing {filteredTasks.length} of {tasks.length}
                  </span>
                  <Link
                    href={resetFiltersHref}
                    onClick={() => setSearchQuery('')}
                    style={{
                      textDecoration: 'none',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'var(--color-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '4px 8px',
                      borderRadius: 8,
                    }}
                  >
                    <X size={12} /> Clear filters
                  </Link>
                </div>
              )}
            </Card>
          )}

          {/* ══ Masked / Locked Banner for Inactive Subscriptions ══ */}
          {project?.hasActiveSubscription === false && (
            <Card className="flex-row ring-0" style={{
              marginBottom: 24,
              padding: 24,
              borderRadius: 12,
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              flexWrap: 'wrap',
              boxShadow: 'var(--shadow-card)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{
                  width: 40,
                  height: 40,
                  borderRadius: 8,
                  background: 'var(--color-danger-bg)',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <Lock size={18} color="var(--color-danger)" />
                </div>
                <div>
                  <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
                    Project Data Masked & Locked
                  </h4>
                  <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: '4px 0 0', maxWidth: 640 }}>
                    {myRole === 'admin'
                      ? 'This project requires an active subscription from a project admin or owner. Task descriptions and editing capabilities are masked until upgraded.'
                      : 'This project is currently locked because neither the project owner nor any administrator has an active subscription. Please ask the project administrator to renew.'}
                  </p>
                </div>
              </div>
              {myRole === 'admin' && (
                <Button
                  render={<Link href="/billing" />}
                  size="lg"
                  className="gap-2 px-4 no-underline"
                >
                  Upgrade Subscription <ArrowRight size={14} />
                </Button>
              )}
            </Card>
          )}

          <SmoothFilterContainer
            filterKey={`${tab}|${filterPriority}|${filterAssignee}|${filterCycle}|${filterModule}|${onlyMyTasks ? '1' : '0'}|${urlSearch}`}
          >
            {/* ══ Board view ══ */}
            {tab === 'board' && (
              <BoardTab
                tasksByStatus={tasksByStatus as Record<TaskStatus, Task[]>}
                isLocked={project?.hasActiveSubscription === false}
                myRole={myRole}
                currentUserId={user?._id}
                onDropTask={handleStatusChange}
                onStatusChange={handleStatusChange}
                onEdit={openEditTask}
                onDelete={setDeleteTaskTarget}
                onOpenComments={setCommentTask}
                onUpdateChecklist={handleChecklistUpdate}
              />
            )}

            {/* ══ List view ══ */}
            {tab === 'list' && (
              <ListTab
                filteredTasks={filteredTasks}
                isFiltering={isFiltering}
                isLocked={project?.hasActiveSubscription === false}
                myRole={myRole}
                currentUserId={user?._id}
                resetFiltersHref={resetFiltersHref}
                onResetFilters={resetFilters}
                onOpenComments={setCommentTask}
                onStatusChange={handleStatusChange}
                onEdit={openEditTask}
                onDelete={setDeleteTaskTarget}
              />
            )}

            {/* ══ Calendar view ══ */}
            {tab === 'calendar' && (
              <CalendarTab
                filteredTasks={filteredTasks}
                projectMeetings={projectMeetings}
                cycles={cycles}
                modules={modules}
                cycleFilter={filterCycle}
                moduleFilter={filterModule}
                isLocked={project?.hasActiveSubscription === false}
                myRole={myRole}
                currentUserName={user?.name}
                monthKey={monthKey}
                buildMonthHref={(nextMonth) =>
                  buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    month: nextMonth,
                  })
                }
                onCreateTask={openCreateTask}
                onOpenComments={setCommentTask}
                onOpenCycle={(cycle) => {
                  if (myRole === 'admin') openEditCycle(cycle);
                  else updateProjectUrl({ cycle: cycle._id, tab: null });
                }}
                onOpenModule={(mod) => {
                  if (myRole === 'admin') openEditModule(mod);
                  else updateProjectUrl({ module: mod._id, tab: null });
                }}
              />
            )}

            {/* ══ Dependency graph ══ */}
            {tab === 'graph' && (
              <GraphTab
                tasks={tasks}
                onOpenTask={setCommentTask}
                canEdit={myRole === 'admin'}
              />
            )}

            {/* ══ Sprint Cycles view ══ */}
            {tab === 'cycles' && (
              <CyclesTab
                cycles={cycles}
                myRole={myRole}
                isLocked={project?.hasActiveSubscription === false}
                nowMs={nowMs}
                buildCycleTasksHref={(cycleId) =>
                  buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    cycle: cycleId,
                    tab: null,
                  })
                }
                onCreateCycle={openCreateCycle}
                onEditCycle={openEditCycle}
                onStartSprintNow={handleStartSprintNow}
                onCompleteAndRollover={openCompleteAndRolloverModal}
                onDeleteCycle={setDeleteCycleTarget}
                onViewCycleTasks={(cycleId) => {
                  updateProjectUrl({ cycle: cycleId, tab: null });
                }}
              />
            )}

            {/* ══ Feature Modules view ══ */}
            {tab === 'modules' && (
              <ModulesTab
                modules={modules}
                myRole={myRole}
                isLocked={project?.hasActiveSubscription === false}
                buildModuleTasksHref={(moduleId) =>
                  buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    module: moduleId,
                    tab: null,
                  })
                }
                onCreateModule={openCreateModule}
                onEditModule={openEditModule}
                onDeleteModule={setDeleteModuleTarget}
                onViewModuleTasks={(moduleId) => {
                  updateProjectUrl({ module: moduleId, tab: null });
                }}
              />
            )}

            {/* ══ Docs & Wiki view ══ */}
            {tab === 'docs' && (
              <DocsTab
                docs={docs}
                filteredDocs={filteredDocs}
                allDocTags={allDocTags}
                activeDoc={resolvedActiveDoc}
                isEditingDoc={isEditingDoc}
                docTitle={docTitle}
                docContent={docContent}
                docTags={docTags}
                docIsPinned={docIsPinned}
                docSearch={docSearch}
                docTagFilter={docTagFilter}
                submittingDoc={submittingDoc}
                myRole={myRole}
                currentUserId={user?._id}
                isLocked={project?.hasActiveSubscription === false}
                buildDocTagHref={(tag) =>
                  buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    docTag: tag || null,
                  })
                }
                buildDocHref={(docId) =>
                  buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    doc: docId,
                  })
                }
                resetDocFiltersHref={buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                  docSearch: null,
                  docTag: null,
                })}
                onCreateDoc={openCreateDoc}
                onSelectDoc={handleSelectDoc}
                onDocSearchChange={setDocSearch}
                onDocTagFilterChange={(tag) => updateProjectUrl({ docTag: tag || null })}
                onDocTitleChange={setDocTitle}
                onDocContentChange={setDocContent}
                onDocTagsChange={setDocTags}
                onDocIsPinnedChange={setDocIsPinned}
                onTogglePinDoc={handleTogglePinDoc}
                onDownloadMarkdown={downloadDocMarkdown}
                onDuplicateDoc={handleDuplicateDoc}
                onCancelEdit={() => {
                  if (!resolvedActiveDoc) return;
                  setIsEditingDoc(false);
                  setDocTitle(resolvedActiveDoc.title);
                  setDocContent(resolvedActiveDoc.content);
                  setDocTags(resolvedActiveDoc.tags || []);
                  setDocIsPinned(Boolean(resolvedActiveDoc.isPinned));
                }}
                onSaveDoc={handleSaveActiveDoc}
                onStartEdit={handleStartEditingDoc}
                onDeleteDoc={setDeleteDocTarget}
                onInsertMarkdownSyntax={insertMarkdownSyntax}
              />
            )}

            {/* ══ Intake & Triage view ══ */}
            {tab === 'triage' && (
              <TriageTab
                projectId={id}
                intakeTickets={intakeTickets}
                filteredTickets={filteredTickets}
                pendingTicketsCount={pendingTicketsCount}
                copiedIntakeLink={copiedIntakeLink}
                ticketStatusFilter={ticketStatusFilter}
                ticketCategoryFilter={ticketCategoryFilter}
                ticketSearch={ticketSearch}
                myRole={myRole}
                isLocked={project?.hasActiveSubscription === false}
                buildStatusHref={(st) =>
                  buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', {
                    triageStatus: st === 'all' ? null : st,
                  })
                }
                boardHref={buildUrlWithParams(`/projects/${id}`, searchParams?.toString() || '', { tab: null })}
                onCopyIntakeLink={copyPublicIntakeLink}
                onStatusFilterChange={(st) => updateProjectUrl({ triageStatus: st === 'all' ? null : st })}
                onCategoryFilterChange={(cat) => updateProjectUrl({ triageCategory: cat === 'all' ? null : cat })}
                onSearchChange={setTicketSearch}
                onViewBoard={() => updateProjectUrl({ tab: null })}
                onDeclineTicket={openDeclineTicketModal}
                onConvertTicket={openConvertTicketModal}
                onDeleteTicket={setDeleteTicketTarget}
              />
            )}

            {/* ══ Members view ══ */}
            {tab === 'members' && (
              <MembersTab
                project={project}
                members={members}
                projectInvitations={projectInvitations}
                myRole={myRole}
                currentUserId={user?._id}
                respondingInviteId={respondingInviteId}
                onOpenAddMember={openAddMemberModal}
                onEditMember={(m) => setEditingMember({ ...m })}
                onRemoveMember={setRemoveMemberTarget}
                onResendInvite={handleResendProjectInvite}
                onCancelInvite={setCancelInviteTarget}
              />
            )}

            {/* ══ Meetings View (Project Syncs) ══ */}
            {tab === 'meetings' && (
              <MeetingsTab
                projectMeetings={projectMeetings}
                loadingMeetings={loadingMeetings}
                isLocked={project?.hasActiveSubscription === false}
                myRole={myRole}
                currentUserId={user?._id}
                currentUserName={user?.name}
                currentUserAvatar={user?.avatar}
                copiedMeetingId={copiedMeetingId}
                onScheduleMeeting={openScheduleProjectMeeting}
                onCopyLink={copyProjectMeetingLink}
                onDeleteMeeting={handleDeleteProjectMeeting}
              />
            )}
          </SmoothFilterContainer>
        </div>
      </main>

      {/* ══ Create / Edit Task Modal ══ */}
      {showTaskModal && (
        <TaskFormModal
          projectId={id}
          projectTasks={tasks}
          editingTask={editingTask}
          taskForm={taskForm}
          setTaskForm={setTaskForm}
          cycles={cycles}
          modules={modules}
          members={members}
          currentUserId={user?._id || ''}
          availableTags={availableTags}
          isTagDeleteMode={isTagDeleteMode}
          setIsTagDeleteMode={setIsTagDeleteMode}
          newTagInput={newTagInput}
          setNewTagInput={setNewTagInput}
          newChecklistTitle={newChecklistTitle}
          setNewChecklistTitle={setNewChecklistTitle}
          saving={saving}
          onClose={() => { setShowTaskModal(false); setEditingTask(null); }}
          onSubmit={saveTask}
          onDeleteTaglineFromDb={handleDeleteTaglineFromDb}
          onToggleTag={toggleTag}
          onAddTag={addTag}
          onRemoveTag={removeTag}
          onToggleChecklistItem={toggleChecklistItem}
          onAddChecklistItem={addChecklistItem}
          onRemoveChecklistItem={removeChecklistItem}
        />
      )}

      {/* ══ Comments Modal ══ */}
      {commentTask && (
        <CommentsPanel
          task={commentTask}
          projectId={id}
          currentUserId={user?._id || ''}
          myRole={myRole}
          members={members}
          cycles={cycles}
          modules={modules}
          onClose={() => setCommentTask(null)}
          onCommentsUpdate={(taskId, newComments) => {
            setTasks((prev) =>
              prev.map((t) => (t._id === taskId ? { ...t, comments: newComments } : t))
            );
          }}
          onChecklistUpdate={handleChecklistUpdate}
          onStatusChange={handleStatusChange}
          onTaskUpdate={(updatedTask) => {
            setTasks((prev) => prev.map((t) => (t._id === updatedTask._id ? updatedTask : t)));
            setCommentTask(updatedTask);
          }}
        />
      )}

      {/* ══ Add Member Modal ══ */}
      {showMemberModal && (
        <AddMemberModal
          candidateDropdownRef={candidateDropdownRef}
          memberSearchQuery={memberSearchQuery}
          setMemberSearchQuery={setMemberSearchQuery}
          setDebouncedSearchQuery={setDebouncedSearchQuery}
          memberForm={memberForm}
          setMemberForm={setMemberForm}
          selectedCandidate={selectedCandidate}
          setSelectedCandidate={setSelectedCandidate}
          memberCandidates={memberCandidates}
          setMemberCandidates={setMemberCandidates}
          candidateDropdownOpen={candidateDropdownOpen}
          setCandidateDropdownOpen={setCandidateDropdownOpen}
          isSearchingCandidates={isSearchingCandidates}
          loadingCandidates={loadingCandidates}
          debouncedSearchQuery={debouncedSearchQuery}
          activeMatchedCandidate={activeMatchedCandidate}
          saving={saving}
          onClose={() => setShowMemberModal(false)}
          onSubmit={addMember}
        />
      )}

      {/* ══ Edit Member Role Modal ══ */}
      {editingMember && (
        <Modal title="Edit Role" onClose={() => setEditingMember(null)} width={400}>
          <form onSubmit={saveRoleChange}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 0', marginBottom: 24, borderBottom: '1px solid var(--color-border)' }}>
              <Avatar className="size-10">
                {editingMember.user?.avatar && <AvatarImage src={editingMember.user.avatar} alt={editingMember.user.name} />}
                <AvatarFallback
                  className="text-base font-semibold text-white"
                  style={{ background: 'var(--color-primary)' }}
                >
                  {editingMember.user?.name?.[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div>
                <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--color-text)' }}>{editingMember.user?.name}</div>
                <div style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>{editingMember.user?.email}</div>
              </div>
            </div>
            <div style={{ marginBottom: 32 }}>
              <FieldLabel>New Role</FieldLabel>
              <NativeSelect
                className="w-full"
                value={editingMember.role}
                onChange={(e) => setEditingMember({ ...editingMember, role: e.target.value as 'admin' | 'member' })}
              >
                {ROLES.map((r) => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button type="button" variant="outline" size="lg" className="px-4" onClick={() => setEditingMember(null)}>Cancel</Button>
              <Button type="submit" size="lg" className="px-4" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</Button>
            </div>
          </form>
        </Modal>
      )}
      
      {/* ══ Delete Task Target Modal ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteTaskTarget)}
        title="Delete Task"
        confirmText="Delete Task"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteTaskTarget(null)}
        onConfirm={confirmDeleteTask}
        message={
          <>
            Are you sure you want to delete <strong style={{ color: 'var(--color-text)' }}>{deleteTaskTarget?.title}</strong>? This action cannot be undone.
          </>
        }
      />

      {/* ══ Schedule Project Meeting Modal ══ */}
      {showProjectMeetingModal && (
        <Modal
          title={`Schedule Sync — ${project?.name || 'Project'}`}
          onClose={() => setShowProjectMeetingModal(false)}
          width={520}
        >
          <form onSubmit={handleCreateProjectMeeting}>
            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Meeting Title *</FieldLabel>
              <Input
                type="text"
                required
                placeholder="e.g. Sprint Review & Blockers"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
              />
            </div>

            <div className="tf-grid-title-priority" style={{ gap: 16, marginBottom: 16 }}>
              <div>
                <FieldLabel>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Calendar size={14} color="var(--color-text-muted)" /> Start Date & Time *
                  </span>
                </FieldLabel>
                <Input
                  type="datetime-local"
                  required
                  value={meetingStartTime}
                  onChange={(e) => setMeetingStartTime(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {}
                  }}
                  className="cursor-pointer [color-scheme:light]"
                />
              </div>

              <div>
                <FieldLabel>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Clock size={14} color="var(--color-text-muted)" /> Duration
                  </span>
                </FieldLabel>
                <NativeSelect
                  className="w-full"
                  value={meetingDuration}
                  onChange={(e) => setMeetingDuration(Number(e.target.value))}
                >
                  <NativeSelectOption value={15}>15 mins</NativeSelectOption>
                  <NativeSelectOption value={30}>30 mins</NativeSelectOption>
                  <NativeSelectOption value={45}>45 mins</NativeSelectOption>
                  <NativeSelectOption value={60}>1 hour</NativeSelectOption>
                </NativeSelect>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Video Call Link</FieldLabel>
              <Input
                type="url"
                placeholder="Leave blank for instant WebRTC room (no login) or paste Google Meet link"
                value={meetingMeetLink}
                onChange={(e) => setMeetingMeetLink(e.target.value)}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <FieldLabel>Agenda Topics</FieldLabel>
              {meetingAgenda.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <Input
                    type="text"
                    placeholder={`Topic #${idx + 1}`}
                    value={item}
                    onChange={(e) => {
                      const updated = [...meetingAgenda];
                      updated[idx] = e.target.value;
                      setMeetingAgenda(updated);
                    }}
                  />
                  {meetingAgenda.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setMeetingAgenda(meetingAgenda.filter((_, i) => i !== idx))}
                      aria-label={`Remove topic #${idx + 1}`}
                      className="text-muted-foreground"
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
                onClick={() => setMeetingAgenda([...meetingAgenda, ''])}
                className="h-auto p-0 text-xs"
                style={{ color: 'var(--color-primary)' }}
              >
                + Add another topic
              </Button>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-4"
                onClick={() => setShowProjectMeetingModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingMeeting}
                size="lg"
                className="px-4"
              >
                {submittingMeeting ? 'Scheduling…' : 'Schedule Sync'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══ Create / Edit Sprint Cycle Modal ══ */}
      {showCycleModal && (
        <Modal
          title={editingCycle ? `Edit Sprint — ${editingCycle.name}` : 'New Sprint Cycle'}
          onClose={() => setShowCycleModal(false)}
          width={500}
        >
          <form onSubmit={saveCycle}>
            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Sprint Name *</FieldLabel>
              <Input
                type="text"
                required
                placeholder="e.g. Sprint 1 - Core Deliverables"
                value={cycleName}
                onChange={(e) => setCycleName(e.target.value)}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Description</FieldLabel>
              <Textarea
                placeholder="Key sprint deliverables, milestones, and velocity goals…"
                rows={3}
                value={cycleDescription}
                onChange={(e) => setCycleDescription(e.target.value)}
                className="resize-none"
              />
            </div>

            {/* Quick Presets */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <FieldLabel>Duration Presets</FieldLabel>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setCyclePresetDuration(7)}
                    className="text-xs"
                  >
                    1 Week
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setCyclePresetDuration(14)}
                    className="text-xs"
                  >
                    2 Weeks
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setCyclePresetDuration(30)}
                    className="text-xs"
                  >
                    1 Month
                  </Button>
                </div>
              </div>

              <div className="tf-grid-2" style={{ gap: 16 }}>
                <div>
                  <FieldLabel>Start Date *</FieldLabel>
                  <Input
                    type="date"
                    required
                    value={cycleStartDate}
                    onChange={(e) => setCycleStartDate(e.target.value)}
                    className="cursor-pointer [color-scheme:light]"
                  />
                </div>
                <div>
                  <FieldLabel>End Date *</FieldLabel>
                  <Input
                    type="date"
                    required
                    value={cycleEndDate}
                    onChange={(e) => setCycleEndDate(e.target.value)}
                    className="cursor-pointer [color-scheme:light]"
                  />
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <FieldLabel>Sprint Status</FieldLabel>
              <NativeSelect
                className="w-full"
                value={cycleStatus}
                onChange={(e) => setCycleStatus(e.target.value as CycleStatus)}
              >
                <NativeSelectOption value="upcoming">Upcoming (Planned)</NativeSelectOption>
                <NativeSelectOption value="current">Current (Active Now)</NativeSelectOption>
                <NativeSelectOption value="draft">Draft</NativeSelectOption>
                <NativeSelectOption value="completed">Completed</NativeSelectOption>
              </NativeSelect>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-4"
                onClick={() => setShowCycleModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingCycle}
                size="lg"
                className="px-4"
              >
                {submittingCycle ? 'Saving…' : editingCycle ? 'Update Sprint' : 'Create Sprint'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══ Complete Sprint & Rollover Modal ══ */}
      {rolloverModalCycle && (
        <Modal
          title={`Complete Sprint — ${rolloverModalCycle.name}`}
          onClose={() => setRolloverModalCycle(null)}
          width={480}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 16px',
                background: 'var(--color-warning-bg)',
                border: 'none',
                borderRadius: 8,
                marginBottom: 16,
              }}
            >
              <AlertCircle size={18} color="var(--color-warning)" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: 14, color: 'var(--color-warning-text)', lineHeight: 1.5 }}>
                Marking this sprint as <strong>Completed</strong> will calculate its final burndown velocity.
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Where to rollover incomplete tasks?</FieldLabel>
              <NativeSelect
                className="w-full"
                value={rolloverTargetCycleId}
                onChange={(e) => setRolloverTargetCycleId(e.target.value)}
              >
                <NativeSelectOption value="backlog">Move back to Product Backlog (No sprint)</NativeSelectOption>
                {cycles
                  .filter((c) => c._id !== rolloverModalCycle._id && c.status !== 'completed')
                  .map((c) => (
                    <NativeSelectOption key={c._id} value={c._id}>
                      ⚡ Rollover into &quot;{c.name}&quot; ({c.status})
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </div>

            <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 24, lineHeight: 1.5 }}>
              Tasks that are already marked as <strong>Done</strong> will stay in this sprint for historical reporting. Only incomplete tasks will be moved.
            </p>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-4"
                onClick={() => setRolloverModalCycle(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCompleteSprintWithRollover}
                disabled={submittingRollover}
                size="lg"
                className="px-4"
              >
                {submittingRollover ? 'Completing…' : 'Complete & Rollover Tasks'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ══ Delete Cycle Target Modal ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteCycleTarget)}
        title="Delete Sprint Cycle"
        confirmText="Delete Sprint"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteCycleTarget(null)}
        onConfirm={confirmDeleteCycle}
        message={
          <>
            Are you sure you want to delete <strong style={{ color: 'var(--color-text)' }}>{deleteCycleTarget?.name}</strong>? Tasks assigned to this sprint will be safely returned to the project backlog.
          </>
        }
      />

      {/* ══ Create / Edit Feature Module Modal ══ */}
      {showModuleModal && (
        <Modal
          title={editingModule ? `Edit Feature Module — ${editingModule.name}` : 'New Feature Module'}
          onClose={() => setShowModuleModal(false)}
          width={520}
        >
          <form onSubmit={saveModule}>
            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Module / Milestone Name *</FieldLabel>
              <Input
                type="text"
                required
                placeholder="e.g. Payment Gateway & Invoicing"
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <FieldLabel>Description</FieldLabel>
              <Textarea
                placeholder="Goals, deliverables, and technical scope of this module…"
                rows={3}
                value={moduleDescription}
                onChange={(e) => setModuleDescription(e.target.value)}
                className="resize-none"
              />
            </div>

            <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
              <div>
                <FieldLabel>Status</FieldLabel>
                <NativeSelect
                  className="w-full"
                  value={moduleStatus}
                  onChange={(e) => setModuleStatus(e.target.value as ModuleStatus)}
                >
                  <NativeSelectOption value="planned">Planned</NativeSelectOption>
                  <NativeSelectOption value="in_progress">In Progress</NativeSelectOption>
                  <NativeSelectOption value="paused">Paused</NativeSelectOption>
                  <NativeSelectOption value="completed">Completed</NativeSelectOption>
                  <NativeSelectOption value="canceled">Canceled</NativeSelectOption>
                </NativeSelect>
              </div>

              <div>
                <FieldLabel>Module Lead</FieldLabel>
                <NativeSelect
                  className="w-full"
                  value={moduleLead}
                  onChange={(e) => setModuleLead(e.target.value)}
                >
                  <NativeSelectOption value="">No lead assigned</NativeSelectOption>
                  {members.map((m) => (
                    <NativeSelectOption key={m.user._id} value={m.user._id}>
                      {m.user.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="tf-grid-2" style={{ gap: 16, marginBottom: 24 }}>
              <div>
                <FieldLabel>Start Date</FieldLabel>
                <Input
                  type="date"
                  value={moduleStartDate}
                  onChange={(e) => setModuleStartDate(e.target.value)}
                  className="cursor-pointer [color-scheme:light]"
                />
              </div>

              <div>
                <FieldLabel>Target / Deadline Date</FieldLabel>
                <Input
                  type="date"
                  value={moduleTargetDate}
                  onChange={(e) => setModuleTargetDate(e.target.value)}
                  className="cursor-pointer [color-scheme:light]"
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-4"
                onClick={() => setShowModuleModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingModule}
                size="lg"
                className="px-4"
              >
                {submittingModule ? 'Saving…' : editingModule ? 'Update Module' : 'Create Module'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══ Delete Module Target Modal ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteModuleTarget)}
        title="Delete Feature Module"
        confirmText="Delete Module"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteModuleTarget(null)}
        onConfirm={confirmDeleteModule}
        message={
          <>
            Are you sure you want to delete <strong style={{ color: 'var(--color-text)' }}>{deleteModuleTarget?.name}</strong>? Tasks assigned to this module will remain intact and will be detached from this module.
          </>
        }
      />

      {/* ══ Create New Document Modal ══ */}
      {showNewDocModal && (
        <CreateDocModal
          docTitle={docTitle}
          setDocTitle={setDocTitle}
          docContent={docContent}
          setDocContent={setDocContent}
          docTags={docTags}
          setDocTags={setDocTags}
          docTagInput={docTagInput}
          setDocTagInput={setDocTagInput}
          docIsPinned={docIsPinned}
          setDocIsPinned={setDocIsPinned}
          submittingDoc={submittingDoc}
          onClose={() => setShowNewDocModal(false)}
          onSubmit={handleSaveNewDoc}
          onInsertMarkdownSyntax={insertMarkdownSyntax}
        />
      )}

      {/* ══ Delete Document Modal ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteDocTarget)}
        title="Delete Document"
        confirmText="Delete Document"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteDocTarget(null)}
        onConfirm={confirmDeleteDoc}
        message={
          <>
            Are you sure you want to delete <strong style={{ color: 'var(--color-text)' }}>{deleteDocTarget?.title}</strong>? This action cannot be undone.
          </>
        }
      />

      {/* ══ Convert Intake Ticket to Task Modal ══ */}
      {convertTicketTarget && (
        <Modal title="Convert Intake Ticket to Task" onClose={() => setConvertTicketTarget(null)} width={520}>
          <form onSubmit={handleConvertTicketToTask}>
            <Card className="block shadow-none ring-0" style={{ background: 'var(--color-bg)', padding: '12px 16px', borderRadius: 8, border: '1px solid var(--color-border)', marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-muted)', marginBottom: 4 }}>
                Converting Client Request
              </div>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginBottom: 4 }}>
                {convertTicketTarget.title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                Client: {convertTicketTarget.clientName} ({convertTicketTarget.clientEmail})
              </div>
            </Card>

            <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
              <div>
                <FieldLabel>Priority</FieldLabel>
                <NativeSelect
                  className="w-full"
                  value={convertPriority}
                  onChange={(e) => setConvertPriority(e.target.value as TaskPriority)}
                >
                  <NativeSelectOption value="low">Low</NativeSelectOption>
                  <NativeSelectOption value="medium">Medium</NativeSelectOption>
                  <NativeSelectOption value="high">High</NativeSelectOption>
                  <NativeSelectOption value="urgent">Urgent</NativeSelectOption>
                </NativeSelect>
              </div>

              <div>
                <FieldLabel>Due Date</FieldLabel>
                <Input
                  type="date"
                  value={convertDueDate}
                  onChange={(e) => setConvertDueDate(e.target.value)}
                  className="cursor-pointer [color-scheme:light]"
                />
              </div>
            </div>

            <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
              <div>
                <FieldLabel>Sprint Cycle</FieldLabel>
                <NativeSelect
                  className="w-full"
                  value={convertCycle}
                  onChange={(e) => setConvertCycle(e.target.value)}
                >
                  <NativeSelectOption value="">None / Backlog</NativeSelectOption>
                  {cycles.map((c) => (
                    <NativeSelectOption key={c._id} value={c._id}>
                      {c.name} ({c.status})
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>

              <div>
                <FieldLabel>Feature Module</FieldLabel>
                <NativeSelect
                  className="w-full"
                  value={convertModule}
                  onChange={(e) => setConvertModule(e.target.value)}
                >
                  <NativeSelectOption value="">None</NativeSelectOption>
                  {modules.map((m) => (
                    <NativeSelectOption key={m._id} value={m._id}>
                      {m.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <FieldLabel>Assign Team Members</FieldLabel>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxHeight: 120, overflowY: 'auto' }}>
                {members.map((m) => {
                  const uid = m.user?._id;
                  if (!uid) return null;
                  const isAssigned = convertAssignees.includes(uid);
                  return (
                    <Button
                      type="button"
                      key={uid}
                      variant="ghost"
                      size="sm"
                      aria-pressed={isAssigned}
                      onClick={() => {
                        setConvertAssignees((prev) =>
                          isAssigned ? prev.filter((id) => id !== uid) : [...prev, uid]
                        );
                      }}
                      className={
                        isAssigned
                          ? 'gap-1.5 rounded-full px-3 text-xs bg-primary/10 text-brand hover:bg-primary/15 hover:text-brand'
                          : 'gap-1.5 rounded-full px-3 text-xs border border-line bg-surface text-muted-foreground'
                      }
                    >
                      {isAssigned && <Check size={12} />}
                      <span>{m.user?.name || 'Member'}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-4"
                onClick={() => setConvertTicketTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingConvert}
                size="lg"
                className="px-4"
              >
                {submittingConvert ? 'Converting…' : 'Convert to Task 🚀'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══ Decline Ticket Modal ══ */}
      {declineTicketTarget && (
        <Modal title="Decline Client Ticket" onClose={() => setDeclineTicketTarget(null)} width={460}>
          <form onSubmit={handleDeclineTicket}>
            <p style={{ color: 'var(--color-text-muted)', fontSize: 14, marginBottom: 16, lineHeight: 1.5 }}>
              Are you sure you want to decline ticket from <strong style={{ color: 'var(--color-text)' }}>{declineTicketTarget.clientName}</strong>? You can optionally provide a reason for internal reference.
            </p>
            <div style={{ marginBottom: 24 }}>
              <FieldLabel>Internal Decline Reason (Optional)</FieldLabel>
              <Textarea
                rows={3}
                placeholder="e.g. Out of current roadmap scope, duplicate request, already resolved"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="w-full resize-y text-sm md:text-sm"
              />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-4"
                onClick={() => setDeclineTicketTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingDecline}
                size="lg"
                variant="destructive"
                className="px-4"
              >
                {submittingDecline ? 'Declining…' : 'Confirm Decline'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══ Delete Ticket Modal ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteTicketTarget)}
        title="Delete Intake Ticket"
        confirmText="Delete Ticket"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteTicketTarget(null)}
        onConfirm={confirmDeleteTicket}
        message={
          <>
            Are you sure you want to permanently delete this client request ticket? This action cannot be undone.
          </>
        }
      />

      {/* ══ Remove Project Member Confirmation Card ══ */}
      <ConfirmModal
        isOpen={Boolean(removeMemberTarget)}
        title="Remove Member from Project"
        confirmText="Remove Member"
        variant="danger"
        iconType="user-minus"
        isLoading={isDeletingItem}
        onClose={() => setRemoveMemberTarget(null)}
        onConfirm={confirmRemoveMember}
        message={
          <>
            Are you sure you want to remove <strong style={{ color: 'var(--color-text)' }}>{removeMemberTarget?.user?.name || removeMemberTarget?.user?.email}</strong> from <strong style={{ color: 'var(--color-text)' }}>{project?.name}</strong>?
            They will immediately lose access to all task boards, sprint cycles, documents, and meetings in this project.
          </>
        }
      />

      {/* ══ Cancel Project Invitation Confirmation Card ══ */}
      <ConfirmModal
        isOpen={Boolean(cancelInviteTarget)}
        title="Cancel Project Invitation"
        confirmText="Cancel Invitation"
        variant="danger"
        iconType="user-minus"
        isLoading={isDeletingItem}
        onClose={() => setCancelInviteTarget(null)}
        onConfirm={confirmCancelProjectInvite}
        message={
          <>
            Are you sure you want to cancel the pending invitation sent to <strong style={{ color: 'var(--color-text)' }}>{cancelInviteTarget?.user?.name || cancelInviteTarget?.user?.email || 'this user'}</strong>?
            They will no longer be able to join using this invitation.
          </>
        }
      />

      {/* ══ Cancel Meeting Confirmation Card ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteMeetingTarget)}
        title="Cancel Meeting"
        confirmText="Cancel Meeting"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteMeetingTarget(null)}
        onConfirm={confirmDeleteProjectMeeting}
        message={
          <>
            Are you sure you want to cancel this scheduled meeting? The meeting link will be deactivated and participants will see it removed from the project calendar.
          </>
        }
      />

      {/* ══ Delete Tagline Confirmation Card ══ */}
      <ConfirmModal
        isOpen={Boolean(deleteTagTarget)}
        title="Delete Tagline"
        confirmText="Delete Tag"
        variant="danger"
        iconType="trash"
        isLoading={isDeletingItem}
        onClose={() => setDeleteTagTarget(null)}
        onConfirm={confirmDeleteTagline}
        message={
          <>
            Are you sure you want to permanently delete the tagline <strong style={{ color: 'var(--color-text)' }}>#{deleteTagTarget}</strong> from this project&apos;s database? It will be removed from all assigned tasks.
          </>
        }
      />
    </div>
  );
}