'use client';
import { useEffect, useMemo, useState, ReactNode, isValidElement } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import ReactMarkdown from 'react-markdown';
import { Doc } from '@/lib/api';
import KudosButton, { useKudos } from '@/components/KudosButton';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  BookOpen, Plus, Search, Pin, PinOff, Download, Code, Trash2, List, ListOrdered,
  Quote, Eye, Columns2, Pencil, Maximize2, Minimize2, Copy, Check, Files,
  CheckSquare, Minus, Table, Link as LinkIcon, PanelLeft, ListTree, Clock, X, RotateCcw
} from 'lucide-react';

export interface DocsTabProps {
  docs: Doc[];
  filteredDocs: Doc[];
  allDocTags: string[];
  activeDoc: Doc | null;
  isEditingDoc: boolean;
  docTitle: string;
  docContent: string;
  docTags: string[];
  docIsPinned: boolean;
  docSearch: string;
  docTagFilter: string;
  submittingDoc: boolean;
  myRole: 'admin' | 'member';
  currentUserId?: string;
  isLocked: boolean;
  buildDocTagHref?: (tag: string) => string;
  buildDocHref?: (docId: string) => string;
  resetDocFiltersHref?: string;
  onCreateDoc: () => void;
  onSelectDoc: (doc: Doc) => void;
  onDocSearchChange: (val: string) => void;
  onDocTagFilterChange: (val: string) => void;
  onDocTitleChange: (val: string) => void;
  onDocContentChange: (val: string) => void;
  onDocTagsChange: (tags: string[]) => void;
  onDocIsPinnedChange: (pinned: boolean) => void;
  onTogglePinDoc: (doc: Doc) => void;
  onDownloadMarkdown: (doc: Doc) => void;
  onDuplicateDoc: (doc: Doc) => void;
  onCancelEdit: () => void;
  onSaveDoc: () => void;
  onStartEdit: () => void;
  onDeleteDoc: (doc: Doc) => void;
  onInsertMarkdownSyntax: (before: string, after?: string, textareaId?: string) => void;
}

type EditorMode = 'write' | 'split' | 'preview';
type SortMode = 'pinned' | 'recent' | 'alpha';

interface HeadingItem {
  level: 1 | 2 | 3;
  text: string;
  slug: string;
}

function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section'
  );
}

function extractNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

function parseHeadings(markdown: string): HeadingItem[] {
  const headings: HeadingItem[] = [];
  const counts: Record<string, number> = {};
  let inCodeFence = false;
  for (const rawLine of (markdown || '').split('\n')) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    const match = trimmed.match(/^(#{1,3})\s+(.+?)\s*#*$/);
    if (!match) continue;
    const level = match[1].length as 1 | 2 | 3;
    const text = match[2].replace(/[*_`~]/g, '').trim();
    if (!text) continue;
    const base = slugifyHeading(text);
    const seen = (counts[base] || 0) + 1;
    counts[base] = seen;
    const slug = seen > 1 ? `${base}-${seen}` : base;
    headings.push({ level, text, slug });
  }
  return headings;
}

function getDocStats(text: string): { words: number; minutes: number } {
  const words = (text || '').trim() ? (text || '').trim().split(/\s+/).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return { words, minutes };
}

function renderMarkdownWithAnchors(content: string, prefixId: string) {
  const headingCounts: Record<string, number> = {};
  const nextSlug = (children: ReactNode) => {
    const base = slugifyHeading(extractNodeText(children));
    const count = (headingCounts[base] || 0) + 1;
    headingCounts[base] = count;
    return `${prefixId}-${count > 1 ? `${base}-${count}` : base}`;
  };

  return (
    <ReactMarkdown
      components={{
        h1: ({ children }) => <h1 id={nextSlug(children)}>{children}</h1>,
        h2: ({ children }) => <h2 id={nextSlug(children)}>{children}</h2>,
        h3: ({ children }) => <h3 id={nextSlug(children)}>{children}</h3>,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

export default function DocsTab({
  docs,
  filteredDocs,
  allDocTags,
  activeDoc,
  isEditingDoc,
  docTitle,
  docContent,
  docTags,
  docIsPinned,
  docSearch,
  docTagFilter,
  submittingDoc,
  myRole,
  currentUserId,
  isLocked,
  buildDocTagHref,
  buildDocHref,
  resetDocFiltersHref,
  onCreateDoc,
  onSelectDoc,
  onDocSearchChange,
  onDocTagFilterChange,
  onDocTitleChange,
  onDocContentChange,
  onDocTagsChange,
  onDocIsPinnedChange,
  onTogglePinDoc,
  onDownloadMarkdown,
  onDuplicateDoc,
  onCancelEdit,
  onSaveDoc,
  onStartEdit,
  onDeleteDoc,
  onInsertMarkdownSyntax,
}: DocsTabProps) {
  const [editorMode, setEditorMode] = useState<EditorMode>('split');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSidebarInFs, setShowSidebarInFs] = useState(true);
  const [showOutline, setShowOutline] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('pinned');
  const [copiedDoc, setCopiedDoc] = useState(false);
  const [editTagInput, setEditTagInput] = useState('');

  // Lock background scroll & handle Esc to exit full screen cleanly
  useScrollLock(isFullscreen);
  useEffect(() => {
    if (!isFullscreen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const sortedDocs = useMemo(() => {
    const list = [...filteredDocs];
    if (sortMode === 'alpha') {
      return list.sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortMode === 'recent') {
      return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }
    return list.sort((a, b) => {
      const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [filteredDocs, sortMode]);

  const displayedContent = isEditingDoc ? docContent : (activeDoc?.content || '');
  const headings = useMemo(() => parseHeadings(displayedContent), [displayedContent]);
  const stats = useMemo(() => getDocStats(displayedContent), [displayedContent]);

  const isDirty = useMemo(() => {
    if (!isEditingDoc || !activeDoc) return false;
    const origTags = (activeDoc.tags || []).join(',');
    const curTags = docTags.join(',');
    return (
      docTitle !== activeDoc.title ||
      docContent !== activeDoc.content ||
      Boolean(docIsPinned) !== Boolean(activeDoc.isPinned) ||
      curTags !== origTags
    );
  }, [isEditingDoc, activeDoc, docTitle, docContent, docIsPinned, docTags]);

  const canDeleteActive = Boolean(
    activeDoc &&
      !isLocked &&
      (myRole === 'admin' ||
        (currentUserId &&
          (typeof activeDoc.createdBy === 'object'
            ? activeDoc.createdBy?._id === currentUserId
            : activeDoc.createdBy === currentUserId)))
  );

  const handleCopyMarkdown = async (doc: Doc) => {
    const text = isEditingDoc ? docContent : doc.content || '';
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDoc(true);
      setTimeout(() => setCopiedDoc(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const addEditTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, '');
    if (clean && !docTags.includes(clean)) {
      onDocTagsChange([...docTags, clean]);
    }
    setEditTagInput('');
  };

  const jumpToHeading = (slug: string) => {
    const prefix = isEditingDoc ? 'doc-prev' : 'doc-view';
    const el = document.getElementById(`${prefix}-${slug}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const sidebarPanel = (
    <Card
      className="overflow-visible ring-0"
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 12,
        boxShadow: 'var(--shadow-card)',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        height: isFullscreen ? '100%' : undefined,
        minHeight: 0,
      }}
    >
      {/* Search input */}
      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
        <Input
          type="text"
          placeholder="Search docs, tags, content..."
          value={docSearch}
          onChange={(e) => onDocSearchChange(e.target.value)}
          className="pr-7 pl-[2.1429rem]"
        />
        {docSearch && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onDocSearchChange('')}
            aria-label="Clear doc search"
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground active:not-aria-[haspopup]:-translate-y-1/2"
          >
            <X size={14} />
          </Button>
        )}
      </div>

      {/* Sort & Count row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
          {sortedDocs.length} {sortedDocs.length === 1 ? 'document' : 'documents'}
        </span>
        <NativeSelect
          size="sm"
          value={sortMode}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSortMode(e.target.value as SortMode)}
          aria-label="Sort documents"
          style={{
            fontSize: 12,
            color: 'var(--color-text)',
          }}
        >
          <NativeSelectOption value="pinned">Pinned &amp; Recent</NativeSelectOption>
          <NativeSelectOption value="recent">Recently Updated</NativeSelectOption>
          <NativeSelectOption value="alpha">Title (A–Z)</NativeSelectOption>
        </NativeSelect>
      </div>

      {/* Tag filter pills */}
      {allDocTags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 12, borderBottom: '1px solid var(--color-border)' }}>
          {buildDocTagHref ? (
            <Link
              href={buildDocTagHref('')}
              style={{
                textDecoration: 'none',
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 500,
                background: !docTagFilter ? 'var(--color-primary-soft)' : 'var(--color-neutral-soft)',
                color: !docTagFilter ? 'var(--color-primary)' : 'var(--color-neutral-text)',
                cursor: 'pointer',
              }}
            >
              All
            </Link>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onDocTagFilterChange('')}
              className="h-auto rounded-full px-2 py-0.5 font-medium"
              style={{
                fontSize: 12,
                background: !docTagFilter ? 'var(--color-primary-soft)' : 'var(--color-neutral-soft)',
                color: !docTagFilter ? 'var(--color-primary)' : 'var(--color-neutral-text)',
              }}
            >
              All
            </Button>
          )}
          {allDocTags.map((t) =>
            buildDocTagHref ? (
              <Link
                key={t}
                href={buildDocTagHref(t === docTagFilter ? '' : t)}
                style={{
                  textDecoration: 'none',
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 500,
                  background: docTagFilter === t ? 'var(--color-primary-soft)' : 'var(--color-neutral-soft)',
                  color: docTagFilter === t ? 'var(--color-primary)' : 'var(--color-neutral-text)',
                  cursor: 'pointer',
                }}
              >
                #{t}
              </Link>
            ) : (
              <Button
                key={t}
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => onDocTagFilterChange(t === docTagFilter ? '' : t)}
                className="h-auto rounded-full px-2 py-0.5 font-medium"
                style={{
                  fontSize: 12,
                  background: docTagFilter === t ? 'var(--color-primary-soft)' : 'var(--color-neutral-soft)',
                  color: docTagFilter === t ? 'var(--color-primary)' : 'var(--color-neutral-text)',
                }}
              >
                #{t}
              </Button>
            )
          )}
        </div>
      )}

      {/* Doc cards */}
      <SmoothFilterContainer
        filterKey={`${docTagFilter}|${docSearch}|${sortMode}`}
        style={isFullscreen ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}
      >
        <div
          className="tf-docs-list-scroll"
          style={isFullscreen ? { maxHeight: 'none', flex: 1, minHeight: 0 } : undefined}
        >
        {sortedDocs.map((d) => {
          const isSelected = activeDoc?._id === d._id;
          const docWords = getDocStats(d.content || '').words;
          const cardContent = (
            <Card
              size="sm"
              className="ring-0"
              onClick={buildDocHref ? undefined : () => onSelectDoc(d)}
              style={{
                padding: '12px 16px',
                borderRadius: 8,
                background: isSelected ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                border: isSelected ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                boxShadow: 'none',
                cursor: 'pointer',
                transition: 'border-color 0.15s ease, background-color 0.15s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
              onMouseEnter={(e) => {
                if (!isSelected) e.currentTarget.style.background = 'var(--color-bg)';
              }}
              onMouseLeave={(e) => {
                if (!isSelected) e.currentTarget.style.background = 'var(--color-surface)';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span
                  style={{
                    fontWeight: isSelected ? 600 : 500,
                    fontSize: 14,
                    color: isSelected ? 'var(--color-primary)' : 'var(--color-text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {d.title}
                </span>
                {d.isPinned && <Pin size={12} color="var(--color-warning)" style={{ flexShrink: 0 }} />}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-text-muted)' }}>
                <span>{d.lastEditedBy?.name || d.createdBy?.name || 'Member'}</span>
                <span>
                  {docWords}w • {new Date(d.updatedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                </span>
              </div>
              {d.tags && d.tags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                  {d.tags.slice(0, 3).map((tg) => (
                    <Badge key={tg} variant="outline" className="h-auto border-transparent font-normal" style={{ fontSize: 12, color: 'var(--color-neutral-text)', background: 'var(--color-neutral-soft)', padding: '0 8px', borderRadius: 999 }}>
                      #{tg}
                    </Badge>
                  ))}
                  {d.tags.length > 3 && (
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>+{d.tags.length - 3}</span>
                  )}
                </div>
              )}
            </Card>
          );
          if (buildDocHref) {
            return (
              <Link
                key={d._id}
                href={buildDocHref(d._id)}
                onClick={() => onSelectDoc(d)}
                style={{ textDecoration: 'none', display: 'block' }}
              >
                {cardContent}
              </Link>
            );
          }
          return <div key={d._id}>{cardContent}</div>;
        })}
        {sortedDocs.length === 0 && (
          <div style={{ textAlign: 'center', padding: '24px 8px', color: 'var(--color-text-muted)', fontSize: 14 }}>
            <p style={{ marginBottom: 8 }}>No docs matching filter</p>
            {(docSearch || docTagFilter) && (
              resetDocFiltersHref ? (
                <Button
                  variant="outline"
                  size="xs"
                  render={
                    <Link
                      href={resetDocFiltersHref}
                      onClick={() => {
                        onDocSearchChange('');
                        onDocTagFilterChange('');
                      }}
                    />
                  }
                >
                  <RotateCcw size={11} /> Reset Filters
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    onDocSearchChange('');
                    onDocTagFilterChange('');
                  }}
                >
                  <RotateCcw size={11} /> Reset Filters
                </Button>
              )
            )}
          </div>
        )}
        </div>
      </SmoothFilterContainer>
    </Card>
  );

  const editorPane = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, height: isFullscreen ? '100%' : undefined }}>
      {/* Formatting toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', background: 'var(--color-bg)', padding: '4px 8px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('# ', '', 'doc-editor-textarea')} className="font-semibold" title="Heading 1">H1</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('## ', '', 'doc-editor-textarea')} className="font-semibold" title="Heading 2">H2</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('### ', '', 'doc-editor-textarea')} className="font-semibold" title="Heading 3">H3</Button>
        <Separator orientation="vertical" className="mx-1 bg-border data-vertical:h-4 data-vertical:self-center" />
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('**', '**', 'doc-editor-textarea')} className="font-semibold" title="Bold">Bold</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('*', '*', 'doc-editor-textarea')} className="italic" title="Italic">Italic</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('`', '`', 'doc-editor-textarea')} className="font-mono" title="Inline Code">Code</Button>
        <Separator orientation="vertical" className="mx-1 bg-border data-vertical:h-4 data-vertical:self-center" />
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('- ', '', 'doc-editor-textarea')} title="Bullet List"><List size={12} /> List</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('1. ', '', 'doc-editor-textarea')} title="Numbered List"><ListOrdered size={12} /> Ordered</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('- [ ] ', '', 'doc-editor-textarea')} title="Checklist Item"><CheckSquare size={12} /> Task</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('> ', '', 'doc-editor-textarea')} title="Blockquote"><Quote size={12} /> Quote</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('\n---\n', '', 'doc-editor-textarea')} title="Divider"><Minus size={12} /> Divider</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n', '', 'doc-editor-textarea')} title="Insert Table"><Table size={12} /> Table</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('```\n', '\n```', 'doc-editor-textarea')} title="Code Block">``` Block</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('[', '](https://)', 'doc-editor-textarea')} title="Insert Link"><LinkIcon size={12} /> Link</Button>
      </div>

      {/* Editable Tags & Pin bar */}
      <Card size="sm" className="flex-row ring-0" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '8px 12px', borderRadius: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, flex: 1, minWidth: 200 }}>
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 500 }}>Tags:</span>
          {docTags.map((tg) => (
            <Badge
              key={tg}
              variant="outline"
              className="h-auto border-transparent font-normal"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 500,
                background: 'var(--color-primary-soft)',
                color: 'var(--color-primary)',
                padding: '2px 8px',
                borderRadius: 999,
              }}
            >
              #{tg}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onDocTagsChange(docTags.filter((t) => t !== tg))}
                aria-label={`Remove tag ${tg}`}
                className="size-4 text-brand hover:bg-transparent hover:text-brand-hover"
              >
                <X size={12} />
              </Button>
            </Badge>
          ))}
          <Input
            type="text"
            placeholder="+ add tag (Enter)"
            value={editTagInput}
            onChange={(e) => setEditTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addEditTag(editTagInput);
              }
            }}
            className="h-8 w-[10rem] px-2"
            style={{ fontSize: 12 }}
          />
        </div>
        <Label className="cursor-pointer gap-1.5 font-normal whitespace-nowrap" style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
          <Checkbox
            checked={docIsPinned}
            onCheckedChange={(checked) => onDocIsPinnedChange(checked === true)}
          />
          <Pin size={12} color="var(--color-warning)" />
          Pin to top
        </Label>
      </Card>

      {/* Write / Split / Preview Canvas */}
      <div className={editorMode === 'split' ? 'tf-doc-split' : undefined} style={{ flex: isFullscreen ? 1 : undefined, minHeight: 0 }}>
        {editorMode !== 'preview' && (
          <Textarea
            id="doc-editor-textarea"
            className="field-sizing-fixed"
            rows={isFullscreen ? 24 : 20}
            value={docContent}
            onChange={(e) => onDocContentChange(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                if (docTitle.trim() && !submittingDoc) onSaveDoc();
              } else if (e.key === 'Tab') {
                e.preventDefault();
                const el = e.currentTarget;
                const start = el.selectionStart;
                const end = el.selectionEnd;
                const nextVal = docContent.substring(0, start) + '  ' + docContent.substring(end);
                onDocContentChange(nextVal);
                requestAnimationFrame(() => {
                  el.selectionStart = el.selectionEnd = start + 2;
                });
              }
            }}
            placeholder="Write your document content in Markdown (headings, lists, code fences, quotes, links)..."
            style={{
              width: '100%',
              height: isFullscreen ? '100%' : undefined,
              minHeight: isFullscreen ? '55vh' : 420,
              padding: 16,
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              color: 'var(--color-text)',
              fontSize: 14,
              lineHeight: 1.65,
              resize: isFullscreen ? 'none' : 'vertical',
              outline: 'none',
            }}
          />
        )}

        {editorMode !== 'write' && (
          <div
            style={{
              padding: 24,
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              minHeight: isFullscreen ? '55vh' : 420,
              maxHeight: isFullscreen ? 'calc(100vh - 250px)' : 540,
              overflowY: 'auto',
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 500, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
              <Eye size={12} /> Live Preview
            </div>
            {docTitle.trim() && (
              <h1 style={{ fontSize: 24, fontWeight: 600, color: 'var(--color-heading)', margin: '0 0 8px' }}>
                {docTitle}
              </h1>
            )}
            {docTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {docTags.map((tg) => (
                  <span key={tg} style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-primary)', background: 'var(--color-primary-soft)', padding: '2px 8px', borderRadius: 999 }}>
                    #{tg}
                  </span>
                ))}
              </div>
            )}
            <div className="doc-markdown">
              {docContent.trim() ? (
                renderMarkdownWithAnchors(docContent, 'doc-prev')
              ) : (
                <div style={{ color: 'var(--color-text-muted)', fontSize: 14, padding: '48px 0', textAlign: 'center' }}>
                  Start typing Markdown to see the live rendered preview here.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const canvasPanel = activeDoc ? (
    <Card
      className="tf-card-pad ring-0"
      onKeyDown={(e) => {
        if (isEditingDoc && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (docTitle.trim() && !submittingDoc) onSaveDoc();
        }
      }}
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 12,
        boxShadow: 'var(--shadow-card)',
        minHeight: isFullscreen ? 0 : 420,
        height: isFullscreen ? '100%' : undefined,
        minWidth: 0,
        overflow: isFullscreen ? 'hidden' : 'hidden',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      {/* Canvas Header & Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 16, flexWrap: 'wrap', gap: 12, flexShrink: 0 }}>
        {isEditingDoc ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 240px', minWidth: 0 }}>
            <Input
              type="text"
              value={docTitle}
              onChange={(e) => onDocTitleChange(e.target.value)}
              placeholder="Document title..."
              className="h-auto focus-visible:ring-0 dark:bg-transparent"
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: 20,
                fontWeight: 600,
                color: 'var(--color-text)',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--color-primary)',
                borderRadius: 0,
                outline: 'none',
                padding: '4px 0',
              }}
            />
            {isDirty && (
              <Badge variant="outline" className="badge badge-warning border-transparent">
                Unsaved
              </Badge>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, flex: '1 1 220px', minWidth: 0 }}>
            <h2 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0, overflowWrap: 'anywhere' }}>
              {activeDoc.title}
            </h2>
            {activeDoc.isPinned && (
              <Badge variant="outline" className="badge badge-warning border-transparent">
                <Pin size={12} /> Pinned
              </Badge>
            )}
            <DocKudos doc={activeDoc} currentUserId={currentUserId || ''} />
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          {/* Write / Split / Preview switcher when editing */}
          {isEditingDoc && (
            <div style={{ display: 'inline-flex', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 2, marginRight: 4 }}>
              {(
                [
                  { id: 'write', label: 'Write', Icon: Pencil },
                  { id: 'split', label: 'Split', Icon: Columns2 },
                  { id: 'preview', label: 'Preview', Icon: Eye },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = editorMode === id;
                return (
                  <Button
                    key={id}
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-pressed={active}
                    onClick={() => setEditorMode(id)}
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      background: active ? 'var(--color-surface)' : undefined,
                      boxShadow: active ? 'var(--shadow-card)' : undefined,
                      color: active ? 'var(--color-primary)' : 'var(--color-text-muted)',
                    }}
                  >
                    <Icon size={12} />
                    <span>{label}</span>
                  </Button>
                );
              })}
            </div>
          )}

          {/* Outline / Table of Contents toggle */}
          {headings.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowOutline((prev) => !prev)}
              aria-pressed={showOutline}
              style={{
                color: showOutline ? 'var(--color-primary)' : 'var(--color-text)',
                background: showOutline ? 'var(--color-primary-soft)' : undefined,
                borderColor: showOutline ? 'var(--color-primary)' : undefined,
              }}
              title="Toggle Table of Contents"
            >
              <ListTree size={14} /> <span>Outline</span>
            </Button>
          )}

          {!isLocked && !isEditingDoc && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onTogglePinDoc(activeDoc)}
              style={{ color: activeDoc.isPinned ? 'var(--color-warning-text)' : 'var(--color-text)' }}
              title={activeDoc.isPinned ? 'Unpin doc' : 'Pin doc to top'}
            >
              {activeDoc.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
              <span>{activeDoc.isPinned ? 'Unpin' : 'Pin'}</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleCopyMarkdown(activeDoc)}
            style={{ color: copiedDoc ? 'var(--color-success-text)' : undefined }}
            title="Copy Markdown to clipboard"
          >
            {copiedDoc ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedDoc ? 'Copied' : 'Copy'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDownloadMarkdown(activeDoc)}
            title="Download Markdown file (.md)"
          >
            <Download size={14} /> <span>Export .md</span>
          </Button>

          {!isLocked && !isEditingDoc && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onDuplicateDoc(activeDoc)}
              title="Duplicate document"
            >
              <Files size={14} /> <span>Duplicate</span>
            </Button>
          )}

          {/* Full-screen toggle */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsFullscreen((prev) => !prev)}
            aria-pressed={isFullscreen}
            style={{
              color: isFullscreen ? 'var(--color-primary)' : 'var(--color-text)',
              background: isFullscreen ? 'var(--color-primary-soft)' : undefined,
              borderColor: isFullscreen ? 'var(--color-primary)' : undefined,
            }}
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Enter Full Screen'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </Button>

          {!isLocked && (
            <>
              {isEditingDoc ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onCancelEdit}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={onSaveDoc}
                    disabled={submittingDoc || !docTitle.trim()}
                    title="Save Changes (⌘S / Ctrl+S)"
                  >
                    {submittingDoc ? 'Saving…' : 'Save Changes'}
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onStartEdit}
                >
                  <Code size={14} /> <span>Edit Spec</span>
                </Button>
              )}
              {canDeleteActive && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                  onClick={() => onDeleteDoc(activeDoc)}
                  title="Delete document"
                  aria-label="Delete document"
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Scrollable Body (Outline + Content) */}
      <div
        style={{
          flex: isFullscreen ? 1 : undefined,
          minHeight: 0,
          overflowY: isFullscreen ? 'auto' : undefined,
          display: 'flex',
          gap: 20,
          alignItems: 'flex-start',
        }}
      >
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isEditingDoc ? (
            editorPane
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Metadata bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, fontSize: 12, color: 'var(--color-text-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span>
                    Created by <strong style={{ color: 'var(--color-text)', fontWeight: 500 }}>{activeDoc.createdBy?.name || 'Member'}</strong>
                  </span>
                  {activeDoc.lastEditedBy?.name && activeDoc.lastEditedBy?._id !== activeDoc.createdBy?._id && (
                    <>
                      <span>•</span>
                      <span>
                        Edited by <strong style={{ color: 'var(--color-text)', fontWeight: 500 }}>{activeDoc.lastEditedBy.name}</strong>
                      </span>
                    </>
                  )}
                  <span>•</span>
                  <span>
                    Updated {new Date(activeDoc.updatedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                  <span>•</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--color-text-muted)' }}>
                    <Clock size={12} /> {stats.words} words (~{stats.minutes} min read)
                  </span>
                </div>
                {activeDoc.tags && activeDoc.tags.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {activeDoc.tags.map((tg) => (
                      <Button
                        key={tg}
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => onDocTagFilterChange(tg === docTagFilter ? '' : tg)}
                        className="h-auto rounded-full px-2 py-0.5 font-medium"
                        style={{
                          fontSize: 12,
                          color: 'var(--color-primary)',
                          background: 'var(--color-primary-soft)',
                          boxShadow: docTagFilter === tg ? 'inset 0 0 0 1px var(--color-primary)' : undefined,
                        }}
                      >
                        #{tg}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {/* Rendered Markdown Document */}
              <div
                className="doc-markdown"
                style={{
                  paddingTop: 8,
                  maxWidth: isFullscreen ? 860 : undefined,
                }}
              >
                {activeDoc.content ? (
                  renderMarkdownWithAnchors(activeDoc.content, 'doc-view')
                ) : (
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 14, padding: '48px 0', textAlign: 'center' }}>
                    This document is empty. Click &quot;Edit Spec&quot; above to add requirements and notes.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Document Outline / TOC */}
        {showOutline && headings.length > 0 && (
          <Card
            size="sm"
            className="block ring-0"
            style={{
              width: 220,
              flexShrink: 0,
              background: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              boxShadow: 'none',
              padding: 12,
              position: 'sticky',
              top: 0,
              maxHeight: isFullscreen ? 'calc(100vh - 180px)' : 420,
              overflowY: 'auto',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 4 }}>
              <ListTree size={12} color="var(--color-text-muted)" /> Outline
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {headings.map((h) => (
                <Button
                  key={h.slug}
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => jumpToHeading(h.slug)}
                  className="block h-auto w-full truncate py-1 pr-1.5 text-left"
                  style={{
                    paddingLeft: (h.level - 1) * 12 + 8,
                    fontSize: 12,
                    fontWeight: h.level === 1 ? 500 : 400,
                    color: h.level === 1 ? 'var(--color-text)' : 'var(--color-text-muted)',
                  }}
                >
                  {h.text}
                </Button>
              ))}
            </div>
          </Card>
        )}
      </div>
    </Card>
  ) : (
    <div className="tf-empty">
      Select a document from the left to view or edit.
    </div>
  );

  // Full-Screen Workspace Overlay (portaled to document.body to escape <main z-index: 1> stacking context)
  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(
      <div className="tf-docs-fullscreen" role="region" aria-label="Full screen document workspace">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 24px',
            borderBottom: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            gap: 12,
            flexShrink: 0,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSidebarInFs((prev) => !prev)}
              title="Toggle docs sidebar"
            >
              <PanelLeft size={14} />
              <span>{showSidebarInFs ? 'Hide Sidebar' : 'Docs List'}</span>
            </Button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--color-text-muted)', fontSize: 14 }}>
              <BookOpen size={16} color="var(--color-primary)" />
              <span>Project Docs</span>
              <span style={{ color: 'var(--color-text-muted)' }}>/</span>
              <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>
                {isEditingDoc ? (docTitle || 'Untitled') : (activeDoc?.title || 'Workspace')}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!isLocked && (
              <Button
                type="button"
                size="sm"
                variant={isEditingDoc ? 'outline' : 'default'}
                onClick={onCreateDoc}
              >
                <Plus size={14} /> New Document
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsFullscreen(false)}
            >
              <Minimize2 size={14} /> Exit Full Screen
            </Button>
          </div>
        </div>

        <div
          className={showSidebarInFs ? 'tf-docs-fs-grid tf-docs-fs-with-sidebar' : 'tf-docs-fs-grid'}
        >
          {showSidebarInFs && sidebarPanel}
          {canvasPanel}
        </div>
      </div>,
      document.body
    );
  }

  return (
    <div style={{ maxWidth: 1240, ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}) }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={20} color="var(--color-primary)" /> Project Docs &amp; Specifications
          </h3>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: 14 }}>
            Centralize product requirements (PRDs), meeting notes, architecture specs, and client briefs with live Markdown preview.
          </p>
        </div>
        {!isLocked && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {activeDoc && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFullscreen(true)}
              >
                <Maximize2 size={16} /> Full Screen
              </Button>
            )}
            <Button
              type="button"
              variant={isEditingDoc ? 'outline' : 'default'}
              onClick={onCreateDoc}
            >
              <Plus size={16} /> New Document
            </Button>
          </div>
        )}
      </div>

      {docs.length === 0 ? (
        <div
          style={{
            background: 'var(--color-surface)',
            border: '1px dashed var(--color-border)',
            borderRadius: 12,
            padding: '48px 24px',
            textAlign: 'center',
            maxWidth: 540,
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
            <BookOpen size={24} color="var(--color-primary)" />
          </div>
          <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px' }}>
            No Documents Yet
          </h4>
          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', lineHeight: 1.5, margin: '0 0 24px' }}>
            Write PRDs, engineering plans, meeting notes, and knowledge base articles right inside your project with live Markdown preview and full-screen focus mode.
          </p>
          {!isLocked && (
            <Button
              type="button"
              onClick={onCreateDoc}
            >
              <Plus size={16} /> Create First Document
            </Button>
          )}
        </div>
      ) : (
        <div className="tf-grid-docs" style={{ alignItems: 'start' }}>
          {sidebarPanel}
          {canvasPanel}
        </div>
      )}
    </div>
  );
}

function DocKudos({ doc, currentUserId }: { doc: Doc; currentUserId: string }) {
  const projectId = typeof doc.project === 'string' ? doc.project : (doc.project as { _id: string })?._id;
  const { kudos, add, remove } = useKudos(projectId, { doc: doc._id });
  const idOf = (u: unknown) => (typeof u === 'string' ? u : (u as { _id?: string } | null)?._id);
  const authors = [...new Set([idOf(doc.createdBy), idOf(doc.lastEditedBy)].filter((id): id is string => Boolean(id)))];
  return (
    <KudosButton
      projectId={projectId}
      targetType="doc"
      targetId={doc._id}
      kudos={kudos}
      currentUserId={currentUserId}
      recipientIds={authors}
      onAdded={add}
      onRemoved={remove}
    />
  );
}
