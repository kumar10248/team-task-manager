'use client';
import { useState, FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import Modal from '@/components/Model';
import { FieldLabel } from './projectShared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 500 }}>
            <Sparkles size={12} color="var(--color-primary)" />
            <span>Starter Templates:</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {DOC_TEMPLATES.map((tpl) => (
              <Button
                key={tpl.id}
                type="button"
                variant="outline"
                size="xs"
                onClick={() => applyTemplate(tpl)}
              >
                {tpl.label}
              </Button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <FieldLabel>Document Title *</FieldLabel>
          <Input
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              {docTags.map((tg) => (
                <span
                  key={tg}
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
                    aria-label={`Remove tag ${tg}`}
                    onClick={() => setDocTags((prev) => prev.filter((t) => t !== tg))}
                    className="size-4 text-brand hover:bg-transparent hover:text-brand-hover"
                  >
                    <X size={12} />
                  </Button>
                </span>
              ))}
            </div>
          )}
          <Input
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
          <Label className="inline-flex cursor-pointer font-normal" style={{ fontSize: 14, color: 'var(--color-text)' }}>
            <Checkbox
              checked={docIsPinned}
              onCheckedChange={(checked) => setDocIsPinned(checked === true)}
            />
            <Pin size={14} color="var(--color-text-muted)" />
            <span>Pin this document to the top of the wiki list</span>
          </Label>
        </div>

        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <FieldLabel>Markdown Content</FieldLabel>
            <div style={{ display: 'inline-flex', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 2 }}>
              {(
                [
                  { id: 'write', label: 'Write', Icon: Pencil },
                  { id: 'split', label: 'Split', Icon: Columns2 },
                  { id: 'preview', label: 'Preview', Icon: Eye },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = mode === id;
                return (
                  <Button
                    key={id}
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-pressed={active}
                    onClick={() => setMode(id)}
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
          </div>

          {mode !== 'preview' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 8, padding: '4px 8px', borderRadius: 8, background: 'var(--color-bg)' }}>
              <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('## ', '', 'new-doc-editor-textarea')} className="font-semibold">H2</Button>
              <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('**', '**', 'new-doc-editor-textarea')} className="font-semibold">Bold</Button>
              <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('- ', '', 'new-doc-editor-textarea')}><List size={12} /> List</Button>
              <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('> ', '', 'new-doc-editor-textarea')}><Quote size={12} /> Quote</Button>
              <Button type="button" variant="ghost" size="xs" onClick={() => onInsertMarkdownSyntax('```\n', '\n```', 'new-doc-editor-textarea')}><Code size={12} /> Block</Button>
            </div>
          )}

          <div className={mode === 'split' ? 'tf-doc-split' : undefined}>
            {mode !== 'preview' && (
              <Textarea
                id="new-doc-editor-textarea"
                className="field-sizing-fixed"
                rows={10}
                placeholder="Write your document overview, objectives, and details in Markdown..."
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                style={{
                  width: '100%',
                  minHeight: 240,
                  padding: 12,
                  borderRadius: 8,
                  fontSize: 14,
                  lineHeight: 1.55,
                  resize: 'vertical',
                }}
              />
            )}
            {mode !== 'write' && (
              <div
                style={{
                  padding: 16,
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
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
                    <div style={{ color: 'var(--color-text-muted)', padding: '48px 0', textAlign: 'center' }}>
                      Nothing to preview yet.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={submittingDoc || !docTitle.trim()}
          >
            {submittingDoc ? 'Creating…' : 'Create Document'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
