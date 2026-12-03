'use client';
import { useEffect, useMemo, useState, ReactNode, isValidElement } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import { Doc } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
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
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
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
    <div
      style={{
        background: 'rgba(255, 255, 255, 0.02)',
        border: '1px solid rgba(255, 255, 255, 0.06)',
        borderRadius: 14,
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
        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
        <input
          type="text"
          placeholder="Search docs, tags, content..."
          value={docSearch}
          onChange={(e) => onDocSearchChange(e.target.value)}
          style={{
            width: '100%',
            padding: '8px 28px 8px 30px',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 8,
            color: 'var(--text-primary)',
            fontSize: 12,
            fontFamily: 'Outfit, sans-serif',
            outline: 'none',
          }}
        />
        {docSearch && (
          <button
            type="button"
            onClick={() => onDocSearchChange('')}
            aria-label="Clear doc search"
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 2,
              display: 'flex',
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Sort & Count row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
          {sortedDocs.length} {sortedDocs.length === 1 ? 'document' : 'documents'}
        </span>
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
          aria-label="Sort documents"
          style={{
            width: 'auto',
            padding: '3px 8px',
            fontSize: 11,
            borderRadius: 6,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          <option value="pinned">Pinned &amp; Recent</option>
          <option value="recent">Recently Updated</option>
          <option value="alpha">Title (A–Z)</option>
        </select>
      </div>

      {/* Tag filter pills */}
      {allDocTags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingBottom: 8, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          {buildDocTagHref ? (
            <Link
              href={buildDocTagHref('')}
              style={{
                textDecoration: 'none',
                padding: '2px 8px',
                borderRadius: 10,
                fontSize: 11,
                fontFamily: 'Outfit, sans-serif',
                background: !docTagFilter ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255,255,255,0.04)',
                color: !docTagFilter ? '#38bdf8' : 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              All
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => onDocTagFilterChange('')}
              style={{
                padding: '2px 8px',
                borderRadius: 10,
                fontSize: 11,
                fontFamily: 'Outfit, sans-serif',
                background: !docTagFilter ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255,255,255,0.04)',
                color: !docTagFilter ? '#38bdf8' : 'var(--text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              All
            </button>
          )}
          {allDocTags.map((t) =>
            buildDocTagHref ? (
              <Link
                key={t}
                href={buildDocTagHref(t === docTagFilter ? '' : t)}
                style={{
                  textDecoration: 'none',
                  padding: '2px 8px',
                  borderRadius: 10,
                  fontSize: 11,
                  fontFamily: 'Outfit, sans-serif',
                  background: docTagFilter === t ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255,255,255,0.04)',
                  color: docTagFilter === t ? '#38bdf8' : 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                #{t}
              </Link>
            ) : (
              <button
                key={t}
                type="button"
                onClick={() => onDocTagFilterChange(t === docTagFilter ? '' : t)}
                style={{
                  padding: '2px 8px',
                  borderRadius: 10,
                  fontSize: 11,
                  fontFamily: 'Outfit, sans-serif',
                  background: docTagFilter === t ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255,255,255,0.04)',
                  color: docTagFilter === t ? '#38bdf8' : 'var(--text-secondary)',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                #{t}
              </button>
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
            <div
              onClick={buildDocHref ? undefined : () => onSelectDoc(d)}
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: isSelected ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255,255,255,0.02)',
                border: isSelected ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid rgba(255,255,255,0.05)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
              onMouseEnter={(e) => {
                if (!isSelected) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)';
              }}
              onMouseLeave={(e) => {
                if (!isSelected) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span
                  style={{
                    fontWeight: isSelected ? 600 : 500,
                    fontSize: 13,
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontFamily: 'Outfit, sans-serif',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {d.title}
                </span>
                {d.isPinned && <Pin size={12} color="#facc15" style={{ flexShrink: 0 }} />}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{d.lastEditedBy?.name || d.createdBy?.name || 'Member'}</span>
                <span>
                  {docWords}w • {new Date(d.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              </div>
              {d.tags && d.tags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                  {d.tags.slice(0, 3).map((tg) => (
                    <span key={tg} style={{ fontSize: 10, color: 'var(--text-muted)', background: 'rgba(255,255,255,0.04)', padding: '1px 5px', borderRadius: 4 }}>
                      #{tg}
                    </span>
                  ))}
                  {d.tags.length > 3 && (
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>+{d.tags.length - 3}</span>
                  )}
                </div>
              )}
            </div>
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
          <div style={{ textAlign: 'center', padding: '24px 8px', color: 'var(--text-muted)', fontSize: 12 }}>
            <p style={{ marginBottom: 10 }}>No docs matching filter</p>
            {(docSearch || docTagFilter) && (
              resetDocFiltersHref ? (
                <Link
                  href={resetDocFiltersHref}
                  className="btn-ghost"
                  onClick={() => {
                    onDocSearchChange('');
                    onDocTagFilterChange('');
                  }}
                  style={{ textDecoration: 'none', padding: '5px 10px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <RotateCcw size={11} /> Reset Filters
                </Link>
              ) : (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    onDocSearchChange('');
                    onDocTagFilterChange('');
                  }}
                  style={{ padding: '5px 10px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <RotateCcw size={11} /> Reset Filters
                </button>
              )
            )}
          </div>
        )}
        </div>
      </SmoothFilterContainer>
    </div>
  );

  const editorPane = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, height: isFullscreen ? '100%' : undefined }}>
      {/* Formatting toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', background: 'rgba(255,255,255,0.03)', padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
        <button type="button" onClick={() => onInsertMarkdownSyntax('# ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700 }} title="Heading 1">H1</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('## ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700 }} title="Heading 2">H2</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('### ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700 }} title="Heading 3">H3</button>
        <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.1)', margin: '0 3px' }} />
        <button type="button" onClick={() => onInsertMarkdownSyntax('**', '**', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700 }} title="Bold">Bold</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('*', '*', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, fontStyle: 'italic' }} title="Italic">Italic</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('`', '`', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, fontFamily: 'monospace' }} title="Inline Code">Code</button>
        <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.1)', margin: '0 3px' }} />
        <button type="button" onClick={() => onInsertMarkdownSyntax('- ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Bullet List"><List size={12} /> List</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('1. ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Numbered List"><ListOrdered size={12} /> Ordered</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('- [ ] ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Checklist Item"><CheckSquare size={12} /> Task</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('> ', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Blockquote"><Quote size={12} /> Quote</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('\n---\n', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Divider"><Minus size={12} /> Divider</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n', '', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Insert Table"><Table size={12} /> Table</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('```\n', '\n```', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11 }} title="Code Block">``` Block</button>
        <button type="button" onClick={() => onInsertMarkdownSyntax('[', '](https://)', 'doc-editor-textarea')} className="btn-ghost" style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Insert Link"><LinkIcon size={12} /> Link</button>
      </div>

      {/* Editable Tags & Pin bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1, minWidth: 200 }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>Tags:</span>
          {docTags.map((tg) => (
            <span
              key={tg}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#38bdf8',
                padding: '2px 8px',
                borderRadius: 12,
              }}
            >
              #{tg}
              <button
                type="button"
                onClick={() => onDocTagsChange(docTags.filter((t) => t !== tg))}
                aria-label={`Remove tag ${tg}`}
                style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', padding: 0, display: 'flex' }}
              >
                <X size={10} />
              </button>
            </span>
          ))}
          <input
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
            style={{
              width: 140,
              padding: '3px 8px',
              fontSize: 11,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 6,
            }}
          />
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
          <input
            type="checkbox"
            checked={docIsPinned}
            onChange={(e) => onDocIsPinnedChange(e.target.checked)}
            style={{ width: 14, height: 14, margin: 0, accentColor: '#facc15', cursor: 'pointer' }}
          />
          <Pin size={12} color="#facc15" />
          Pin to top
        </label>
      </div>

      {/* Write / Split / Preview Canvas */}
      <div className={editorMode === 'split' ? 'tf-doc-split' : undefined} style={{ flex: isFullscreen ? 1 : undefined, minHeight: 0 }}>
        {editorMode !== 'preview' && (
          <textarea
            id="doc-editor-textarea"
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
              background: 'rgba(0,0,0,0.32)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 10,
              color: 'var(--text-primary)',
              fontSize: 13.5,
              fontFamily: 'DM Mono, monospace',
              lineHeight: 1.65,
              resize: isFullscreen ? 'none' : 'vertical',
              outline: 'none',
            }}
          />
        )}

        {editorMode !== 'write' && (
          <div
            style={{
              padding: 20,
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 10,
              minHeight: isFullscreen ? '55vh' : 420,
              maxHeight: isFullscreen ? 'calc(100vh - 250px)' : 540,
              overflowY: 'auto',
            }}
          >
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#38bdf8', fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Eye size={12} /> Live Preview
            </div>
            {docTitle.trim() && (
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, color: 'var(--text-primary)', margin: '0 0 8px' }}>
                {docTitle}
              </h1>
            )}
            {docTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                {docTags.map((tg) => (
                  <span key={tg} style={{ fontSize: 11, color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', padding: '2px 8px', borderRadius: 8 }}>
                    #{tg}
                  </span>
                ))}
              </div>
            )}
            <div className="doc-markdown">
              {docContent.trim() ? (
                renderMarkdownWithAnchors(docContent, 'doc-prev')
              ) : (
                <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '48px 0', textAlign: 'center' }}>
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
    <div
      className="tf-card-pad"
      onKeyDown={(e) => {
        if (isEditingDoc && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (docTitle.trim() && !submittingDoc) onSaveDoc();
        }
      }}
      style={{
        background: isFullscreen ? 'rgba(255, 255, 255, 0.015)' : 'rgba(255, 255, 255, 0.02)',
        border: '1px solid rgba(255, 255, 255, 0.06)',
        borderRadius: 14,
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 14, flexWrap: 'wrap', gap: 12, flexShrink: 0 }}>
        {isEditingDoc ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 240px', minWidth: 0 }}>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => onDocTitleChange(e.target.value)}
              placeholder="Document title..."
              style={{
                flex: 1,
                minWidth: 0,
                fontFamily: 'Fraunces, serif',
                fontSize: 'clamp(18px, 3vw, 22px)',
                color: 'var(--text-primary)',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--accent-primary)',
                borderRadius: 0,
                outline: 'none',
                padding: '4px 0',
              }}
            />
            {isDirty && (
              <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: 'rgba(250, 204, 21, 0.14)', color: '#facc15', fontWeight: 600, whiteSpace: 'nowrap' }}>
                Unsaved
              </span>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, flex: '1 1 220px', minWidth: 0 }}>
            <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(20px, 3vw, 24px)', color: 'var(--text-primary)', margin: 0, overflowWrap: 'anywhere' }}>
              {activeDoc.title}
            </h2>
            {activeDoc.isPinned && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'rgba(250, 204, 21, 0.15)', color: '#facc15', fontSize: 11, padding: '2px 8px', borderRadius: 12, fontWeight: 500 }}>
                <Pin size={11} /> Pinned
              </span>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          {/* Write / Split / Preview switcher when editing */}
          {isEditingDoc && (
            <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 2, marginRight: 4 }}>
              {(
                [
                  { id: 'write', label: 'Write', Icon: Pencil },
                  { id: 'split', label: 'Split', Icon: Columns2 },
                  { id: 'preview', label: 'Preview', Icon: Eye },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = editorMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setEditorMode(id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: 'none',
                      fontSize: 11,
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: active ? 600 : 400,
                      cursor: 'pointer',
                      background: active ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                      color: active ? '#38bdf8' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon size={12} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Outline / Table of Contents toggle */}
          {headings.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOutline((prev) => !prev)}
              className="btn-ghost"
              style={{
                padding: '6px 10px',
                fontSize: 12,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: showOutline ? '#38bdf8' : 'var(--text-secondary)',
                borderColor: showOutline ? 'rgba(56, 189, 248, 0.35)' : undefined,
              }}
              title="Toggle Table of Contents"
            >
              <ListTree size={14} /> <span>Outline</span>
            </button>
          )}

          {!isLocked && !isEditingDoc && (
            <button
              type="button"
              onClick={() => onTogglePinDoc(activeDoc)}
              className="btn-ghost"
              style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, color: activeDoc.isPinned ? '#facc15' : 'var(--text-secondary)' }}
              title={activeDoc.isPinned ? 'Unpin doc' : 'Pin doc to top'}
            >
              {activeDoc.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
              <span>{activeDoc.isPinned ? 'Unpin' : 'Pin'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleCopyMarkdown(activeDoc)}
            className="btn-ghost"
            style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, color: copiedDoc ? '#4ade80' : undefined }}
            title="Copy Markdown to clipboard"
          >
            {copiedDoc ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedDoc ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => onDownloadMarkdown(activeDoc)}
            className="btn-ghost"
            style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
            title="Download Markdown file (.md)"
          >
            <Download size={14} /> <span>Export .md</span>
          </button>

          {!isLocked && !isEditingDoc && (
            <button
              type="button"
              onClick={() => onDuplicateDoc(activeDoc)}
              className="btn-ghost"
              style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
              title="Duplicate document"
            >
              <Files size={14} /> <span>Duplicate</span>
            </button>
          )}

          {/* Full-screen toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="btn-ghost"
            style={{
              padding: '6px 10px',
              fontSize: 12,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              color: isFullscreen ? '#38bdf8' : 'var(--text-secondary)',
              borderColor: isFullscreen ? 'rgba(56, 189, 248, 0.35)' : undefined,
            }}
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Enter Full Screen'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </button>

          {!isLocked && (
            <>
              {isEditingDoc ? (
                <>
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="btn-ghost"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onSaveDoc}
                    disabled={submittingDoc || !docTitle.trim()}
                    className="btn-primary"
                    style={{ padding: '6px 16px', fontSize: 12, background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
                    title="Save Changes (⌘S / Ctrl+S)"
                  >
                    {submittingDoc ? 'Saving…' : 'Save Changes'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onStartEdit}
                  className="btn-ghost"
                  style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  <Code size={14} /> <span>Edit Spec</span>
                </button>
              )}
              {canDeleteActive && (
                <button
                  type="button"
                  onClick={() => onDeleteDoc(activeDoc)}
                  className="btn-ghost"
                  style={{ padding: '6px 10px', color: '#ef4444' }}
                  title="Delete document"
                >
                  <Trash2 size={14} />
                </button>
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
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span>
                    Created by <strong style={{ color: 'var(--text-primary)' }}>{activeDoc.createdBy?.name || 'Member'}</strong>
                  </span>
                  {activeDoc.lastEditedBy?.name && activeDoc.lastEditedBy?._id !== activeDoc.createdBy?._id && (
                    <>
                      <span>•</span>
                      <span>
                        Edited by <strong style={{ color: 'var(--text-primary)' }}>{activeDoc.lastEditedBy.name}</strong>
                      </span>
                    </>
                  )}
                  <span>•</span>
                  <span>
                    Updated {new Date(activeDoc.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                  <span>•</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)' }}>
                    <Clock size={12} /> {stats.words} words (~{stats.minutes} min read)
                  </span>
                </div>
                {activeDoc.tags && activeDoc.tags.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {activeDoc.tags.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => onDocTagFilterChange(tg === docTagFilter ? '' : tg)}
                        style={{
                          fontSize: 11,
                          color: '#38bdf8',
                          background: docTagFilter === tg ? 'rgba(56, 189, 248, 0.25)' : 'rgba(56, 189, 248, 0.1)',
                          border: 'none',
                          padding: '2px 8px',
                          borderRadius: 8,
                          cursor: 'pointer',
                        }}
                      >
                        #{tg}
                      </button>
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
                  <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '40px 0', textAlign: 'center' }}>
                    This document is empty. Click &quot;Edit Spec&quot; above to add requirements and notes.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Document Outline / TOC */}
        {showOutline && headings.length > 0 && (
          <div
            style={{
              width: 220,
              flexShrink: 0,
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid rgba(255,255,255,0.06)',
              borderRadius: 10,
              padding: 12,
              position: 'sticky',
              top: 0,
              maxHeight: isFullscreen ? 'calc(100vh - 180px)' : 420,
              overflowY: 'auto',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ListTree size={12} color="#38bdf8" /> Outline
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {headings.map((h) => (
                <button
                  key={h.slug}
                  type="button"
                  onClick={() => jumpToHeading(h.slug)}
                  style={{
                    background: 'none',
                    border: 'none',
                    textAlign: 'left',
                    padding: '4px 6px',
                    paddingLeft: (h.level - 1) * 10 + 6,
                    fontSize: h.level === 1 ? 12 : 11,
                    fontWeight: h.level === 1 ? 600 : 400,
                    color: h.level === 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                    borderRadius: 6,
                    cursor: 'pointer',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {h.text}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  ) : (
    <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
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
            padding: '12px 20px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            background: '#0c0d14',
            gap: 12,
            flexShrink: 0,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={() => setShowSidebarInFs((prev) => !prev)}
              className="btn-ghost"
              style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              title="Toggle docs sidebar"
            >
              <PanelLeft size={14} />
              <span>{showSidebarInFs ? 'Hide Sidebar' : 'Docs List'}</span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: 13 }}>
              <BookOpen size={15} color="#38bdf8" />
              <span>Project Docs</span>
              <span style={{ color: 'var(--text-muted)' }}>/</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {isEditingDoc ? (docTitle || 'Untitled') : (activeDoc?.title || 'Workspace')}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!isLocked && (
              <button
                type="button"
                onClick={onCreateDoc}
                className="btn-primary"
                style={{ padding: '6px 14px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
              >
                <Plus size={14} /> New Document
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="btn-ghost"
              style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Minimize2 size={14} /> Exit Full Screen
            </button>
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
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={22} color="#38bdf8" /> Project Docs &amp; Specifications
          </h3>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
            Centralize product requirements (PRDs), meeting notes, architecture specs, and client briefs with live Markdown preview.
          </p>
        </div>
        {!isLocked && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {activeDoc && (
              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                className="btn-ghost"
                style={{ padding: '9px 14px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 7 }}
              >
                <Maximize2 size={14} /> Full Screen
              </button>
            )}
            <button
              type="button"
              onClick={onCreateDoc}
              className="btn-primary"
              style={{ padding: '9px 18px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8, background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
            >
              <Plus size={15} /> New Document
            </button>
          </div>
        )}
      </div>

      {docs.length === 0 ? (
        <div
          style={{
            background: 'rgba(255,255,255,0.02)',
            border: '1px dashed rgba(255,255,255,0.1)',
            borderRadius: 14,
            padding: '48px 24px',
            textAlign: 'center',
            maxWidth: 540,
            margin: '32px auto',
          }}
        >
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              background: 'rgba(56, 189, 248, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <BookOpen size={26} color="#38bdf8" />
          </div>
          <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            No Documents Yet
          </h4>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.5, margin: '0 0 20px' }}>
            Write PRDs, engineering plans, meeting notes, and knowledge base articles right inside your project with live Markdown preview and full-screen focus mode.
          </p>
          {!isLocked && (
            <button
              type="button"
              onClick={onCreateDoc}
              className="btn-primary"
              style={{ padding: '10px 20px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8, background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
            >
              <Plus size={15} /> Create First Document
            </button>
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
