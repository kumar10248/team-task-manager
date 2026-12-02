'use client';
import { useState, FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import Modal from '@/components/Model';
import { FieldLabel } from './projectShared';
import { X, Pencil, Columns2, Eye, Sparkles, Pin, List, Quote, Code } from 'lucide-react';

interface CreateDocModalProps {
  docTitle: string;
  setDocTitle: (v: string) => void;
  docContent: string;
  setDocContent: (v: string) => void;
  docTags: string[];
  setDocTags: React.Dispatch<React.SetStateAction<string[]>>;
  docTagInput: string;
  setDocTagInput: (v: string) => void;
  docIsPinned: boolean;
  setDocIsPinned: (v: boolean) => void;
  submittingDoc: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onInsertMarkdownSyntax: (before: string, after?: string, textareaId?: string) => void;
}

const DOC_TEMPLATES = [
  {
    id: 'blank',
    label: 'Blank',
    title: '',
    tags: [] as string[],
    content: '',
  },
  {
    id: 'prd',
    label: 'PRD / Feature Spec',
    title: 'Product Requirements Document',
    tags: ['prd', 'spec'],
    content: `## Problem Statement\nDescribe the user problem and why it matters.\n\n## Goals & Success Metrics\n- Primary goal\n- Key metric\n\n## Functional Requirements\n1. Requirement one\n2. Requirement two\n\n## Open Questions\n- [ ] Confirm edge cases with team\n`,
  },
  {
    id: 'architecture',
    label: 'Architecture / ADR',
    title: 'Architecture Decision Record',
    tags: ['architecture', 'engineering'],
    content: `## Context\nWhat architectural challenge or requirement are we addressing?\n\n## Decision\nOutline the chosen approach and key trade-offs.\n\n## Components Affected\n- API routes & controllers\n- Frontend state & UI\n\n## Verification Plan\n- Unit & integration tests\n`,
  },
  {
    id: 'meeting',
    label: 'Meeting Notes',
    title: 'Team Sync Notes',
    tags: ['meeting', 'notes'],
    content: `## Agenda\n- Progress review\n- Blockers & risks\n\n## Key Decisions\n> Capture critical decisions here.\n\n## Action Items\n- [ ] Owner — Next step\n`,
  },
];

export default function CreateDocModal({
  docTitle,
  setDocTitle,
  docContent,
  setDocContent,
  docTags,
  setDocTags,
  docTagInput,
  setDocTagInput,
  docIsPinned,
  setDocIsPinned,
  submittingDoc,
  onClose,
  onSubmit,
  onInsertMarkdownSyntax,
}: CreateDocModalProps) {
  const [mode, setMode] = useState<'write' | 'split' | 'preview'>('write');

  const applyTemplate = (tpl: (typeof DOC_TEMPLATES)[number]) => {
    if (tpl.title && !docTitle.trim()) setDocTitle(tpl.title);
    if (tpl.tags.length > 0 && docTags.length === 0) setDocTags(tpl.tags);
    setDocContent(tpl.content);
  };

  return (
    <Modal title="Create New Document / Spec" onClose={onClose} width={mode === 'split' ? 920 : 680}>
      <form onSubmit={onSubmit}>
        {/* Quick Starter Templates */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
            <Sparkles size={12} color="#38bdf8" />
            <span>Starter Templates:</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {DOC_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="btn-ghost"
                style={{ padding: '4px 10px', fontSize: 11 }}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <FieldLabel>Document Title *</FieldLabel>
          <input
            type="text"
            required
            placeholder="e.g. Product Requirements Document (PRD), Architecture Spec, Client Brief"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <FieldLabel>Tags (press Enter or comma)</FieldLabel>
          {docTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {docTags.map((tg) => (
                <span
                  key={tg}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11,
                    background: 'rgba(56, 189, 248, 0.15)',
                    color: '#38bdf8',
                    padding: '2px 8px',
                    borderRadius: 12,
                  }}
                >
                  #{tg}
                  <button
                    type="button"
                    onClick={() => setDocTags((prev) => prev.filter((t) => t !== tg))}
                    style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', padding: 0 }}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            type="text"
            placeholder="Add tag and press Enter (e.g. prd, engineering, roadmap)"
            value={docTagInput}
            onChange={(e) => setDocTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                const clean = docTagInput.trim().replace(/^#/, '');
                if (clean && !docTags.includes(clean)) {
                  setDocTags((prev) => [...prev, clean]);
                }
                setDocTagInput('');
              }
            }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={docIsPinned}
              onChange={(e) => setDocIsPinned(e.target.checked)}
              style={{ width: 15, height: 15, margin: 0, accentColor: '#facc15' }}
            />
            <Pin size={13} color="#facc15" />
            <span>Pin this document to the top of the wiki list</span>
          </label>
        </div>

        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <FieldLabel>Markdown Content</FieldLabel>
            <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: 2 }}>
              {(
                [
                  { id: 'write', label: 'Write', Icon: Pencil },
                  { id: 'split', label: 'Split', Icon: Columns2 },
                  { id: 'preview', label: 'Preview', Icon: Eye },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMode(id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: 'none',
                      fontSize: 11,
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
          </div>

          {mode !== 'preview' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 8, padding: '5px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.03)' }}>
              <button type="button" onClick={() => onInsertMarkdownSyntax('## ', '', 'new-doc-editor-textarea')} className="btn-ghost" style={{ padding: '3px 7px', fontSize: 11, fontWeight: 700 }}>H2</button>
              <button type="button" onClick={() => onInsertMarkdownSyntax('**', '**', 'new-doc-editor-textarea')} className="btn-ghost" style={{ padding: '3px 7px', fontSize: 11, fontWeight: 700 }}>Bold</button>
              <button type="button" onClick={() => onInsertMarkdownSyntax('- ', '', 'new-doc-editor-textarea')} className="btn-ghost" style={{ padding: '3px 7px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}><List size={11} /> List</button>
              <button type="button" onClick={() => onInsertMarkdownSyntax('> ', '', 'new-doc-editor-textarea')} className="btn-ghost" style={{ padding: '3px 7px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Quote size={11} /> Quote</button>
              <button type="button" onClick={() => onInsertMarkdownSyntax('```\n', '\n```', 'new-doc-editor-textarea')} className="btn-ghost" style={{ padding: '3px 7px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Code size={11} /> Block</button>
            </div>
          )}

          <div className={mode === 'split' ? 'tf-doc-split' : undefined}>
            {mode !== 'preview' && (
              <textarea
                id="new-doc-editor-textarea"
                rows={10}
                placeholder="Write your document overview, objectives, and details in Markdown..."
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                style={{
                  width: '100%',
                  minHeight: 240,
                  padding: 12,
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 8,
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontFamily: 'DM Mono, monospace',
                  lineHeight: 1.55,
                  resize: 'vertical',
                }}
              />
            )}
            {mode !== 'write' && (
              <div
                style={{
                  padding: 14,
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: 8,
                  minHeight: 240,
                  maxHeight: 340,
                  overflowY: 'auto',
                }}
              >
                <div className="doc-markdown">
                  {docContent.trim() ? (
                    <ReactMarkdown>{docContent}</ReactMarkdown>
                  ) : (
                    <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '48px 0', textAlign: 'center' }}>
                      Nothing to preview yet.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            style={{ padding: '10px 20px' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submittingDoc || !docTitle.trim()}
            style={{ padding: '10px 24px', background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
          >
            {submittingDoc ? 'Creating…' : 'Create Document'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
