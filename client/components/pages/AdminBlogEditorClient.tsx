'use client';
import { ChangeEvent, ClipboardEvent, DragEvent, FormEvent, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, ImagePlus, Loader2, PenLine, Save, Send, Upload, X } from 'lucide-react';
import { adminApi, type BlogPayload, type BlogPost, type BlogStatus } from '@/lib/api';
import { useAdminCan } from '@/lib/useAdminCan';
import { useToast } from '@/components/Toast';
import BlogMarkdown from '@/components/blog/BlogMarkdown';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const MAX_IMAGE_MB = 6;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the image file'));
    reader.readAsDataURL(file);
  });
}

/** "My Photo_01.png" -> "My Photo 01" (used as the image alt text). */
function altFromFileName(name: string) {
  return name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/[[\]()]/g, '').trim() || 'image';
}

const MARKDOWN_HELP = '## Heading · **bold** · *italic* · [link](https://…) · ![image](https://…) · - list · > quote · `code`';

export default function AdminBlogEditorClient({ post = null }: { post?: BlogPost | null }) {
  const router = useRouter();
  const toast = useToast();
  const can = useAdminCan();
  const isNew = !post;
  const canSave = isNew ? can('blogs', 'create') : can('blogs', 'update');

  const [title, setTitle] = useState(post?.title || '');
  const [slug, setSlug] = useState(post?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [excerpt, setExcerpt] = useState(post?.excerpt || '');
  const [content, setContent] = useState(post?.content || '');
  const [coverImage, setCoverImage] = useState(post?.coverImage || '');
  const [tags, setTags] = useState((post?.tags || []).join(', '));
  const [authorName, setAuthorName] = useState(post?.authorName || '');
  const [metaTitle, setMetaTitle] = useState(post?.metaTitle || '');
  const [metaDescription, setMetaDescription] = useState(post?.metaDescription || '');
  const [status, setStatus] = useState<BlogStatus>(post?.status || 'draft');
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [saving, setSaving] = useState<BlogStatus | null>(null);
  const [error, setError] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [inlineUploads, setInlineUploads] = useState(0);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  /** Uploads an image to Cloudinary through the API and returns its URL. */
  const uploadImage = async (file: File, kind: 'cover' | 'inline'): Promise<string | null> => {
    if (!IMAGE_TYPES.includes(file.type)) {
      toast('Use a PNG, JPG, WebP, GIF or AVIF image.', 'error');
      return null;
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      toast(`Image is too large. The limit is ${MAX_IMAGE_MB} MB.`, 'error');
      return null;
    }
    try {
      const dataUrl = await readAsDataUrl(file);
      const res = await adminApi.uploadBlogImage(dataUrl, kind);
      return res.url;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Image upload failed', 'error');
      return null;
    }
  };

  const onCoverFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverUploading(true);
    const url = await uploadImage(file, 'cover');
    setCoverUploading(false);
    if (url) {
      setCoverImage(url);
      toast('Cover image uploaded', 'success');
    }
  };

  /** Uploads images and inserts Markdown for them at the cursor (or the end). */
  const insertImages = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    const el = contentRef.current;
    const at = el ? el.selectionStart : content.length;
    setInlineUploads((n) => n + images.length);
    const snippets: string[] = [];
    for (const file of images) {
      const url = await uploadImage(file, 'inline');
      if (url) snippets.push(`![${altFromFileName(file.name)}](${url})`);
      setInlineUploads((n) => n - 1);
    }
    if (!snippets.length) return;
    const block = `\n\n${snippets.join('\n\n')}\n\n`;
    setContent((prev) => {
      const pos = Math.min(at, prev.length);
      return `${prev.slice(0, pos).replace(/\s*$/, '')}${block}${prev.slice(pos).replace(/^\s*/, '')}`;
    });
    setMode('write');
    toast(snippets.length > 1 ? `${snippets.length} images added` : 'Image added', 'success');
  };

  const onInlineFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    void insertImages(files);
  };

  const onContentPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData.files || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    void insertImages(files);
  };

  const onContentDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    void insertImages(files);
  };

  // Wait for image uploads before saving, so no image is left out of the post.
  const uploading = coverUploading || inlineUploads > 0;
  const effectiveSlug = slugTouched ? slug : slugify(title);
  const words = useMemo(() => content.trim().split(/\s+/).filter(Boolean).length, [content]);

  const save = async (nextStatus: BlogStatus) => {
    setError('');
    if (title.trim().length < 3) return setError('Title must be at least 3 characters.');
    if (!content.trim()) return setError('Write some content before saving.');

    const payload: BlogPayload = {
      title: title.trim(),
      slug: effectiveSlug || undefined,
      excerpt: excerpt.trim(),
      content,
      coverImage: coverImage.trim(),
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      status: nextStatus,
      metaTitle: metaTitle.trim(),
      metaDescription: metaDescription.trim(),
      ...(authorName.trim() ? { authorName: authorName.trim() } : {}),
    };

    setSaving(nextStatus);
    try {
      if (isNew) {
        const res = await adminApi.createBlog(payload);
        toast(nextStatus === 'published' ? 'Post published' : 'Draft saved', 'success');
        router.replace(`/admin/blogs/${res.post._id}`);
      } else {
        const res = await adminApi.updateBlog(post._id, payload);
        setStatus(res.post.status);
        setSlug(res.post.slug);
        setSlugTouched(true);
        toast(nextStatus === 'published' ? 'Post published' : 'Changes saved', 'success');
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save post';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setSaving(null);
    }
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void save(status);
  };

  return (
    <div className="mx-auto max-w-[97.1429rem]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0 flex-1 basis-[20rem]">
          <Link href="/admin/blogs" className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-muted no-underline hover:text-ink">
            <ArrowLeft size={14} /> All posts
          </Link>
          <h1 className="tf-page-title">{isNew ? 'New blog post' : canSave ? 'Edit blog post' : 'Blog post'}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {status === 'published' ? 'Published: changes go live on /blog when you save.' : 'Draft: only admins can see it until you publish.'}
          </p>
        </div>
        {canSave && (
          <div className="flex flex-wrap items-center gap-2">
            {status === 'published' ? (
              <>
                <Button type="button" variant="outline" disabled={Boolean(saving) || uploading} onClick={() => void save('draft')}>
                  Unpublish
                </Button>
                <Button type="button" disabled={Boolean(saving) || uploading} onClick={() => void save('published')}>
                  <Save className="size-3.5" /> {saving ? 'Saving…' : 'Save & update'}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" disabled={Boolean(saving) || uploading} onClick={() => void save('draft')}>
                  <Save className="size-3.5" /> {saving === 'draft' ? 'Saving…' : 'Save draft'}
                </Button>
                <Button type="button" disabled={Boolean(saving) || uploading} onClick={() => void save('published')}>
                  <Send className="size-3.5" /> {saving === 'published' ? 'Publishing…' : 'Publish'}
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {error && <p className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-strong">{error}</p>}

      <form onSubmit={onSubmit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <fieldset disabled={!canSave} className="m-0 min-w-0 space-y-4 border-0 p-0">
          <Card>
            <CardContent className="tf-card-pad space-y-4">
              <div className="space-y-2">
                <Label htmlFor="blog-title">Title</Label>
                <Input
                  id="blog-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="How our team ships faster with cycles"
                  maxLength={160}
                  className="h-11 text-[1.1429rem] font-semibold"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="blog-excerpt">Short summary</Label>
                <Textarea
                  id="blog-excerpt"
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="One or two sentences shown on the blog list and in search results."
                  maxLength={320}
                  rows={2}
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="blog-content">Content (Markdown)</Label>
                  <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={inlineInputRef}
                    type="file"
                    accept={IMAGE_TYPES.join(',')}
                    multiple
                    hidden
                    onChange={onInlineFiles}
                  />
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => inlineInputRef.current?.click()}
                    disabled={inlineUploads > 0}
                    title="Upload images into the post (you can also paste or drop them into the editor)"
                  >
                    {inlineUploads > 0 ? <Loader2 className="size-3 animate-spin" /> : <ImagePlus className="size-3" />}
                    {inlineUploads > 0 ? `Uploading ${inlineUploads}…` : 'Insert image'}
                  </Button>
                  <div className="inline-flex rounded-full border border-border p-0.5">
                    <button
                      type="button"
                      onClick={() => setMode('write')}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${mode === 'write' ? 'bg-primary text-white' : 'text-muted-foreground'}`}
                    >
                      <PenLine size={12} /> Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('preview')}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${mode === 'preview' ? 'bg-primary text-white' : 'text-muted-foreground'}`}
                    >
                      <Eye size={12} /> Preview
                    </button>
                  </div>
                  </div>
                </div>
                {mode === 'write' ? (
                  <Textarea
                    id="blog-content"
                    ref={contentRef}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    onPaste={onContentPaste}
                    onDrop={onContentDrop}
                    placeholder={'## Introduction\n\nStart writing your post here…'}
                    rows={22}
                    className="min-h-[28rem] font-mono text-[0.9286rem] leading-relaxed"
                  />
                ) : (
                  <div className="min-h-[28rem] rounded-xl border border-border bg-surface p-5">
                    {content.trim() ? (
                      <BlogMarkdown content={content} />
                    ) : (
                      <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
                    )}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  {words} words · ~{Math.max(1, Math.round(words / 220))} min read · Paste or drop images to upload them · {MARKDOWN_HELP}
                </p>
              </div>
            </CardContent>
          </Card>
        </fieldset>

        <fieldset disabled={!canSave} className="m-0 min-w-0 space-y-4 border-0 p-0">
          <Card>
            <CardContent className="tf-card-pad space-y-4">
              <div className="text-sm font-semibold text-foreground">Post settings</div>
              <div className="space-y-2">
                <Label htmlFor="blog-slug">URL</Label>
                <div className="flex items-center rounded-lg border border-input bg-transparent pl-3 text-sm text-muted-foreground focus-within:ring-3 focus-within:ring-ring/30">
                  /blog/
                  <input
                    id="blog-slug"
                    value={effectiveSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugify(e.target.value));
                    }}
                    className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-foreground outline-none"
                    placeholder="my-post"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="blog-cover">Cover image</Label>
                <input ref={coverInputRef} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={onCoverFile} />
                {coverImage.trim() && /^https?:\/\//i.test(coverImage.trim()) ? (
                  <div className="relative overflow-hidden rounded-lg border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={coverImage.trim()} alt="" className="aspect-[16/9] w-full object-cover" />
                    {canSave && (
                      <div className="absolute right-2 top-2 flex gap-1.5">
                        <Button type="button" size="xs" variant="outline" className="bg-white/90 dark:bg-black/60" onClick={() => coverInputRef.current?.click()} disabled={coverUploading}>
                          {coverUploading ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />} Replace
                        </Button>
                        <Button type="button" size="icon-xs" variant="outline" className="bg-white/90 dark:bg-black/60" onClick={() => setCoverImage('')} aria-label="Remove cover image" title="Remove cover image">
                          <X className="size-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={coverUploading}
                    className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-page text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:cursor-wait"
                  >
                    {coverUploading ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
                    {coverUploading ? 'Uploading…' : 'Upload cover image'}
                    <span className="text-xs">PNG, JPG, WebP, GIF or AVIF · up to {MAX_IMAGE_MB} MB</span>
                  </button>
                )}
                <Input
                  id="blog-cover"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="…or paste an image URL"
                  className="text-xs"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="blog-tags">Tags</Label>
                <Input id="blog-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="productivity, teams" />
                <p className="text-xs text-muted-foreground">Comma separated, up to 8.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="blog-author">Author name</Label>
                <Input id="blog-author" value={authorName} onChange={(e) => setAuthorName(e.target.value)} placeholder="Defaults to your name" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="tf-card-pad space-y-4">
              <div className="text-sm font-semibold text-foreground">Search engines (optional)</div>
              <div className="space-y-2">
                <Label htmlFor="blog-meta-title">SEO title</Label>
                <Input id="blog-meta-title" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} maxLength={70} placeholder={title || 'Defaults to the post title'} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="blog-meta-desc">SEO description</Label>
                <Textarea
                  id="blog-meta-desc"
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  maxLength={170}
                  rows={3}
                  placeholder={excerpt || 'Defaults to the short summary'}
                />
              </div>
            </CardContent>
          </Card>
        </fieldset>
      </form>
    </div>
  );
}
