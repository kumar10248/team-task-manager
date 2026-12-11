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
  /** Leave out to hide "Delete Forever" (no permission). */
  onDeleteProject?: (p: AdminProject) => void;
  /** Only the Super Admin can open a workspace from the admin panel. */
  canOpenProject?: boolean;
}

export default function ProjectsTab({
  projects,
  actionLoading,
  onDeleteProject,
  canOpenProject = true,
}: ProjectsTabProps) {
  return (
    <Card>
      <CardContent className="tf-card-pad">
        <h3 className="mb-4 text-base font-semibold text-foreground">
          All Workspaces Across Platform
        </h3>

        <Table className="min-w-[65.7143rem]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-4 text-xs font-medium text-muted-foreground">Project Name</TableHead>
              <TableHead className="px-4 text-xs font-medium text-muted-foreground">Owner / Creator</TableHead>
              <TableHead className="px-4 text-xs font-medium text-muted-foreground">Team Members</TableHead>
              <TableHead className="px-4 text-xs font-medium text-muted-foreground">Tasks Completed</TableHead>
              <TableHead className="px-4 text-xs font-medium text-muted-foreground">Created Date</TableHead>
              <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((p) => {
              const pct = p.taskStats.total > 0 ? Math.round((p.taskStats.done / p.taskStats.total) * 100) : 0;
              return (
                <TableRow key={p._id}>
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="size-3 shrink-0 rounded-sm"
                        style={{ background: p.color || 'var(--color-primary)' }}
                      />
                      <div>
                        <div className="font-medium text-foreground">{p.name}</div>
                        {p.description && (
                          <div className="max-w-[18.5714rem] truncate text-xs text-muted-foreground">
                            {p.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="px-4 py-3 text-foreground">
                    <div className="flex items-center gap-2.5">
                      <Avatar size="sm" className="size-7">
                        {p.createdBy?.avatar && <AvatarImage src={p.createdBy.avatar} alt={p.createdBy.name} />}
                        <AvatarFallback
                          className="bg-primary text-xs font-medium text-white"
                        >
                          {(p.createdBy?.name?.[0] || 'U').toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium">{p.createdBy?.name || 'Unknown'}</div>
                        <div className="text-xs text-muted-foreground">{p.createdBy?.email}</div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="px-4 py-3 text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <Users size={14} className="text-muted-foreground" />
                      <span>{p.memberCount} members</span>
                    </div>
                  </TableCell>

                  <TableCell className="px-4 py-3">
                    <div className="mb-1 text-xs text-foreground">
                      {p.taskStats.done} / {p.taskStats.total} done ({pct}%)
                    </div>
                    <Progress value={pct} className="w-24 [&_[data-slot=progress-indicator]]:bg-teal" />
                  </TableCell>

                  <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                    {new Date(p.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </TableCell>

                  <TableCell className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {canOpenProject && (
                        <Button
                          render={<Link href={`/projects/${p._id}`} />}
                          size="sm"
                          variant="outline"
                        >
                          <ExternalLink className="size-3" /> Open
                        </Button>
                      )}
                      {onDeleteProject && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                          onClick={() => onDeleteProject(p)}
                          disabled={actionLoading === p._id}
                        >
                          <Trash2 className="size-3" /> Delete Forever
                        </Button>
                      )}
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
