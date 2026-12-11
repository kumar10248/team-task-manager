'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { projectsApi, authApi, Project, AppPageKey } from '@/lib/api';
import { hasPageAccess } from '@/lib/pageAccess';
import { pushWithLoader } from '@/lib/urlNav';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/Toast';
import { cn } from '@/lib/utils';
import {
  Search,
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Settings,
  Clock,
  Plus,
  CornerDownLeft,
  Video,
} from 'lucide-react';

interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ size: number; color?: string; className?: string }>;
  action: () => void;
  category: 'Navigation' | 'Projects' | 'Actions';
  pageKey?: AppPageKey;
}

export default function CommandPalette() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [clockBusy, setClockBusy] = useState(false);
  const toast = useToast();

  const close = useCallback(() => {
    setIsOpen(false);
    setQuery('');
    setSelectedIndex(0);
  }, []);

  // Load project list when palette opens
  useEffect(() => {
    if (isOpen && user) {
      projectsApi
        .list()
        .then((res) => setProjects(res.projects || []))
        .catch(console.error);
    }
  }, [isOpen, user]);

  // Global shortcut listener (⌘K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        setQuery('');
        setSelectedIndex(0);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navigateTo = useCallback(
    (href: string) => {
      close();
      pushWithLoader(router, href);
    },
    [close, router]
  );

  const toggleClock = useCallback(async () => {
    if (clockBusy || !user) return;
    setClockBusy(true);
    close();
    const wasClockedIn = Boolean(user.isClockedIn);
    try {
      const res = wasClockedIn ? await authApi.clockOut() : await authApi.clockIn();
      if (res.success && setUser) {
        setUser(res.user);
        toast(wasClockedIn ? 'Clocked out' : 'Clocked in');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update attendance', 'error');
    } finally {
      setClockBusy(false);
    }
  }, [clockBusy, close, user, setUser, toast]);

  // Build items list
  const rawDefaultItems: CommandItem[] = [
    {
      id: 'nav-dashboard',
      title: 'Dashboard',
      subtitle: 'Overview & metrics',
      icon: LayoutDashboard,
      category: 'Navigation',
      pageKey: 'dashboard',
      action: () => navigateTo('/dashboard'),
    },
    {
      id: 'nav-projects',
      title: 'Projects',
      subtitle: 'View all projects and boards',
      icon: FolderKanban,
      category: 'Navigation',
      pageKey: 'projects',
      action: () => navigateTo('/projects'),
    },
    {
      id: 'nav-tasks',
      title: 'My Tasks',
      subtitle: 'Assigned to me',
      icon: CheckSquare,
      category: 'Navigation',
      pageKey: 'tasks',
      action: () => navigateTo('/tasks'),
    },
    {
      id: 'nav-attendance',
      title: 'Attendance',
      subtitle: 'Check in/out & view team shift logs',
      icon: Clock,
      category: 'Navigation',
      pageKey: 'attendance',
      action: () => navigateTo('/attendance'),
    },
    {
      id: 'nav-meetings',
      title: 'Meetings',
      subtitle: 'Schedule video calls & view agendas',
      icon: Video,
      category: 'Navigation',
      pageKey: 'meetings',
      action: () => navigateTo('/meetings'),
    },
    {
      id: 'nav-settings',
      title: 'Settings',
      subtitle: 'Profile and preferences',
      icon: Settings,
      category: 'Navigation',
      pageKey: 'settings',
      action: () => navigateTo('/settings'),
    },
    {
      id: 'action-clock',
      title: clockBusy ? 'Updating clock status…' : user?.isClockedIn ? 'Clock Out' : 'Clock In',
      subtitle: clockBusy ? 'Please wait' : user?.isClockedIn ? 'End your shift' : 'Begin your shift',
      icon: Clock,
      category: 'Actions',
      pageKey: 'attendance',
      action: toggleClock,
    },
    {
      id: 'action-schedule-meeting',
      title: 'Schedule Meeting',
      subtitle: 'Instant video room & project sync',
      icon: Video,
      category: 'Actions',
      pageKey: 'meetings',
      action: () => navigateTo('/meetings?action=new'),
    },
    {
      id: 'action-new-project',
      title: 'Create New Project',
      subtitle: 'Set up a new team workspace',
      icon: Plus,
      category: 'Actions',
      pageKey: 'projects',
      action: () => navigateTo('/projects'),
    },
  ];

  const defaultItems = rawDefaultItems.filter((item) => hasPageAccess(user, item.pageKey));

  const projectItems: CommandItem[] = hasPageAccess(user, 'projects')
    ? projects.map((p) => ({
        id: `project-${p._id}`,
        title: p.name,
        subtitle: `${p.taskStats?.done ?? 0}/${p.taskStats?.total ?? 0} tasks completed`,
        icon: FolderKanban,
        category: 'Projects',
        pageKey: 'projects',
        action: () => navigateTo(`/projects/${p._id}`),
      }))
    : [];

  const allItems = [...defaultItems, ...projectItems];

  const filteredItems = allItems.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
      item.category.toLowerCase().includes(q)
    );
  });

  // Handle arrow keys and enter
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        filteredItems[selectedIndex].action();
      }
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent
        showCloseButton={false}
        initialFocus={inputRef}
        aria-label="Command palette"
        className="top-[14vh] flex max-w-[calc(100%-1.5rem)] translate-y-0 flex-col gap-3 !border-0 !bg-transparent p-0 !shadow-none !backdrop-blur-none ring-0 outline-none sm:top-[16vh] sm:max-w-[38.5714rem]"
        onKeyDown={onKeyDown}
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>

        {/* Top Floating Glass Search Pill */}
        <div className="tf-liquid-spotlight-pill flex h-14 items-center gap-3 rounded-full px-5">
          <Search size={18} className="shrink-0 text-slate-600 dark:text-white/75" />
          <Input
            ref={inputRef}
            type="text"
            placeholder="Search commands or jump to project…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            aria-label="Search commands and projects"
            className="h-auto flex-1 !rounded-none !border-0 !bg-transparent p-0 text-[1.1071rem] font-normal text-slate-900 !shadow-none !backdrop-blur-none outline-none placeholder:text-slate-500 focus:!bg-transparent focus-visible:!border-0 focus-visible:!bg-transparent focus-visible:!ring-0 focus-visible:outline-none dark:!bg-transparent dark:text-white dark:placeholder:text-white/55 dark:focus-visible:!bg-transparent"
          />
          <button
            type="button"
            onClick={close}
            title="Dismiss (Esc)"
            className="shrink-0 rounded-xl border border-black/12 bg-white/50 px-2.5 py-1 text-xs font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white/80 dark:border-white/25 dark:bg-white/10 dark:text-white/85 dark:hover:bg-white/20"
          >
            ⌘K
          </button>
        </div>

        {/* Bottom Floating Detached Glass Results Card */}
        <div className="tf-liquid-spotlight-card overflow-hidden rounded-[1.8571rem] p-2">
          <div className="tf-glass-spotlight-list max-h-[24.2857rem] overflow-y-auto">
            {filteredItems.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-600 dark:text-white/65">
                No matching commands or projects found.
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {filteredItems.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const Icon = item.icon;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => item.action()}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-full px-4 py-2.5 text-left transition-all duration-150 focus:outline-none',
                        isSelected
                          ? 'bg-white/75 text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.98),0_6px_18px_rgba(15,23,42,0.08)] dark:bg-white/16 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.34),inset_0_-1px_0_rgba(255,255,255,0.12)]'
                          : 'text-slate-700 hover:bg-white/35 dark:text-white/80 dark:hover:bg-white/8',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon
                          size={16}
                          className={cn(
                            'shrink-0 transition-opacity',
                            isSelected ? 'text-primary opacity-100 dark:text-white' : 'opacity-65',
                          )}
                        />
                        <span
                          className={cn(
                            'truncate text-[1.0357rem]',
                            isSelected ? 'font-semibold' : 'font-normal',
                          )}
                        >
                          {item.title}
                        </span>
                        {item.subtitle && (
                          <span
                            className={cn(
                              'hidden truncate text-xs sm:inline',
                              isSelected ? 'text-slate-500 dark:text-white/70' : 'text-slate-400 dark:text-white/45',
                            )}
                          >
                            {item.subtitle}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2 text-xs">
                        {isSelected ? (
                          <CornerDownLeft size={14} className="text-slate-600 dark:text-white/80" />
                        ) : (
                          <span className="text-[0.7857rem] font-medium text-slate-400 dark:text-white/45">
                            {item.category}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
