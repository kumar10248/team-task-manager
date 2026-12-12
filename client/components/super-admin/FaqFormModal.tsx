'use client';
import { FormEvent, useState } from 'react';
import { CircleHelp, Eye, PenLine } from 'lucide-react';
import type { BlogStatus, Faq, FaqPayload } from '@/lib/api';
import BlogMarkdown from '@/components/blog/BlogMarkdown';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

interface FaqFormModalProps {
  faq?: Faq | null;
  categories: string[];
  saving: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onSubmit: (values: FaqPayload) => void | Promise<void>;
}

export default function FaqFormModal({ faq, categories, saving, readOnly = false, onClose, onSubmit }: FaqFormModalProps) {
  const isEdit = Boolean(faq);
  const [question, setQuestion] = useState(faq?.question || '');
  const [answer, setAnswer] = useState(faq?.answer || '');
  const [category, setCategory] = useState(faq?.category || 'General');
  const [showOnHome, setShowOnHome] = useState(faq?.showOnHome ?? true);
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [error, setError] = useState('');

  const submit = async (status: BlogStatus) => {
    setError('');
    if (question.trim().length < 5) return setError('Question must be at least 5 characters.');
    if (!answer.trim()) return setError('Write an answer.');
    await onSubmit({ question: question.trim(), answer: answer.trim(), category: category.trim() || 'General', showOnHome, status });
  };

  const onFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit(faq?.status || 'draft');
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto p-6 sm:max-w-[40rem]">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <CircleHelp size={18} className="text-primary" />
            {readOnly ? 'FAQ' : isEdit ? 'Edit FAQ' : 'New FAQ'}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Published FAQs appear on the public /faq page, and on the home page if &quot;Show on home page&quot; is on.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onFormSubmit} className="space-y-4">
          <fieldset disabled={readOnly} className="m-0 space-y-4 border-0 p-0">
            <div className="space-y-2">
              <Label htmlFor="faq-question">Question</Label>
              <Input
                id="faq-question"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Is there a free trial?"
                maxLength={200}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="faq-answer">Answer (Markdown)</Label>
                <div className="inline-flex rounded-full border border-border p-0.5">
                  {(['write', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${mode === m ? 'bg-primary text-white' : 'text-muted-foreground'}`}
                    >
                      {m === 'write' ? <PenLine size={12} /> : <Eye size={12} />} {m === 'write' ? 'Write' : 'Preview'}
                    </button>
                  ))}
                </div>
              </div>
              {mode === 'write' ? (
                <Textarea
                  id="faq-answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  rows={7}
                  maxLength={5000}
                  placeholder="Keep it short and clear. **bold**, lists and [links](https://…) work."
                />
              ) : (
                <div className="min-h-[10rem] rounded-xl border border-border bg-surface p-4">
                  {answer.trim() ? <BlogMarkdown content={answer} className="tf-faq-answer" /> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="faq-category">Category</Label>
                <Input
                  id="faq-category"
                  list="faq-categories"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="General"
                  maxLength={40}
                />
                <datalist id="faq-categories">
                  {categories.map((c) => <option key={c} value={c} />)}
                </datalist>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 self-end rounded-xl border border-border px-3 py-2.5 text-sm">
                <span>
                  <span className="block font-medium text-foreground">Show on home page</span>
                  <span className="block text-xs text-muted-foreground">First 8 by order are shown</span>
                </span>
                <Switch checked={showOnHome} onCheckedChange={(v) => setShowOnHome(Boolean(v))} aria-label="Show on home page" />
              </label>
            </div>
          </fieldset>

          {error && <p className="text-sm font-medium text-danger">{error}</p>}

          <DialogFooter className="gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {readOnly ? 'Close' : 'Cancel'}
            </Button>
            {!readOnly && (
              isEdit && faq?.status === 'published' ? (
                <>
                  <Button type="button" variant="outline" disabled={saving} onClick={() => void submit('draft')}>Unpublish</Button>
                  <Button type="button" disabled={saving} onClick={() => void submit('published')}>{saving ? 'Saving…' : 'Save'}</Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="outline" disabled={saving} onClick={() => void submit('draft')}>{saving ? 'Saving…' : 'Save draft'}</Button>
                  <Button type="button" disabled={saving} onClick={() => void submit('published')}>Publish</Button>
                </>
              )
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
