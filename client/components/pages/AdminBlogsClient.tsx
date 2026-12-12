'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { adminApi, type BlogPost, type BlogStatus } from '@/lib/api';
import { useAdminCan } from '@/lib/useAdminCan';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type StatusFilter = 'all' | BlogStatus;
type Counts = { all: number; published: number; draft: number };

const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Drafts' },
];

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export default function AdminBlogsClient({
  initialPosts = null,
  initialCounts = null,
}: {
  initialPosts?: BlogPost[] | null;
  initialCounts?: Counts | null;
}) {
  const toast = useToast();
  const can = useAdminCan();
  const canCreate = can('blogs', 'create');
  const canUpdate = can('blogs', 'update');
  const canDelete = can('blogs', 'delete');

  const [posts, setPosts] = useState<BlogPost[]>(initialPosts || []);
  const [counts, setCounts] = useState<Counts>(initialCounts || { all: 0, published: 0, draft: 0 });
  const [loading, setLoading] = useState(!initialPosts);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<BlogPost | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getBlogs();
      setPosts(res.posts || []);
      setCounts(res.counts);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load blog posts', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (initialPosts) return;
    const timer = setTimeout(() => void loadPosts(), 0);
    return () => clearTimeout(timer);
  }, [initialPosts, loadPosts]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter(
      (p) =>
        (filter === 'all' || p.status === filter) &&
        (!q || p.title.toLowerCase().includes(q) || p.slug.includes(q) || p.tags.some((t) => t.includes(q))),
    );
  }, [posts, filter, search]);

  const togglePublish = async (post: BlogPost) => {
    const next: BlogStatus = post.status === 'published' ? 'draft' : 'published';
    setBusyId(post._id);
    try {
      const res = await adminApi.updateBlog(post._id, { status: next });
      setPosts((prev) => prev.map((p) => (p._id === post._id ? { ...p, ...res.post, content: undefined } : p)));
      setCounts((c) => ({
        ...c,
        published: c.published + (next === 'published' ? 1 : -1),
        draft: c.draft + (next === 'draft' ? 1 : -1),
      }));
      toast(next === 'published' ? 'Post published' : 'Post moved to drafts', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update post', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    try {
      const res = await adminApi.deleteBlog(deleteTarget._id);
      setPosts((prev) => prev.filter((p) => p._id !== deleteTarget._id));
      setCounts((c) => ({
        all: c.all - 1,
        published: c.published - (deleteTarget.status === 'published' ? 1 : 0),
        draft: c.draft - (deleteTarget.status === 'draft' ? 1 : 0),
      }));
      toast(res.message || 'Post deleted', 'success');
      setDeleteTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete post', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[97.1429rem]">
      <AdminPageHeader
        section="Blog"
        title={`Blog posts (${counts.all})`}
        description="Write, publish and manage the posts shown on the public /blog page."
        onRefresh={() => void loadPosts()}
        refreshing={loading}
        actions={
          <>
            <Button render={<Link href="/blog" target="_blank" />} variant="outline" className="no-underline">
              <ExternalLink className="size-3.5" /> View blog
            </Button>
            {canCreate && (
              <Button render={<Link href="/admin/blogs/new" />} className="no-underline">
                <Plus className="size-3.5" /> New post
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="tf-card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <Button
                  key={f.id}
                  type="button"
                  size="sm"
                  variant={filter === f.id ? 'default' : 'outline'}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label} ({counts[f.id]})
                </Button>
              ))}
            </div>
            <div className="relative w-full sm:w-[18rem]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, slug or tag"
                className="pl-8"
                aria-label="Search blog posts"
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10">
                <FileText size={22} className="text-primary" />
              </div>
              <div className="text-base font-semibold text-foreground">
                {loading ? 'Loading posts…' : posts.length ? 'No posts match this filter' : 'No blog posts yet'}
              </div>
              {!loading && !posts.length && canCreate && (
                <Button render={<Link href="/admin/blogs/new" />} className="no-underline">
                  <Plus className="size-3.5" /> Write the first post
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Post</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4">Published</TableHead>
                  <TableHead className="px-4">Updated</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((post) => (
                  <TableRow key={post._id}>
                    <TableCell className="max-w-[28rem] whitespace-normal px-4 py-3">
                      <Link href={`/admin/blogs/${post._id}`} className="font-medium text-foreground no-underline hover:text-primary">
                        {post.title}
                      </Link>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">/blog/{post.slug}</div>
                      {post.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {post.tags.map((t) => (
                            <span key={t} className="rounded-full bg-page px-2 py-0.5 text-[0.7857rem] text-muted-foreground">#{t}</span>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {post.status === 'published' ? (
                        <Badge className="bg-success-soft text-xs font-medium text-success-strong">Published</Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs font-medium text-muted-foreground">Draft</Badge>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-xs text-muted-foreground">{formatDate(post.publishedAt)}</TableCell>
                    <TableCell className="px-4 py-3 text-xs text-muted-foreground">{formatDate(post.updatedAt)}</TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {post.status === 'published' && (
                          <Button
                            render={<Link href={`/blog/${post.slug}`} target="_blank" />}
                            size="icon-sm"
                            variant="outline"
                            title="Open public page"
                            aria-label={`Open ${post.title} on the public blog`}
                            className="no-underline"
                          >
                            <ExternalLink className="size-3" />
                          </Button>
                        )}
                        {canUpdate && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => void togglePublish(post)}
                            disabled={busyId === post._id}
                          >
                            {post.status === 'published' ? 'Unpublish' : 'Publish'}
                          </Button>
                        )}
                        <Button render={<Link href={`/admin/blogs/${post._id}`} />} size="xs" variant="outline" className="no-underline">
                          <Pencil className="size-3" /> {canUpdate ? 'Edit' : 'View'}
                        </Button>
                        {canDelete && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(post)}
                            disabled={busyId === post._id}
                            title="Move to Trash"
                            aria-label={`Delete ${post.title}`}
                            className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Move post to Trash?"
        message={
          <>
            <strong>{deleteTarget?.title}</strong> will be taken off the blog and moved to Trash &amp; Recovery, where it can be restored or deleted forever.
          </>
        }
        confirmText="Move to Trash"
        variant="danger"
        isLoading={busyId === deleteTarget?._id}
        hideDeletePolicyHint
      />
    </div>
  );
}
