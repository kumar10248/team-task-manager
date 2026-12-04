'use client';
import Link from 'next/link';
import { AdminProject } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Users, ExternalLink, Trash2 } from 'lucide-react';

interface ProjectsTabProps {
  projects: AdminProject[];
  actionLoading: string | null;
  onDeleteProject: (p: AdminProject) => void;
}

export default function ProjectsTab({
  projects,
  actionLoading,
  onDeleteProject,
}: ProjectsTabProps) {
  return (
    <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
      <CardContent className="tf-card-pad">
        <h3 className="mb-4 font-display text-lg text-foreground">
          All Workspaces Across Platform
        </h3>

        <Table className="min-w-[920px] text-[13px]">
          <TableHeader>
            <TableRow className="border-white/10 hover:bg-transparent">
              <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Project Name</TableHead>
              <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Owner / Creator</TableHead>
              <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Team Members</TableHead>
              <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Tasks Completed</TableHead>
              <TableHead className="px-3.5 text-xs font-semibold text-muted-foreground">Created Date</TableHead>
              <TableHead className="px-3.5 text-right text-xs font-semibold text-muted-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((p) => {
              const pct = p.taskStats.total > 0 ? Math.round((p.taskStats.done / p.taskStats.total) * 100) : 0;
              return (
                <TableRow key={p._id} className="border-white/5">
                  <TableCell className="px-3.5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="size-3 shrink-0 rounded-[3px]"
                        style={{ background: p.color || 'var(--accent-primary)' }}
                      />
                      <div>
                        <div className="font-semibold text-foreground">{p.name}</div>
                        {p.description && (
                          <div className="max-w-[260px] truncate text-[11px] text-muted-foreground">
                            {p.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="px-3.5 py-3.5 text-foreground">
                    <div className="flex items-center gap-2.5">
                      <Avatar size="sm" className="size-7">
                        {p.createdBy?.avatar && <AvatarImage src={p.createdBy.avatar} alt={p.createdBy.name} />}
                        <AvatarFallback
                          className="text-[11px] font-semibold text-white"
                          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                        >
                          {(p.createdBy?.name?.[0] || 'U').toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium">{p.createdBy?.name || 'Unknown'}</div>
                        <div className="text-[11px] text-muted-foreground">{p.createdBy?.email}</div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="px-3.5 py-3.5 text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <Users size={14} color="var(--accent-primary)" />
                      <span>{p.memberCount} members</span>
                    </div>
                  </TableCell>

                  <TableCell className="px-3.5 py-3.5">
                    <div className="mb-1 text-xs text-foreground">
                      {p.taskStats.done} / {p.taskStats.total} done ({pct}%)
                    </div>
                    <Progress value={pct} className="w-24 [&_[data-slot=progress-indicator]]:bg-emerald-400" />
                  </TableCell>

                  <TableCell className="px-3.5 py-3.5 text-xs text-muted-foreground">
                    {new Date(p.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </TableCell>

                  <TableCell className="px-3.5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        render={<Link href={`/projects/${p._id}`} />}
                        size="xs"
                        variant="outline"
                        className="border-indigo-400/30 bg-indigo-400/15 text-indigo-300 hover:bg-indigo-400/25"
                      >
                        <ExternalLink className="size-3" /> Open
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="destructive"
                        onClick={() => onDeleteProject(p)}
                        disabled={actionLoading === p._id}
                      >
                        <Trash2 className="size-3" /> Delete Forever
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
