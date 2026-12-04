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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Package size={22} color="#c084fc" />
            Feature Modules & Epics
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', marginTop: 4 }}>
            Group related tasks into functional milestones, designate module leads, and track cross-sprint feature progress.
          </p>
        </div>
        {myRole === 'admin' && !isLocked && (
          <Button
            onClick={onCreateModule}
            size="lg"
            className="gap-2 px-4 text-[13px] text-white hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #a855f7, #7c3aed)' }}
          >
            <Plus size={16} /> New Feature Module
          </Button>
        )}
      </div>

      {/* Modules Grid */}
      {modules.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 20 }}>
          {modules.map((m) => {
            const total = m.totalTasks || 0;
            const completed = m.completedTasks || 0;
            const pct = m.progressPct || 0;
            const leadObj = typeof m.lead === 'object' && m.lead ? m.lead : null;

            const statusColors: Record<ModuleStatus, { bg: string; text: string; border: string }> = {
              planned: { bg: 'rgba(148, 163, 184, 0.1)', text: '#94a3b8', border: 'rgba(148, 163, 184, 0.25)' },
              in_progress: { bg: 'rgba(129, 140, 248, 0.1)', text: '#a5b4fc', border: 'rgba(129, 140, 248, 0.25)' },
              paused: { bg: 'rgba(251, 191, 36, 0.1)', text: '#fbbf24', border: 'rgba(251, 191, 36, 0.25)' },
              completed: { bg: 'rgba(74, 222, 128, 0.1)', text: '#4ade80', border: 'rgba(74, 222, 128, 0.25)' },
              canceled: { bg: 'rgba(239, 68, 68, 0.1)', text: '#f87171', border: 'rgba(239, 68, 68, 0.25)' },
            };
            const sc = statusColors[m.status] || statusColors.planned;

            return (
              <Card
                key={m._id}
                className="gap-0 border-border/80 bg-card/60 py-0 ring-0 backdrop-blur-xl"
                style={{
                  padding: 22,
                  borderRadius: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  transition: 'all 0.2s',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <Badge
                      variant="outline"
                      className="h-auto"
                      style={{
                        fontSize: 10,
                        fontFamily: 'Outfit, sans-serif',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        padding: '3px 9px',
                        borderRadius: 12,
                        background: sc.bg,
                        color: sc.text,
                        border: `1px solid ${sc.border}`,
                        letterSpacing: '0.04em',
                      }}
                    >
                      {m.status.replace('_', ' ')}
                    </Badge>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                      {total} {total === 1 ? 'task' : 'tasks'}
                    </span>
                  </div>

                  <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                    {m.name}
                  </h4>
                  {m.description && (
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', margin: '0 0 14px', lineHeight: 1.5 }}>
                      {m.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <span style={{ fontSize: 11, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Lead:</span>
                    {leadObj ? (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Avatar className="size-[18px]">
                          {leadObj.avatar && <AvatarImage src={leadObj.avatar} alt={leadObj.name} />}
                          <AvatarFallback className="bg-[var(--accent-primary)] text-[10px] font-semibold text-white">
                            {leadObj.name?.[0]?.toUpperCase() || 'U'}
                          </AvatarFallback>
                        </Avatar>
                        <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)', fontWeight: 500 }}>
                          {leadObj.name}
                        </span>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        None assigned
                      </span>
                    )}
                  </div>

                  {m.targetDate && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)', marginBottom: 16 }}>
                      <Flag size={12} color="#c084fc" />
                      <span>Target: {new Date(m.targetDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, fontSize: 11, fontFamily: 'Outfit, sans-serif' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>{completed} of {total} done</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{pct}%</span>
                  </div>
                  <Progress
                    value={pct}
                    className={`mb-3.5 gap-0 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-white/5 ${
                      pct === 100
                        ? '[&_[data-slot=progress-indicator]]:bg-[#4ade80]'
                        : '[&_[data-slot=progress-indicator]]:bg-linear-to-r [&_[data-slot=progress-indicator]]:from-[#c084fc] [&_[data-slot=progress-indicator]]:to-[#a855f7]'
                    }`}
                  />

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTop: '1px solid rgba(255, 255, 255, 0.04)' }}>
                    {buildModuleTasksHref ? (
                      <Link
                        href={buildModuleTasksHref(m._id)}
                        style={{ textDecoration: 'none', color: '#c084fc', fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: 0 }}
                      >
                        View tasks <ArrowRight size={12} />
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => onViewModuleTasks(m._id)}
                        className="h-auto px-0 text-purple-400"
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
                          className="text-muted-foreground hover:text-red-400"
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
          className="tf-card-pad block gap-0 border-border/80 bg-card/60 py-0 backdrop-blur-xl"
          style={{
            textAlign: 'center',
            borderRadius: 16,
            maxWidth: 500,
            margin: '32px auto',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'rgba(168, 85, 247, 0.1)',
              border: '1px solid rgba(168, 85, 247, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Package size={26} color="#c084fc" />
          </div>
          <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            No Feature Modules Yet
          </h4>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.5, margin: '0 0 20px' }}>
            Break down your project into high-level feature modules (like &apos;User Auth&apos;, &apos;Payments&apos;, &apos;Analytics&apos;) to group tasks and track major milestone deliverables.
          </p>
          {myRole === 'admin' && !isLocked && (
            <Button
              type="button"
              onClick={onCreateModule}
              size="lg"
              className="gap-2 px-5 text-[13px] text-white hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #a855f7, #7c3aed)' }}
            >
              <Plus size={15} /> Create First Feature Module
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
