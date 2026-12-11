'use client';
import Link from 'next/link';
import { Module, ModuleStatus } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Plus, ArrowRight, Pencil, Flag, Package, Trash2 } from 'lucide-react';

interface ModulesTabProps {
  modules: Module[];
  myRole: 'admin' | 'member';
  isLocked: boolean;
  buildModuleTasksHref?: (moduleId: string) => string;
  onCreateModule: () => void;
  onEditModule: (module: Module) => void;
  onDeleteModule: (module: Module) => void;
  onViewModuleTasks: (moduleId: string) => void;
}

export default function ModulesTab({
  modules,
  myRole,
  isLocked,
  buildModuleTasksHref,
  onCreateModule,
  onEditModule,
  onDeleteModule,
  onViewModuleTasks,
}: ModulesTabProps) {
  return (
    <div style={{ maxWidth: 1100, ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}) }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Package size={18} color="var(--color-primary)" />
            Feature Modules & Epics
          </h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 4 }}>
            Group related tasks into functional milestones, designate module leads, and track cross-sprint feature progress.
          </p>
        </div>
        {myRole === 'admin' && !isLocked && (
          <Button
            onClick={onCreateModule}
            className="gap-2"
          >
            <Plus size={16} /> New Feature Module
          </Button>
        )}
      </div>

      {/* Modules Grid */}
      {modules.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
          {modules.map((m) => {
            const total = m.totalTasks || 0;
            const completed = m.completedTasks || 0;
            const pct = m.progressPct || 0;
            const leadObj = typeof m.lead === 'object' && m.lead ? m.lead : null;

            const statusColors: Record<ModuleStatus, { bg: string; text: string; border: string }> = {
              planned: { bg: 'var(--color-neutral-soft)', text: 'var(--color-neutral-text)', border: 'transparent' },
              in_progress: { bg: 'var(--color-primary-soft)', text: 'var(--color-primary)', border: 'transparent' },
              paused: { bg: 'var(--color-warning-bg)', text: 'var(--color-warning-text)', border: 'transparent' },
              completed: { bg: 'var(--color-success-bg)', text: 'var(--color-success-text)', border: 'transparent' },
              canceled: { bg: 'var(--color-neutral-soft)', text: 'var(--color-neutral-text)', border: 'transparent' },
            };
            const sc = statusColors[m.status] || statusColors.planned;

            return (
              <Card
                key={m._id}
                className="gap-0 py-0 ring-0"
                style={{
                  padding: 24,
                  borderRadius: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  border: '1px solid var(--color-border)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <Badge
                      variant="outline"
                      className="h-auto capitalize"
                      style={{
                        background: sc.bg,
                        color: sc.text,
                        border: `1px solid ${sc.border}`,
                      }}
                    >
                      {m.status.replace('_', ' ')}
                    </Badge>
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      {total} {total === 1 ? 'task' : 'tasks'}
                    </span>
                  </div>

                  <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 4px' }}>
                    {m.name}
                  </h4>
                  {m.description && (
                    <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: '0 0 12px', lineHeight: 1.5 }}>
                      {m.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Lead:</span>
                    {leadObj ? (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Avatar className="size-[1.2857rem]">
                          {leadObj.avatar && <AvatarImage src={leadObj.avatar} alt={leadObj.name} />}
                          <AvatarFallback className="bg-brand text-[0.8571rem] font-semibold text-white">
                            {leadObj.name?.[0]?.toUpperCase() || 'U'}
                          </AvatarFallback>
                        </Avatar>
                        <span style={{ fontSize: 12, color: 'var(--color-text)', fontWeight: 500 }}>
                          {leadObj.name}
                        </span>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        None assigned
                      </span>
                    )}
                  </div>

                  {m.targetDate && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 16 }}>
                      <Flag size={12} />
                      <span>Target: {new Date(m.targetDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, fontSize: 12 }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>{completed} of {total} done</span>
                    <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>{pct}%</span>
                  </div>
                  <Progress
                    value={pct}
                    className={`mb-4 gap-0 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-[var(--color-neutral-soft)] ${
                      pct === 100
                        ? '[&_[data-slot=progress-indicator]]:bg-success'
                        : '[&_[data-slot=progress-indicator]]:bg-brand'
                    }`}
                  />

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
                    {buildModuleTasksHref ? (
                      <Link
                        href={buildModuleTasksHref(m._id)}
                        style={{ textDecoration: 'none', color: 'var(--color-primary)', fontSize: 12, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: 0 }}
                      >
                        View tasks <ArrowRight size={12} />
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => onViewModuleTasks(m._id)}
                        className="h-auto px-0 text-xs text-brand"
                      >
                        View tasks <ArrowRight size={12} />
                      </Button>
                    )}
                    {myRole === 'admin' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onEditModule(m)}
                          className="text-muted-foreground hover:text-foreground"
                          title="Edit module"
                        >
                          <Pencil size={13} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onDeleteModule(m)}
                          className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
                          title="Delete module"
                        >
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card
          className="tf-card-pad block gap-0 py-0"
          style={{
            textAlign: 'center',
            borderRadius: 12,
            maxWidth: 500,
            margin: '32px auto',
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: 'var(--color-primary-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Package size={24} color="var(--color-primary)" />
          </div>
          <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px' }}>
            No Feature Modules Yet
          </h4>
          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', lineHeight: 1.5, margin: '0 0 24px' }}>
            Break down your project into high-level feature modules (like &apos;User Auth&apos;, &apos;Payments&apos;, &apos;Analytics&apos;) to group tasks and track major milestone deliverables.
          </p>
          {myRole === 'admin' && !isLocked && (
            <Button
              type="button"
              variant="outline"
              onClick={onCreateModule}
              className="gap-2"
            >
              <Plus size={15} /> Create First Feature Module
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
