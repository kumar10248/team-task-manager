// lib/api.ts — All API interactions centralized here.

const BUILD_TIME_API_URL = (process.env.NEXT_PUBLIC_API_URL || '').trim();

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/api\/?$/, '').replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  return normalizeBaseUrl(BUILD_TIME_API_URL || process.env.NEXT_PUBLIC_API_URL || '');
}

// ─── Domain types ─────────────────────────────────────────────────────────────

export type ProjectAddPrivacy = 'anyone' | 'nobody' | 'request';

export type AccessScope = 'all' | 'custom';
export type AppPageKey =
  | 'dashboard'
  | 'projects'
  | 'tasks'
  | 'attendance'
  | 'meetings'
  | 'billing'
  | 'settings';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'attendance'
  | 'projects'
  | 'trash'
  | 'payments'
  | 'activity'
  | 'blogs'
  | 'faqs';
export type AdminAction = 'read' | 'create' | 'update' | 'delete';
export type AdminPermissions = Record<AdminSection, Record<AdminAction, boolean>>;

export interface UserPreferences {
  emailNotifs: boolean;
  pushNotifs: boolean;
  darkMode: boolean;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  avatar?: string | null;
  isClockedIn?: boolean;
  lastClockIn?: string;
  lastClockOut?: string;
  lastClockInIp?: string | null;
  lastClockInReportedIp?: string | null;
  lastClockOutIp?: string | null;
  lastClockOutReportedIp?: string | null;
  projectAddPrivacy?: ProjectAddPrivacy;
  isSuperAdmin?: boolean;
  /** Staff admin created by the Super Admin; limited by `adminPermissions`. */
  isAdmin?: boolean;
  adminPermissions?: Partial<AdminPermissions>;
  accessScope?: AccessScope;
  allowedPages?: AppPageKey[];
  pageAccessOverride?: boolean;
  isActive?: boolean;
  /** Set while the user is in focus mode (timer running). */
  focusUntil?: string | null;
  /** IANA time zone, e.g. "Asia/Kolkata". */
  timezone?: string | null;
  preferences?: UserPreferences;
  createdAt: string;
}

export interface ProjectInvitation {
  _id: string;
  project: { _id: string; name: string; color?: string; description?: string };
  user: User;
  invitedBy: User;
  role: 'admin' | 'member';
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface Project {
  _id: string;
  name: string;
  description: string;
  color: string;
  status: 'active' | 'archived' | 'completed';
  createdBy: User;
  dueDate: string | null;
  createdAt: string;
  myRole?: 'admin' | 'member';
  taskStats?: { todo: number; in_progress: number; done: number; total: number };
  tags?: string[];
  hasActiveSubscription?: boolean;
  subscriberName?: string;
  plan?: string;
}

export interface ProjectMember {
  _id: string;
  project: string;
  user: User;
  role: 'admin' | 'member';
  joinedAt: string;
}

export type TaskStatus   = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done' | 'canceled';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TimeLog {
  _id: string;
  user: User;
  minutes: number;
  description?: string;
  loggedAt: string;
}

export interface ChecklistItem {
  _id?: string;
  title: string;
  completed: boolean;
}

export interface Comment {
  _id: string;
  user: User;
  text: string;
  type?: 'comment' | 'activity';
  createdAt: string;
  editedAt?: string;
}

export type CycleStatus = 'draft' | 'upcoming' | 'current' | 'completed';

export interface Cycle {
  _id: string;
  name: string;
  description?: string;
  project: string;
  startDate: string;
  endDate: string;
  status: CycleStatus;
  createdBy?: User | string;
  createdAt: string;
  updatedAt: string;
  totalTasks?: number;
  completedTasks?: number;
  inProgressTasks?: number;
  todoTasks?: number;
  progressPct?: number;
}

export type ModuleStatus = 'planned' | 'in_progress' | 'paused' | 'completed' | 'canceled';

export interface Module {
  _id: string;
  name: string;
  description?: string;
  project: string;
  status: ModuleStatus;
  startDate?: string | null;
  targetDate?: string | null;
  lead?: User | null;
  createdBy?: User | string;
  createdAt: string;
  updatedAt: string;
  totalTasks?: number;
  completedTasks?: number;
  progressPct?: number;
}

export interface Task {
  _id: string;
  title: string;
  description: string;
  project: string | { _id: string; name: string; color?: string };
  createdBy: User;
  assignedTo: User | User[] | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  tags: string[];
  checklist?: ChecklistItem[];
  comments: Comment[];
  isOverdue?: boolean;
  estimatedHours?: number;
  /** Ids of tasks in the same project that must finish first. */
  blockedBy?: string[];
  /** "HH:MM" wall time; when set, dueDate is the exact instant in dueTimezone. */
  dueTime?: string | null;
  dueTimezone?: string | null;
  loggedMinutes?: number;
  timeLogs?: TimeLog[];
  cycle?: Cycle | string | null;
  module?: Module | string | null;
  createdAt: string;
  updatedAt: string;
  // Joined on client
  projectName?: string;
  projectId?: string;
  myRole?: 'admin' | 'member';
  isProjectLocked?: boolean;
  isMasked?: boolean;
}

export interface DashboardData {
  totalTasks: number;
  tasksByStatus: Record<string, number>;
  tasksByPriority: Array<{ _id: string; count: number }>;
  tasksPerUser: Array<{ userId: string; name: string; email: string; count: number }>;
  overdueCount: number;
  overdueTasks: Task[];
  recentTasks: Task[];
  projectSummaries: Array<Project & { taskStats: { todo: number; in_progress: number; done: number; total: number }; myRole: 'admin' | 'member' }>;
  teamAttendance?: User[];
}

// ─── Core fetch ───────────────────────────────────────────────────────────────

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const t = localStorage.getItem('token');
  if (!t || t === 'null' || t === 'undefined') return null;
  return t;
}

interface ApiError extends Error {
  status?: number;
  requiresVerification?: boolean;
  email?: string;
}

// Routes that require a signed-in user. Public routes (landing page, /room, /intake,
// auth pages) must keep working for logged-out visitors, so they never redirect.
const PROTECTED_ROUTE_PREFIXES = [
  '/dashboard',
  '/projects',
  '/tasks',
  '/attendance',
  '/meetings',
  '/billing',
  '/settings',
  '/admin',
  '/super-admin',
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

let redirectingToLogin = false;

/**
 * Called when the backend rejects the session (missing / invalid / expired token).
 * Clears local credentials and, on protected pages, sends the user to the right login page.
 */
async function handleInvalidSession(): Promise<void> {
  if (redirectingToLogin) return;
  const { pathname } = window.location;

  const isAdminArea = matchesPrefix(pathname, '/admin') || matchesPrefix(pathname, '/super-admin');
  const loginPath = isAdminArea ? '/admin/login' : '/login';
  const isProtected =
    pathname !== '/admin/login' && PROTECTED_ROUTE_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));

  if (!isProtected) {
    // Logged-out visitor on a public or login page: just drop any stale token.
    if (getToken()) tokenHelpers.clear();
    return;
  }

  redirectingToLogin = true;
  await tokenHelpers.clearSession();
  window.location.replace(loginPath);
}

function buildRequestContext(path: string, customHeaders?: HeadersInit): { url: string; headers: Record<string, string> } {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new Error('API base URL is not configured (set NEXT_PUBLIC_API_URL in environment variables).');
  }

  const token = getToken();
  if (typeof window !== 'undefined' && !cachedClientIp) {
    // Non-blocking warm-up so subsequent requests include client IP header
    void fetchClientIp();
  }

  const cleanPath = path.startsWith('/api/')
    ? path.replace(/^\/api/, '')
    : path.startsWith('/')
    ? path
    : `/${path}`;

  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(cachedClientIp ? { 'X-Client-IP': cachedClientIp } : {}),
    ...(customHeaders as Record<string, string> | undefined),
  };

  return { url: `${baseUrl}/api${cleanPath}`, headers };
}

async function request<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const { url, headers } = buildRequestContext(path, {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  });

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // Ensures HTTP-only cookies are sent and received
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const payload = data as { message?: string; requiresVerification?: boolean; email?: string; code?: string };
    const error: ApiError = new Error(payload.message ?? `Request failed: ${res.status}`);
    error.status = res.status;
    if (payload.requiresVerification) {
      error.requiresVerification = true;
    }
    if (typeof payload.email === 'string') {
      error.email = payload.email;
    }
    if (res.status === 401 && typeof window !== 'undefined') {
      const isAuthPage = window.location.pathname.startsWith('/login') || window.location.pathname.startsWith('/signup');
      const isSessionFailure = payload.code === 'SESSION_INVALID';
      if (isSessionFailure) {
        void handleInvalidSession();
      } else if (!isAuthPage) {
        tokenHelpers.clear();
      }
    }
    throw error;
  }
  return data as T;
}

async function downloadBlob(path: string, fallbackFilename: string): Promise<{ blob: Blob; filename: string }> {
  const { url, headers } = buildRequestContext(path);
  const res = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({} as { message?: string; code?: string }));
    if (res.status === 401 && typeof window !== 'undefined' && payload.code === 'SESSION_INVALID') {
      void handleInvalidSession();
    }
    throw new Error(payload.message ?? `Download failed: ${res.status}`);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename="?([^";\n]+)"?/i.exec(disposition);
  const filename = match?.[1]?.trim() || fallbackFilename;
  const blob = await res.blob();
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

const get   = <T>(path: string, opts?: RequestInit) => request<T>(path, { method: 'GET', ...opts });
const post  = <T>(path: string, body: unknown, opts?: RequestInit) => request<T>(path, { method: 'POST',  body: JSON.stringify(body), ...opts });
const patch = <T>(path: string, body: unknown, opts?: RequestInit) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body), ...opts });
const del   = <T>(path: string, opts?: RequestInit) => request<T>(path, { method: 'DELETE', ...opts });

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthResponse { success: boolean; token: string; user: User; message?: string }
export interface SignupResponse {
  success: boolean;
  requiresVerification?: boolean;
  email?: string;
  message?: string;
  token?: string;
  user?: User;
}

let cachedClientIp: string | null = null;

async function queryIpEndpoint(url: string, timeoutMs = 1200): Promise<string | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return undefined;
    const data = await res.json();
    if (typeof data?.ip === 'string' && data.ip.trim()) {
      return data.ip.trim();
    }
  } catch {
    // Endpoint blocked, timed out, or unreachable on this network stack
  } finally {
    clearTimeout(timer);
  }
  return undefined;
}

export async function fetchClientIp(forceRefresh = false): Promise<string | undefined> {
  if (!forceRefresh && cachedClientIp) return cachedClientIp;
  if (typeof window === 'undefined') return undefined;

  // Prefer IPv4 for uniform formatting & stable router IPs; fall back to IPv6-capable endpoint
  const ip =
    (await queryIpEndpoint('https://api.ipify.org?format=json', 1200)) ??
    (await queryIpEndpoint('https://api64.ipify.org?format=json', 1200));

  if (ip) {
    cachedClientIp = ip;
    return ip;
  }
  return undefined;
}

export const authApi = {
  signup:         async (d: { name: string; email: string; password: string }) => {
    await fetchClientIp();
    return post<SignupResponse>('/auth/signup', d);
  },
  verifySignupOtp: async (d: { email: string; code: string }) => {
    await fetchClientIp();
    return post<AuthResponse>('/auth/verify-signup-otp', d);
  },
  resendSignupOtp: async (d: { email: string }) => {
    await fetchClientIp();
    return post<{ success: boolean; message: string }>('/auth/resend-signup-otp', d);
  },
  login:          async (d: { email: string; password: string }) => {
    await fetchClientIp();
    return post<AuthResponse>('/auth/login', d);
  },
  logout:         ()                                                      => post<{ success: boolean; message: string }>('/auth/logout', {}),
  stopImpersonation: ()                                                   => post<AuthResponse>('/auth/stop-impersonation', {}),
  forgotPassword: async (d: { email: string }) => {
    await fetchClientIp();
    return post<{ success: boolean; message: string }>('/auth/forgot-password', d);
  },
  resetPassword:  async (d: { email: string; code: string; newPassword: string }) => {
    await fetchClientIp();
    return post<{ success: boolean; message: string }>('/auth/reset-password', d);
  },
  getMe:          ()                                                      => get<{
    success: boolean;
    user: User;
    subscription?: Subscription;
    isCoveredByAdmin?: boolean;
    coveringAdminName?: string | null;
    ownedProjectsCount?: number;
    isImpersonating?: boolean;
    impersonator?: { _id: string; name: string; email: string } | null;
  }>('/auth/me'),
  updateMe:       (d: Partial<Pick<User, 'name' | 'avatar' | 'projectAddPrivacy' | 'timezone'>> & { preferences?: Partial<UserPreferences> }) => patch<{ success: boolean; user: User }>('/auth/me', d),
  requestDeleteAccountOtp: (d: { password: string }) => post<{ success: boolean; message: string }>('/auth/me/delete-otp', d),
  deleteAccount:  (d: { password: string; code: string; consent: boolean }) => del<{ success: boolean; softDeleted?: boolean; message: string }>('/auth/me', { body: JSON.stringify(d) }),
  uploadAvatar:   (image: string)                                         => post<{ success: boolean; message: string; avatar: string; user: User; isCloudinary: boolean }>('/auth/avatar', { image }),
  deleteAvatar:   ()                                                      => del<{ success: boolean; message: string; user: User }>('/auth/avatar'),
  changePassword: (d: { currentPassword: string; newPassword: string }) => post<AuthResponse>('/auth/change-password', d),
  clockIn:        async (ip?: string)                                     => {
    const resolvedIp = ip ?? (await fetchClientIp(true));
    const res = await post<{ success: boolean; user: User; ip?: string | null }>('/auth/clock-in', resolvedIp ? { ip: resolvedIp } : {});
    // Lets the optional "energy today" check-in prompt appear after any clock-in.
    if (res?.success && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('taskforge:clockedin'));
    }
    return res;
  },
  getCheckIn:     (day: string)                                           => get<{ success: boolean; checkIn: { day: string; energy: number } | null }>(`/auth/check-in?day=${day}`),
  checkIn:        (d: { energy: number; day: string })                    => post<{ success: boolean; checkIn: { day: string; energy: number } }>('/auth/check-in', d),
  clockOut:       async (ip?: string)                                     => {
    const resolvedIp = ip ?? (await fetchClientIp(true));
    return post<{ success: boolean; user: User; ip?: string | null }>('/auth/clock-out', resolvedIp ? { ip: resolvedIp } : {});
  },
};

// ─── Projects ────────────────────────────────────────────────────────────────

export interface CreateProjectPayload { name: string; description?: string; color?: string; dueDate?: string }
export interface ProjectListResponse  { success: boolean; projects: Project[] }
export interface ProjectResponse      { success: boolean; project: Project; members: ProjectMember[]; taskStats?: unknown }

export interface MemberCandidate {
  _id: string;
  name: string;
  email: string;
  avatar?: string | null;
  projectAddPrivacy: 'anyone' | 'nobody' | 'request';
  isAlreadyMember: boolean;
  isPendingInvitation: boolean;
}

export const projectsApi = {
  list:              ()                                    => get<ProjectListResponse>('/projects'),
  create:            (d: CreateProjectPayload)             => post<{ success: boolean; project: Project }>('/projects', d),
  get:               (id: string)                          => get<ProjectResponse>(`/projects/${id}`),
  update:            (id: string, d: Partial<CreateProjectPayload & { status: string }>) => patch<{ success: boolean; project: Project }>(`/projects/${id}`, d),
  archive:           (id: string)                          => patch<{ success: boolean; project: Project }>(`/projects/${id}`, { status: 'archived' }),
  restore:           (id: string)                          => patch<{ success: boolean; project: Project }>(`/projects/${id}`, { status: 'active' }),
  complete:          (id: string)                          => patch<{ success: boolean; project: Project }>(`/projects/${id}`, { status: 'completed' }),
  delete:            (id: string)                          => del<{ success: boolean; message: string }>(`/projects/${id}`),
  getCandidates:     (pid: string, search?: string)        => get<{ success: boolean; candidates: MemberCandidate[] }>(`/projects/${pid}/member-candidates${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  addMember:         (pid: string, d: { email: string; role: 'admin' | 'member' }) => post<{ success: boolean; member?: ProjectMember; requiresApproval?: boolean; message?: string }>(`/projects/${pid}/members`, d),
  updateMemberRole:  (pid: string, uid: string, d: { role: 'admin' | 'member' })  => patch<{ success: boolean; member: ProjectMember }>(`/projects/${pid}/members/${uid}`, d),
  removeMember:      (pid: string, uid: string)            => del<{ success: boolean; message: string }>(`/projects/${pid}/members/${uid}`),
  getInvitations:        ()                                    => get<{ success: boolean; invitations: ProjectInvitation[] }>('/projects/invitations'),
  getSentInvitations:    ()                                    => get<{ success: boolean; invitations: ProjectInvitation[] }>('/projects/sent-invitations'),
  getProjectInvitations: (pid: string)                         => get<{ success: boolean; invitations: ProjectInvitation[] }>(`/projects/${pid}/invitations`),
  acceptInvitation:      (id: string)                          => post<{ success: boolean; message: string; project: string }>(`/projects/invitations/${id}/accept`, {}),
  declineInvitation:     (id: string)                          => post<{ success: boolean; message: string }>(`/projects/invitations/${id}/decline`, {}),
  cancelInvitation:      (id: string)                          => del<{ success: boolean; message: string }>(`/projects/invitations/${id}`),
  resendInvitation:      (id: string)                          => post<{ success: boolean; message: string }>(`/projects/invitations/${id}/resend`, {}),
  getTags:           (id: string)                          => get<{ success: boolean; tags: string[] }>(`/projects/${id}/tags`),
  addTag:            (id: string, tag: string)             => post<{ success: boolean; tag: string; tags: string[] }>(`/projects/${id}/tags`, { tag }),
  deleteTag:         (id: string, tag: string)             => del<{ success: boolean; tags: string[] }>(`/projects/${id}/tags/${encodeURIComponent(tag)}`),
};

// ─── Tasks ───────────────────────────────────────────────────────────────────

export interface CreateTaskPayload {
  title: string;
  description?: string;
  assignedTo?: string | string[];
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string;
  tags?: string[];
  checklist?: ChecklistItem[];
  estimatedHours?: number;
  cycle?: string | null;
  module?: string | null;
  blockedBy?: string[];
  dueTime?: string | null;
  dueTimezone?: string | null;
}

export interface TaskListResponse { success: boolean; tasks: Task[]; pagination: { total: number; page: number; limit: number; pages: number } }
export interface TaskResponse     { success: boolean; task: Task }

export interface TaskFilterParams {
  status?: TaskStatus;
  priority?: TaskPriority;
  assignedTo?: string | string[];
  cycle?: string;
  module?: string;
  page?: number;
  limit?: number;
}

export interface EstimateStat { sampleSize: number; ratio: number }
export interface EstimateInsights {
  minSamples: number;
  users: Record<string, { overall: EstimateStat | null; tags: Record<string, EstimateStat> }>;
}

export const tasksApi = {
  estimateInsights: (pid: string) => get<{ success: boolean; insights: EstimateInsights }>(`/projects/${pid}/estimate-insights`),
  list: (pid: string, params: TaskFilterParams = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<TaskListResponse>(`/projects/${pid}/tasks${qs ? `?${qs}` : ''}`);
  },
  myTasks: (params: { status?: TaskStatus; priority?: TaskPriority } = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<{ success: boolean; tasks: Task[] }>(`/projects/my-tasks${qs ? `?${qs}` : ''}`);
  },
  create:        (pid: string, d: CreateTaskPayload)                => post<TaskResponse>(`/projects/${pid}/tasks`, d),
  get:           (pid: string, tid: string)                         => get<TaskResponse>(`/projects/${pid}/tasks/${tid}`),
  update:        (pid: string, tid: string, d: Partial<CreateTaskPayload & { status: TaskStatus; checklist: ChecklistItem[]; estimatedHours?: number; cycle?: string | null; module?: string | null }>) => patch<TaskResponse>(`/projects/${pid}/tasks/${tid}`, d),
  delete:        (pid: string, tid: string)                         => del<{ success: boolean; message: string }>(`/projects/${pid}/tasks/${tid}`),
  logTime:       (pid: string, tid: string, d: { minutes: number; description?: string }) => post<TaskResponse>(`/projects/${pid}/tasks/${tid}/time-logs`, d),
  addComment:    (pid: string, tid: string, d: { text: string })    => post<{ success: boolean; comment: Comment }>(`/projects/${pid}/tasks/${tid}/comments`, d),
  updateComment: (pid: string, tid: string, cid: string, d: { text: string }) => patch<{ success: boolean; comment: Comment }>(`/projects/${pid}/tasks/${tid}/comments/${cid}`, d),
  deleteComment: (pid: string, tid: string, cid: string)            => del<{ success: boolean; message: string }>(`/projects/${pid}/tasks/${tid}/comments/${cid}`),
};

// ─── Cycles & Modules ─────────────────────────────────────────────────────────

export interface CreateCyclePayload {
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  status?: CycleStatus;
}

export interface CreateModulePayload {
  name: string;
  description?: string;
  status?: ModuleStatus;
  startDate?: string | null;
  targetDate?: string | null;
  lead?: string | null;
}

export const cyclesApi = {
  list: (pid: string) => get<{ success: boolean; cycles: Cycle[] }>(`/projects/${pid}/cycles`),
  get: (pid: string, cid: string) => get<{ success: boolean; cycle: Cycle; tasks: Task[] }>(`/projects/${pid}/cycles/${cid}`),
  create: (pid: string, d: CreateCyclePayload) => post<{ success: boolean; cycle: Cycle }>(`/projects/${pid}/cycles`, d),
  update: (pid: string, cid: string, d: Partial<CreateCyclePayload> & { rolloverToCycleId?: string | null }) =>
    patch<{ success: boolean; cycle: Cycle; rolloverCount?: number }>(`/projects/${pid}/cycles/${cid}`, d),
  delete: (pid: string, cid: string) => del<{ success: boolean; message: string }>(`/projects/${pid}/cycles/${cid}`),
  rollover: (pid: string, cid: string, targetCycleId?: string | null) =>
    post<{ success: boolean; message: string; rolledOverCount: number }>(`/projects/${pid}/cycles/${cid}/rollover`, { targetCycleId }),
};

export const modulesApi = {
  list: (pid: string) => get<{ success: boolean; modules: Module[] }>(`/projects/${pid}/modules`),
  get: (pid: string, mid: string) => get<{ success: boolean; module: Module; tasks: Task[] }>(`/projects/${pid}/modules/${mid}`),
  create: (pid: string, d: CreateModulePayload) => post<{ success: boolean; module: Module }>(`/projects/${pid}/modules`, d),
  update: (pid: string, mid: string, d: Partial<CreateModulePayload>) =>
    patch<{ success: boolean; module: Module }>(`/projects/${pid}/modules/${mid}`, d),
  delete: (pid: string, mid: string) => del<{ success: boolean; message: string }>(`/projects/${pid}/modules/${mid}`),
};

// ─── Project Docs & Pages ─────────────────────────────────────────────────────

export interface Doc {
  _id: string;
  title: string;
  content: string;
  project: string;
  createdBy: User;
  lastEditedBy?: User | null;
  isPinned: boolean;
  tags: string[];
  access: 'members' | 'public_view';
  createdAt: string;
  updatedAt: string;
}

export interface CreateDocPayload {
  title: string;
  content?: string;
  isPinned?: boolean;
  tags?: string[];
  access?: 'members' | 'public_view';
}

export const docsApi = {
  list: (pid: string, params: { search?: string; tag?: string } = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<{ success: boolean; docs: Doc[] }>(`/projects/${pid}/docs${qs ? `?${qs}` : ''}`);
  },
  get: (pid: string, did: string) => get<{ success: boolean; doc: Doc }>(`/projects/${pid}/docs/${did}`),
  create: (pid: string, d: CreateDocPayload) => post<{ success: boolean; doc: Doc }>(`/projects/${pid}/docs`, d),
  update: (pid: string, did: string, d: Partial<CreateDocPayload>) =>
    patch<{ success: boolean; doc: Doc }>(`/projects/${pid}/docs/${did}`, d),
  delete: (pid: string, did: string) => del<{ success: boolean; message: string }>(`/projects/${pid}/docs/${did}`),
};

// ─── Client Intake / CRM Triage ───────────────────────────────────────────────

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketCategory = 'feature_request' | 'bug_report' | 'inquiry' | 'support';
export type TicketStatus = 'pending_review' | 'accepted' | 'declined';

export interface IntakeTicket {
  _id: string;
  title: string;
  description: string;
  project: string;
  clientName: string;
  clientEmail: string;
  company?: string;
  priority: TicketPriority;
  category: TicketCategory;
  status: TicketStatus;
  declineReason?: string;
  convertedToTask?: Task | { _id: string; title: string; status: TaskStatus; priority: TaskPriority } | null;
  reviewedBy?: User | null;
  reviewedAt?: string | null;
  trackingToken?: string;
  createdAt: string;
  updatedAt: string;
}

export type PublicTicketStage = 'received' | 'reviewed' | 'in_progress' | 'done';
export interface PublicTicketStatus {
  project: { name: string; color: string | null };
  ticket: { reference: string; title: string; category: TicketCategory; submittedAt: string; reviewedAt: string | null };
  stages: PublicTicketStage[];
  stage: PublicTicketStage;
  outcome: 'declined' | 'canceled' | null;
  declineReason: string;
  progress: { completed: number; total: number } | null;
  expectedBy: string | null;
  completedAt: string | null;
}

/** Public URL a client can bookmark to follow their ticket. */
export function ticketStatusUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/intake/status/${token}`;
}

export interface CreatePublicTicketPayload {
  title: string;
  description: string;
  clientName: string;
  clientEmail: string;
  company?: string;
  priority?: TicketPriority;
  category?: TicketCategory;
}

export interface ConvertTicketPayload {
  priority?: TaskPriority;
  assignedTo?: string | string[];
  dueDate?: string;
  cycle?: string;
  module?: string;
  customTitle?: string;
  customDescription?: string;
}

export const intakeApi = {
  getPublicInfo: (pid: string) =>
    get<{ success: boolean; project: { _id: string; name: string; description?: string; color?: string } }>(`/intake/${pid}/info`),
  submitPublic: (pid: string, d: CreatePublicTicketPayload) =>
    post<{ success: boolean; message: string; ticket: { _id: string; title: string; createdAt: string; trackingToken?: string } }>(`/intake/${pid}`, d),
  getPublicStatus: (token: string) =>
    get<{ success: boolean; status: PublicTicketStatus }>(`/intake/status/${encodeURIComponent(token)}`),
  list: (pid: string, params: { status?: TicketStatus; category?: TicketCategory; search?: string } = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<{ success: boolean; tickets: IntakeTicket[]; pendingCount: number }>(`/projects/${pid}/intake${qs ? `?${qs}` : ''}`);
  },
  updateStatus: (pid: string, tid: string, d: { status: 'accepted' | 'declined'; declineReason?: string }) =>
    patch<{ success: boolean; ticket: IntakeTicket }>(`/projects/${pid}/intake/${tid}`, d),
  convertToTask: (pid: string, tid: string, d: ConvertTicketPayload) =>
    post<{ success: boolean; message: string; task: Task; ticket: IntakeTicket }>(`/projects/${pid}/intake/${tid}/convert`, d),
  delete: (pid: string, tid: string) => del<{ success: boolean; message: string }>(`/projects/${pid}/intake/${tid}`),
};

export interface AttendanceLog {
  _id: string;
  user: User;
  clockIn: string;
  clockOut: string;
  durationMinutes: number;
  clockInIp?: string | null;
  clockInReportedIp?: string | null;
  clockOutIp?: string | null;
  clockOutReportedIp?: string | null;
  autoClockedOut?: boolean;
  clockInPolicyAllowed?: boolean | null;
  clockOutPolicyAllowed?: boolean | null;
}

export interface TeamAttendanceMember {
  _id: string;
  name: string;
  email: string;
  avatar: string | null;
  isClockedIn?: boolean;
  lastClockIn?: string | null;
  lastClockOut?: string | null;
  lastClockInIp?: string | null;
  lastClockInReportedIp?: string | null;
  lastClockOutIp?: string | null;
  lastClockOutReportedIp?: string | null;
  policyAllowed?: boolean | null;
}

export interface AttendancePolicy {
  allowedOfficeIps: string[];
  strictEnforcement: boolean;
  updatedAt?: string | null;
  canManage?: boolean;
}

export interface AttendancePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AttendanceQueryParams {
  startDate?: string;
  endDate?: string;
  scope?: 'all' | 'mine';
  search?: string;
  page?: number;
  limit?: number;
}

export interface AttendanceLogsResponse {
  success: boolean;
  logs: AttendanceLog[];
  teamAttendance?: TeamAttendanceMember[];
  pagination?: AttendancePagination;
  summary?: {
    filteredTotalMinutes: number;
    myTodayLoggedMinutes: number;
  };
  policy?: AttendancePolicy;
}

export type WorkloadStatus = 'overloaded' | 'busy' | 'ok' | 'idle';
export interface WorkloadPerson {
  user: { _id: string; name: string; avatar: string | null };
  days: { date: string; workedHours: number; loggedHours: number }[];
  totalWorkedHours: number;
  totalLoggedHours: number;
  dailyCapacity: number;
  capacityIsDefault: boolean;
  openTaskCount: number;
  unestimatedCount: number;
  overdueCount: number;
  remainingHours: number;
  dueSoonHours: number;
  loadRatio: number;
  status: WorkloadStatus;
}
export interface WorkloadData { days: string[]; dueSoonDays: number; people: WorkloadPerson[] }

export interface MoraleDay { day: string; responses: number; average: number | null; lowShare: number | null; mine: number | null }
export interface MoraleData {
  minResponses: number;
  series: MoraleDay[];
  overallAverage: number | null;
  weekOverWeek: number | null;
  isTeamView: boolean;
  teamSize: number;
}

export const dashboardApi = {
  getMorale: (days = 30) =>
    get<{ success: boolean; morale: MoraleData }>(`/dashboard/morale?days=${days}&tzOffset=${new Date().getTimezoneOffset()}`),
  getWorkload: (days = 14) =>
    get<{ success: boolean; workload: WorkloadData }>(`/dashboard/workload?days=${days}&tzOffset=${new Date().getTimezoneOffset()}`),
  get:        ()          => get<{ success: boolean; dashboard: DashboardData }>('/dashboard'),
  getProject: (pid: string) => get<{ success: boolean; stats: unknown }>(`/dashboard/project/${pid}`),
  getAttendanceLogs: (params: AttendanceQueryParams = {}) => {
    const sp = new URLSearchParams();
    if (params.startDate) sp.set('startDate', params.startDate);
    if (params.endDate) sp.set('endDate', params.endDate);
    if (params.scope) sp.set('scope', params.scope);
    if (params.search?.trim()) sp.set('search', params.search.trim());
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return get<AttendanceLogsResponse>(`/dashboard/attendance-logs${qs ? `?${qs}` : ''}`);
  },
  getAttendancePolicy: () =>
    get<{ success: boolean; policy: AttendancePolicy }>('/dashboard/attendance-policy'),
  updateAttendancePolicy: (d: { allowedOfficeIps: string[]; strictEnforcement: boolean }) =>
    request<{ success: boolean; policy: AttendancePolicy }>('/dashboard/attendance-policy', {
      method: 'PUT',
      body: JSON.stringify(d),
    }),
};

// ─── Notifications ─────────────────────────────────────────────────────────────

export interface Notification {
  _id: string;
  type: 'mention' | 'assignment' | 'status' | 'comment' | 'system' | 'invitation' | 'kudos';
  text: string;
  isRead: boolean;
  createdAt: string;
  sender?: { _id: string; name: string; avatar: string | null };
  project?: string | { _id: string; name: string; color?: string };
  task?: string;
  invitation?: string | { _id: string; status: 'pending' | 'accepted' | 'declined'; role: string; project?: { _id: string; name: string } };
  isJoined?: boolean;
  invitationStatus?: 'pending' | 'accepted' | 'declined' | 'expired';
}

export interface PaginatedNotificationsResponse {
  success: boolean;
  notifications: Notification[];
  totalCount?: number;
  unreadCount?: number;
  page?: number;
  limit?: number;
  hasMore?: boolean;
}

export const notificationsApi = {
  list: (params: { page?: number; limit?: number } = {}) => {
    const cleanParams: Record<string, string> = {};
    if (params.page !== undefined) cleanParams.page = String(params.page);
    if (params.limit !== undefined) cleanParams.limit = String(params.limit);
    const qs = new URLSearchParams(cleanParams).toString();
    return get<PaginatedNotificationsResponse>(`/notifications${qs ? `?${qs}` : ''}`);
  },
  markAsRead: (notificationIds?: string[]) => patch<{ success: boolean }>('/notifications/read', { notificationIds }),
  startFocus: (d: { minutes?: number; taskId?: string } = {}) => post<{ success: boolean; focusUntil: string }>('/notifications/focus', d),
  stopFocus:  () => del<{ success: boolean; released: number }>('/notifications/focus'),
};

// ─── Kudos ────────────────────────────────────────────────────────────────────

export type KudosTargetType = 'task' | 'comment' | 'doc';
export interface KudosUser { _id: string; name: string; avatar?: string | null }
export interface Kudos {
  _id: string;
  from: KudosUser;
  to: KudosUser;
  project: string | { _id: string; name: string; color?: string };
  targetType: KudosTargetType;
  task?: string | null;
  commentId?: string | null;
  doc?: string | null;
  targetTitle: string;
  message?: string;
  createdAt: string;
}
export interface KudosRecap {
  month: string;
  userId: string;
  receivedCount: number;
  givenCount: number;
  byType: Record<KudosTargetType, number>;
  uniqueGivers: number;
  topGivers: { user: KudosUser; count: number }[];
  received: Kudos[];
  team: { user: KudosUser; received: number; uniqueGivers: number }[] | null;
}

export const kudosApi = {
  listForTask: (pid: string, taskId: string) => get<{ success: boolean; kudos: Kudos[] }>(`/projects/${pid}/kudos?task=${taskId}`),
  listForDoc:  (pid: string, docId: string) => get<{ success: boolean; kudos: Kudos[] }>(`/projects/${pid}/kudos?doc=${docId}`),
  give: (pid: string, d: { targetType: KudosTargetType; targetId: string; commentId?: string; to?: string; message?: string }) =>
    post<{ success: boolean; kudos: Kudos[] }>(`/projects/${pid}/kudos`, d),
  remove: (pid: string, kudosId: string) => del<{ success: boolean }>(`/projects/${pid}/kudos/${kudosId}`),
  recap: (params: { month?: string; user?: string } = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<{ success: boolean; recap: KudosRecap }>(`/dashboard/kudos${qs ? `?${qs}` : ''}`);
  },
};

// ─── Meetings ─────────────────────────────────────────────────────────────────

export interface AgendaItem {
  _id?: string;
  title: string;
  completed: boolean;
}

export interface Meeting {
  _id: string;
  title: string;
  description?: string;
  project?: { _id: string; name: string; color?: string } | null;
  createdBy: User;
  participants: User[];
  startTime: string;
  endTime: string;
  meetLink: string;
  status: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  agenda?: AgendaItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateMeetingPayload {
  title: string;
  description?: string;
  project?: string | null;
  participants?: string[];
  startTime: string;
  endTime: string;
  meetLink?: string;
  agenda?: Array<{ title: string; completed?: boolean }>;
}

export const meetingsApi = {
  list:   (params: { projectId?: string; status?: string; scope?: 'upcoming' | 'past' | 'all' } = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<{ success: boolean; meetings: Meeting[] }>(`/meetings${qs ? `?${qs}` : ''}`);
  },
  getTeammates: () => get<{ success: boolean; teammates: User[] }>('/meetings/teammates'),
  get:    (id: string) => get<{ success: boolean; meeting: Meeting }>(`/meetings/${id}`),
  create: (d: CreateMeetingPayload) => post<{ success: boolean; meeting: Meeting }>('/meetings', d),
  update: (id: string, d: Partial<CreateMeetingPayload & { status: string; agenda: AgendaItem[] }>) => patch<{ success: boolean; meeting: Meeting }>(`/meetings/${id}`, d),
  delete: (id: string) => del<{ success: boolean; message: string }>(`/meetings/${id}`),
};

/**
 * Generates an internal Karyoflow meeting room URL (e.g. /room/karyoflow-sync-xxx).
 * The user's browser URL bar will show our domain fully, keeping all video meetings under Karyoflow branding.
 */
export function generateTaskForgeRoomUrl(title: string = 'sync'): string {
  const slug = (title || 'sync')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .slice(0, 16);
  const roomId = `karyoflow-${slug}-${Date.now().toString(36)}`;
  if (typeof window !== 'undefined' && window.location.origin) {
    return `${window.location.origin}/room/${roomId}`;
  }
  return `/room/${roomId}`;
}

/**
 * Normalizes any meeting link (internal /room/ or external legacy mirotalk)
 * to an internal Karyoflow /room/<roomId> URL, pre-filling user display name and avatar,
 * ensuring our application URL shows fully in the browser address bar.
 */
export function getPersonalizedMeetLink(meetLink: string, userName?: string, userAvatar?: string | null): string {
  if (!meetLink) return meetLink;
  try {
    const base =
      typeof window !== 'undefined'
        ? window.location.origin
        : (process.env.NEXT_PUBLIC_CLIENT_URL || '').trim().replace(/\/+$/, '');

    // If it's a relative /room/ link, resolve cleanly with query params
    if (meetLink.startsWith('/room/')) {
      const url = new URL(meetLink, base || 'https://placeholder.local');
      if (userName) url.searchParams.set('name', userName);
      if (userAvatar) url.searchParams.set('avatar', userAvatar);
      return base ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
    }

    const url = new URL(meetLink, base || 'https://placeholder.local');

    // If it's a legacy or external MiroTalk link, convert it to our native /room/ link!
    if (url.hostname.includes('mirotalk')) {
      let roomId = '';
      if (url.pathname.startsWith('/join/')) {
        roomId = url.pathname.replace('/join/', '');
      } else {
        roomId = url.searchParams.get('room') || '';
      }
      if (roomId) {
        const roomUrl = new URL(`/room/${encodeURIComponent(roomId)}`, base);
        if (userName) roomUrl.searchParams.set('name', userName);
        if (userAvatar) roomUrl.searchParams.set('avatar', userAvatar);
        return roomUrl.toString();
      }
    }

    // If it's already an internal /room/ link on our domain
    if (url.pathname.startsWith('/room/')) {
      if (userName) url.searchParams.set('name', userName);
      if (userAvatar) url.searchParams.set('avatar', userAvatar);
      return url.toString();
    }

    if (url.hostname.includes('jit.si')) {
      const hashParts: string[] = [];
      if (userName) {
        hashParts.push(`userInfo.displayName=${encodeURIComponent(JSON.stringify(userName))}`);
      }
      if (userAvatar) {
        hashParts.push(`userInfo.avatarURL=${encodeURIComponent(JSON.stringify(userAvatar))}`);
      }
      if (hashParts.length > 0) {
        return `${meetLink}#${hashParts.join('&')}`;
      }
      return meetLink;
    }

    // Generic WebRTC / custom video room
    if (userName) url.searchParams.set('name', userName);
    if (userAvatar) url.searchParams.set('avatar', userAvatar);
    return url.toString();
  } catch {
    const sep = meetLink.includes('?') ? '&' : '?';
    const namePart = userName ? `name=${encodeURIComponent(userName)}&` : '';
    const avatarPart = userAvatar ? `avatar=${encodeURIComponent(userAvatar)}&` : '';
    return `${meetLink}${sep}${namePart}${avatarPart}notify=0`;
  }
}

// ─── Subscriptions & Billing ──────────────────────────────────────────────────

export interface SubscriptionPaymentHistory {
  paymentId: string;
  orderId: string;
  amount: number;
  plan: string;
  paidAt: string;
  gateway?: string;
  method?: string;
  paymentMethod?: string;
}

export interface Subscription {
  _id: string;
  user: string;
  plan: 'free' | 'standard' | 'pro';
  status: 'active' | 'trialing' | 'expired' | 'cancelled' | 'pending';
  amount: number;
  currency: string;
  billingCycle: 'monthly' | 'yearly' | 'custom';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  daysRemaining: number;
  isActive: boolean;
  cancelAtPeriodEnd: boolean;
  isLifetime?: boolean;
  isManualGrant?: boolean;
  isCustomGrant?: boolean;
  customDays?: number | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  history: SubscriptionPaymentHistory[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanDetails {
  id: 'free' | 'standard' | 'pro';
  name: string;
  price: number;
  amountInPaise?: number;
  currency?: string;
  interval: string;
  features: string[];
  maxProjects: number;
  maxMembers: number;
}

export interface SubscriptionResponse {
  success: boolean;
  subscription: Subscription;
  plans: Record<string, PlanDetails>;
  razorpayKeyId: string;
  isConfigured: boolean;
  isCoveredByAdmin?: boolean;
  coveringAdminName?: string | null;
  ownedProjectsCount?: number;
}

export interface CreateOrderResponse {
  success: boolean;
  orderId: string;
  order_id?: string;
  amount: number;
  amountInPaise: number;
  currency: string;
  plan: PlanDetails;
  razorpayKeyId: string;
  isLiveConfigured: boolean;
  message?: string;
}

export interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  config?: {
    display?: {
      blocks?: Record<string, {
        name?: string;
        instruments?: Array<{
          method?: string;
          flows?: string[];
          banks?: string[];
          wallets?: string[];
        }>;
      }>;
      sequence?: string[];
      preferences?: {
        show_default_blocks?: boolean;
      };
    };
  };
  method?: {
    upi?: boolean;
    card?: boolean;
    netbanking?: boolean;
    wallet?: boolean;
  };
  handler: (response: RazorpayResponse) => void | Promise<void>;
  modal?: {
    ondismiss?: () => void;
  };
}

export interface RazorpayInstance {
  open: () => void;
  on: (event: string, callback: unknown) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

export interface RazorpayStandardOrderResponse {
  success: boolean;
  order_id: string;
  orderId?: string;
  amount: number;
  currency: string;
  key_id?: string;
  receipt?: string;
  message?: string;
}

export interface RazorpayStandardVerifyResponse {
  success: boolean;
  isPaid: boolean;
  message: string;
  order_id?: string;
  payment_id?: string;
  subscription?: Subscription;
}

export const razorpayApi = {
  createOrder: (data: { amount: number; currency?: string; receipt?: string; plan?: string; notes?: Record<string, string> }) =>
    post<RazorpayStandardOrderResponse>('/create-order', data),
  verifyPayment: (data: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    plan?: string;
  }) => post<RazorpayStandardVerifyResponse>('/verify-payment', data),
};

export const subscriptionApi = {
  get: () => get<SubscriptionResponse>('/subscriptions'),
  createOrder: (plan: 'standard' | 'pro') =>
    post<CreateOrderResponse>('/subscriptions/create-order', { plan }),
  verifyPayment: (data: {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    plan: 'standard' | 'pro';
  }) => post<{ success: boolean; message: string; subscription: Subscription }>('/subscriptions/verify-payment', data),
  cancel: () =>
    post<{ success: boolean; message: string; subscription: Subscription }>('/subscriptions/cancel', {}),
  downloadInvoice: (paymentRef: string) =>
    downloadBlob(`/subscriptions/invoices/${encodeURIComponent(paymentRef)}`, `Karyoflow-Invoice-${paymentRef}.pdf`),
  resetTrial: () =>
    post<{ success: boolean; message: string; subscription: Subscription }>('/subscriptions/reset-trial', {}),
  expireTrial: () =>
    post<{ success: boolean; message: string; subscription: Subscription }>('/subscriptions/expire-trial', {}),
};

// ─── Super Admin Control Panel ────────────────────────────────────────────────

export type TrashItemType =
  | 'project'
  | 'task'
  | 'comment'
  | 'meeting'
  | 'cycle'
  | 'module'
  | 'doc'
  | 'ticket'
  | 'user'
  | 'member'
  | 'invitation'
  | 'blog'
  | 'faq';

export interface TrashItem {
  _id: string;
  parentId?: string;
  type: TrashItemType;
  title: string;
  subtitle: string;
  projectName: string;
  deletedAt: string;
  deletedBy: { _id: string; name: string; email: string; avatar?: string | null } | null;
}

export interface TrashSummary {
  total: number;
  byType: Record<TrashItemType, number>;
}

export interface AdminMetrics {
  totalUsers: number;
  totalProjects: number;
  totalTasks: number;
  totalMeetings: number;
  estimatedMRR: number;
  trashCount?: number;
  trashByType?: Record<string, number>;
  subscriptions: {
    total: number;
    active: number;
    activeStandard: number;
    activePro: number;
    trialing: number;
    expired: number;
    lifetime: number;
    customGrants?: number;
    pageWiseOnly?: number;
  };
  paymentSummary?: {
    totalTransactions: number;
    totalRevenue: number;
    razorpayCount: number;
    adminGrantCount: number;
  };
  recentPayments: Array<{
    paymentId?: string;
    orderId?: string;
    historyIndex?: number;
    amount: number;
    plan: string;
    paidAt: string;
    gateway?: string;
    method?: string;
    userId: string;
    userName?: string;
    userEmail?: string;
    userAccessScope?: AccessScope;
    userAllowedPages?: AppPageKey[];
  }>;
}

export type AdminPaymentTransaction = AdminMetrics['recentPayments'][number];
export type AdminPaymentGatewayFilter = 'all' | 'razorpay' | 'admin';

export interface AdminPaymentsResponse {
  success: boolean;
  transactions: AdminPaymentTransaction[];
  /** Matching rows for the current search + gateway filter. */
  totalCount: number;
  /** Razorpay revenue across all rows matching the current search + gateway filter. */
  filteredRevenue: number;
  /** Per-gateway counts for the current search (ignores the gateway filter). */
  counts: { all: number; razorpay: number; admin: number };
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  avatar?: string | null;
  isActive: boolean;
  isSuperAdmin?: boolean;
  accessScope?: AccessScope;
  allowedPages?: AppPageKey[];
  pageAccessOverride?: boolean;
  isClockedIn?: boolean;
  lastLogin?: string | null;
  lastClockIn?: string | null;
  lastClockOut?: string | null;
  projectAddPrivacy?: ProjectAddPrivacy;
  createdAt: string;
  subscription: Subscription;
  ownedProjectsCount: number;
  memberProjectsCount: number;
}

export interface AdminUserFullDetails {
  user: User & {
    isDeleted?: boolean;
    deletedAt?: string | null;
    deletedBy?: { _id: string; name: string; email: string } | null;
    lastLogin?: string | null;
    updatedAt?: string;
  };
  subscription: Subscription;
  projects: {
    owned: Array<Project & { isDeleted?: boolean }>;
    memberships: Array<{
      _id: string;
      role: 'admin' | 'member';
      joinedAt: string;
      project: Project & { isDeleted?: boolean };
    }>;
  };
  tasks: {
    breakdown: Record<string, number>;
    createdCount: number;
    recentAssigned: Array<{
      _id: string;
      title: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: string | null;
      project: { _id: string; name: string; color?: string } | null;
      updatedAt: string;
    }>;
  };
  attendance: {
    totalLogs: number;
    totalWorkedMinutes: number;
    logs: AttendanceLog[];
  };
  meetings: Meeting[];
  pendingInvitations: ProjectInvitation[];
}

export interface AdminProject {
  _id: string;
  name: string;
  description: string;
  color: string;
  status: string;
  createdBy: User;
  createdAt: string;
  memberCount: number;
  taskStats: { total: number; done: number };
}

export type ActivityCategory = 'CREATE' | 'READ' | 'UPDATE' | 'DELETE' | 'AUTH';

export interface ApiActivityItem {
  _id: string;
  user: { _id: string; name: string; email: string; avatar?: string | null; isSuperAdmin?: boolean } | null;
  userName?: string | null;
  userEmail?: string | null;
  method: string;
  category?: ActivityCategory;
  actionLabel?: string | null;
  path: string;
  statusCode: number;
  ip?: string | null;
  serverIp?: string | null;
  clientReportedIp?: string | null;
  userAgent?: string | null;
  durationMs: number;
  outcomeMessage?: string | null;
  requestPayload?: unknown;
  responsePayload?: unknown;
  impersonatedBy?: { _id: string; name: string; email: string } | null;
  createdAt: string;
}

export type AdminNotificationFilter = 'all' | 'auth' | 'changes';

export interface AdminNotificationItem {
  _id: string;
  user: { _id: string; name: string; email: string; avatar?: string | null; isSuperAdmin?: boolean } | null;
  userName?: string | null;
  userEmail?: string | null;
  method: string;
  category: ActivityCategory;
  actionLabel: string;
  path: string;
  statusCode: number;
  ip?: string | null;
  outcomeMessage?: string | null;
  impersonatedBy?: { _id: string; name: string; email: string } | null;
  createdAt: string;
  isRead: boolean;
}

export interface AdminNotificationsResponse {
  success: boolean;
  notifications: AdminNotificationItem[];
  totalCount: number;
  unreadCount: number;
  readAt: string | null;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface AdminActivityResponse {
  success: boolean;
  logs: ApiActivityItem[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: {
    range?: '24h' | '7d' | 'all';
    totalMatching?: number;
    totalLast24h: number;
    uniqueIpsCount?: number;
    uniqueIpsLast24h: number;
    errorsCount?: number;
    errorsLast24h: number;
    retentionDays?: number;
  };
}

export interface AdminAttendanceResponse {
  success: boolean;
  logs: AttendanceLog[];
  liveUsers: Array<TeamAttendanceMember & { isActive?: boolean }>;
  usersDirectory: Array<{ _id: string; name: string; email: string; isClockedIn: boolean }>;
  summary: {
    totalLogs: number;
    totalMinutes: number;
    currentlyClockedInCount: number;
    autoClockOutCount: number;
  };
  policy: AttendancePolicy;
  pagination: AttendancePagination;
}

export const adminApi = {
  getMetrics: () => get<{ success: boolean; metrics: AdminMetrics }>('/admin/metrics'),
  getAttendance: (params: { userId?: string; search?: string; startDate?: string; endDate?: string; type?: 'all' | 'standard' | 'auto'; page?: number; limit?: number } = {}) => {
    const cleanParams: Record<string, string> = {};
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== '') {
        cleanParams[k] = String(v);
      }
    });
    const qs = new URLSearchParams(cleanParams).toString();
    return get<AdminAttendanceResponse>(`/admin/attendance${qs ? `?${qs}` : ''}`);
  },
  updateAttendancePolicy: (data: { allowedOfficeIps: string[]; strictEnforcement: boolean }) =>
    request<{ success: boolean; policy: AttendancePolicy }>('/admin/attendance/policy', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  forceClockOutUser: (userId: string) =>
    post<{ success: boolean; message: string; user: User }>(`/admin/attendance/users/${userId}/force-clockout`, {}),
  getActivity: (params: { search?: string; method?: string; category?: string; status?: string; userId?: string; range?: '24h' | '7d' | 'all'; page?: number; limit?: number } = {}) => {
    const cleanParams: Record<string, string> = {};
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== '') {
        cleanParams[k] = String(v);
      }
    });
    const qs = new URLSearchParams(cleanParams).toString();
    return get<AdminActivityResponse>(`/admin/activity${qs ? `?${qs}` : ''}`);
  },
  getNotifications: (params: { page?: number; limit?: number; filter?: AdminNotificationFilter } = {}) => {
    const cleanParams: Record<string, string> = {};
    if (params.page !== undefined) cleanParams.page = String(params.page);
    if (params.limit !== undefined) cleanParams.limit = String(params.limit);
    if (params.filter) cleanParams.filter = params.filter;
    const qs = new URLSearchParams(cleanParams).toString();
    return get<AdminNotificationsResponse>(`/admin/notifications${qs ? `?${qs}` : ''}`);
  },
  markNotificationsRead: () => patch<{ success: boolean; readAt: string; unreadCount: number }>('/admin/notifications/read', {}),
  getPayments: (params: { search?: string; gateway?: AdminPaymentGatewayFilter; page?: number; limit?: number; export?: boolean } = {}) => {
    const cleanParams: Record<string, string> = {};
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false || String(v) === '') return;
      cleanParams[k] = v === true ? '1' : String(v);
    });
    const qs = new URLSearchParams(cleanParams).toString();
    return get<AdminPaymentsResponse>(`/admin/payments${qs ? `?${qs}` : ''}`);
  },
  downloadInvoice: (userId: string, paymentRef: string) =>
    downloadBlob(
      `/admin/payments/${encodeURIComponent(userId)}/invoices/${encodeURIComponent(paymentRef)}`,
      `Karyoflow-Invoice-${paymentRef}.pdf`
    ),
  getUsers: (params: { search?: string; status?: string; plan?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return get<{ success: boolean; users: AdminUser[]; totalCount: number; page: number; limit: number }>(`/admin/users${qs ? `?${qs}` : ''}`);
  },
  getUserDetails: (userId: string) =>
    get<{ success: boolean; account: AdminUserFullDetails }>(`/admin/users/${userId}`),
  impersonateUser: (userId: string) =>
    post<{
      success: boolean;
      message: string;
      token: string;
      user: User;
      impersonator: { _id: string; name: string; email: string };
    }>(`/admin/users/${userId}/impersonate`, {}),
  updateSubscription: (
    userId: string,
    data: {
      action: 'custom_access' | 'grant_lifetime' | 'extend_trial' | 'set_plan' | 'expire' | 'reset_trial' | 'page_access';
      plan?: 'free' | 'standard' | 'pro';
      status?: 'active' | 'trialing' | 'expired' | 'cancelled';
      days?: number;
      mode?: 'set_from_now' | 'add_days';
      isLifetime?: boolean;
      note?: string;
      accessScope?: AccessScope;
      allowedPages?: AppPageKey[];
    }
  ) => patch<{ success: boolean; message: string; subscription: Subscription | null; user?: User }>(`/admin/users/${userId}/subscription`, data),
  updatePageAccess: (
    userId: string,
    data: {
      accessScope: AccessScope;
      allowedPages: AppPageKey[];
    }
  ) => patch<{ success: boolean; message: string; user: User }>(`/admin/users/${userId}/page-access`, data),
  toggleSuperAdmin: (userId: string, isSuperAdmin: boolean) =>
    patch<{ success: boolean; message: string; user: User }>(`/admin/users/${userId}/role`, { isSuperAdmin }),
  toggleUserStatus: (userId: string, isActive: boolean) =>
    patch<{ success: boolean; message: string; user: User }>(`/admin/users/${userId}/status`, { isActive }),
  deleteUser: (userId: string) =>
    del<{ success: boolean; permanentlyDeleted?: boolean; message: string }>(`/admin/users/${userId}`),
  getProjects: () => get<{ success: boolean; projects: AdminProject[] }>('/admin/projects'),
  deleteProject: (projectId: string) =>
    del<{ success: boolean; permanentlyDeleted?: boolean; message: string }>(`/admin/projects/${projectId}`),
  getTrash: (type: string = 'all') =>
    get<{ success: boolean; items: TrashItem[]; summary: TrashSummary }>(`/admin/trash?type=${encodeURIComponent(type)}`),
  restoreTrashItem: (type: TrashItemType, id: string) =>
    post<{ success: boolean; message: string }>(`/admin/trash/${type}/${id}/restore`, {}),
  permanentDeleteTrashItem: (type: TrashItemType, id: string) =>
    del<{ success: boolean; message: string }>(`/admin/trash/${type}/${id}`),

  // Staff admin accounts (Super Admin only)
  getAdmins: () => get<{ success: boolean; admins: StaffAdmin[] }>('/admin/admins'),
  createAdmin: (data: { name: string; email: string; password: string; permissions: AdminPermissions }) =>
    post<{ success: boolean; message: string; admin: StaffAdmin }>('/admin/admins', data),
  updateAdmin: (
    adminId: string,
    data: { name?: string; permissions?: AdminPermissions; isActive?: boolean; password?: string }
  ) => patch<{ success: boolean; message: string; admin: StaffAdmin }>(`/admin/admins/${adminId}`, data),
  deleteAdmin: (adminId: string) => del<{ success: boolean; message: string }>(`/admin/admins/${adminId}`),

  // Blog posts
  getBlogs: (params: { search?: string; status?: 'all' | BlogStatus } = {}) => {
    const clean: Record<string, string> = {};
    if (params.search) clean.search = params.search;
    if (params.status && params.status !== 'all') clean.status = params.status;
    const qs = new URLSearchParams(clean).toString();
    return get<{ success: boolean; posts: BlogPost[]; counts: { all: number; published: number; draft: number } }>(
      `/admin/blogs${qs ? `?${qs}` : ''}`
    );
  },
  /** Uploads a blog image (data URI) to Cloudinary; returns its https URL. */
  uploadBlogImage: (image: string, kind: 'cover' | 'inline' = 'inline') =>
    post<{ success: boolean; url: string; width?: number; height?: number }>('/admin/blogs/upload-image', { image, kind }),
  getBlog: (postId: string) => get<{ success: boolean; post: BlogPost }>(`/admin/blogs/${postId}`),
  createBlog: (data: BlogPayload) => post<{ success: boolean; message: string; post: BlogPost }>('/admin/blogs', data),
  updateBlog: (postId: string, data: Partial<BlogPayload>) =>
    patch<{ success: boolean; message: string; post: BlogPost }>(`/admin/blogs/${postId}`, data),
  // FAQs
  getFaqs: () =>
    get<{ success: boolean; faqs: Faq[]; counts: { all: number; published: number; draft: number } }>('/admin/faqs'),
  createFaq: (data: FaqPayload) => post<{ success: boolean; message: string; faq: Faq }>('/admin/faqs', data),
  updateFaq: (faqId: string, data: Partial<FaqPayload>) =>
    patch<{ success: boolean; message: string; faq: Faq }>(`/admin/faqs/${faqId}`, data),
  reorderFaqs: (ids: string[]) => patch<{ success: boolean; message: string }>('/admin/faqs/reorder', { ids }),
  /** Moves the FAQ to Trash (restore it from Trash & Recovery). */
  deleteFaq: (faqId: string) => del<{ success: boolean; softDeleted?: boolean; message: string }>(`/admin/faqs/${faqId}`),

  /** Moves the post to Trash (restore it from Trash & Recovery). */
  deleteBlog: (postId: string) => del<{ success: boolean; softDeleted?: boolean; message: string }>(`/admin/blogs/${postId}`),
};

// ─── Staff admins & blog ──────────────────────────────────────────────────────

export interface StaffAdmin {
  _id: string;
  name: string;
  email: string;
  avatar?: string;
  isActive: boolean;
  adminPermissions: AdminPermissions;
  lastLogin?: string;
  createdAt: string;
  updatedAt?: string;
}

export type BlogStatus = 'draft' | 'published';

export interface BlogPost {
  _id: string;
  title: string;
  slug: string;
  excerpt?: string;
  content?: string;
  coverImage?: string;
  tags: string[];
  status: BlogStatus;
  publishedAt?: string | null;
  metaTitle?: string;
  metaDescription?: string;
  readingMinutes?: number;
  authorName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BlogPayload {
  title: string;
  slug?: string;
  excerpt?: string;
  content: string;
  coverImage?: string;
  tags?: string[];
  status: BlogStatus;
  metaTitle?: string;
  metaDescription?: string;
  authorName?: string;
}

export interface Faq {
  _id: string;
  question: string;
  /** Markdown */
  answer: string;
  category: string;
  status: BlogStatus;
  showOnHome: boolean;
  order: number;
  updatedAt?: string;
}

export interface FaqPayload {
  question: string;
  answer: string;
  category?: string;
  status: BlogStatus;
  showOnHome?: boolean;
}

export interface PublicBlogListResponse {
  success: boolean;
  posts: BlogPost[];
  tags: string[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ─── Token helpers ────────────────────────────────────────────────────────────

const BUILD_TIME_COOKIE_DOMAIN = (process.env.NEXT_PUBLIC_COOKIE_DOMAIN || '').trim();

function hasSharedCookieDomain(): boolean {
  return Boolean((BUILD_TIME_COOKIE_DOMAIN || process.env.NEXT_PUBLIC_COOKIE_DOMAIN || '').trim());
}

function clearLegacyJsCookie(): void {
  if (typeof document === 'undefined') return;
  const secureAttr = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`;
}

async function syncHttpOnlySessionCookie(token: string | null): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    // When backend sets a shared parent domain cookie (e.g. COOKIE_DOMAIN=.domain.com),
    // clean up any host-only cookie instead of creating a second cookie entry.
    if (token && !hasSharedCookieDomain()) {
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        credentials: 'same-origin',
      });
    } else {
      await fetch('/api/auth/session', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
    }
  } catch {
    // Ignore transient cookie-sync errors
  }
}

export const tokenHelpers = {
  set: (t: string) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', t);
      clearLegacyJsCookie();
      void syncHttpOnlySessionCookie(t);
    }
  },
  setSession: async (t: string): Promise<void> => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', t);
      clearLegacyJsCookie();
      await syncHttpOnlySessionCookie(t);
    }
  },
  clear: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      clearLegacyJsCookie();
      void syncHttpOnlySessionCookie(null);
    }
  },
  clearSession: async (): Promise<void> => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      clearLegacyJsCookie();
      await syncHttpOnlySessionCookie(null);
    }
  },
  get: getToken,
};
