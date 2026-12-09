'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { projectsApi, authApi, Project, AppPageKey } from '@/lib/api';
import { hasPageAccess } from '@/lib/pageAccess';
import { pushWithLoader } from '@/lib/urlNav';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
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
  icon: React.ComponentType<{ size: number; color?: string }>;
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
    close();
    try {
      const res = user?.isClockedIn ? await authApi.clockOut() : await authApi.clockIn();
      if (res.success && setUser) {
        setUser(res.user);
      }
    } catch (err) {
      console.error(err);
    }
  }, [close, user, setUser]);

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
      title: user?.isClockedIn ? 'Clock Out' : 'Clock In',
      subtitle: user?.isClockedIn ? 'End your shift' : 'Begin your shift',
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
        className="top-[15vh] flex max-w-[calc(100%-2rem)] translate-y-0 flex-col gap-0 overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-0 shadow-[var(--shadow-popover)] ring-0 outline-none sm:max-w-[580px]"
        onKeyDown={onKeyDown}
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        {/* Search Input Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '12px 16px',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <Search size={18} color="var(--color-text-muted)" />
          <Input
            ref={inputRef}
            type="text"
            placeholder="Type a command or jump to project… (Esc to exit)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            aria-label="Search commands and projects"
            className="h-auto flex-1 rounded-none border-0 bg-transparent p-0 text-base text-[var(--color-text)] shadow-none outline-none focus:shadow-none focus-visible:ring-0 focus-visible:outline-none md:text-base dark:bg-transparent"
          />
          <kbd
            style={{
              fontSize: 12,
              fontWeight: 500,
              padding: '2px 8px',
              borderRadius: 4,
              background: 'var(--color-neutral-soft)',
              color: 'var(--color-text-muted)',
            }}
          >
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div style={{ maxHeight: 380, overflowY: 'auto', padding: 8 }}>
          {filteredItems.length === 0 ? (
            <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
              <p style={{ fontSize: 14 }}>No matching commands or projects found.</p>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const Icon = item.icon;

              return (
                <div
                  key={item.id}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: isSelected ? 'var(--color-primary-soft)' : 'transparent',
                    transition: 'background-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: isSelected ? 'var(--color-surface)' : 'var(--color-bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: isSelected ? 'var(--color-primary)' : 'var(--color-text-muted)',
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: isSelected ? 'var(--color-primary)' : 'var(--color-text)',
                        }}
                      >
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--color-neutral-text)',
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'var(--color-neutral-soft)',
                      }}
                    >
                      {item.category}
                    </span>
                    {isSelected && <CornerDownLeft size={14} color="var(--color-primary)" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts helper */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 16px',
            background: 'var(--color-bg)',
            borderTop: '1px solid var(--color-border)',
            fontSize: 12,
            color: 'var(--color-text-muted)',
          }}
        >
          <div style={{ display: 'flex', gap: 12 }}>
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>esc Dismiss</span>
          </div>
          <span style={{ color: 'var(--color-primary)', fontWeight: 500 }}>Karyoflow ⌘K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
