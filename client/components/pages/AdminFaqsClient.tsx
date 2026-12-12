'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, CircleHelp, ExternalLink, Home, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { adminApi, type BlogStatus, type Faq, type FaqPayload } from '@/lib/api';
import { useAdminCan } from '@/lib/useAdminCan';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import FaqFormModal from '@/components/super-admin/FaqFormModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

type StatusFilter = 'all' | BlogStatus;
type Counts = { all: number; published: number; draft: number };

/**
 * Starter questions for a co-operative CRM. They are created as DRAFTS so the
 * team can check every answer against the real product before publishing.
 */
const STARTER_FAQS: Array<Omit<FaqPayload, 'status'>> = [
  {
    category: 'General',
    question: 'What is Karyoflow and who is it for?',
    answer: 'Karyoflow is a co-operative CRM and project management workspace. Teams use it to plan projects, track tasks, run meetings, record attendance and manage billing in one place.',
  },
  {
    category: 'General',
    question: 'How is Karyoflow different from a regular CRM or task tool?',
    answer: 'Instead of stitching together a CRM, a task board, a video tool and an attendance sheet, Karyoflow keeps them in one workspace, so projects, people and meetings stay connected.',
  },
  {
    category: 'Pricing & billing',
    question: 'Is there a free trial?',
    answer: 'Yes. Every plan starts with a 14-day free trial, and no credit card is needed to start.',
  },
  {
    category: 'Pricing & billing',
    question: 'How do I pay?',
    answer: 'Payments go through Razorpay, so you can pay with UPI, cards or netbanking. Invoices are available from the Billing page.',
  },
  {
    category: 'Pricing & billing',
    question: 'Do I pay for invited team members?',
    answer: 'No. Team members you invite to your workspace are free.',
  },
  {
    category: 'Teams & access',
    question: 'Can I control what each team member can see?',
    answer: 'Yes. Access can be set page by page, so each person only sees the parts of the workspace they need.',
  },
  {
    category: 'Features',
    question: 'How does attendance and clock-in work?',
    answer: 'Team members clock in and out from the Attendance page. Admins can see shift logs and can limit clock-ins to your office network with an IP policy.',
  },
  {
    category: 'Features',
    question: 'Do we need another app for meetings?',
    answer: 'No. Meetings include built-in video rooms that open in the browser, so nobody has to install anything.',
  },
];

export default function AdminFaqsClient({
  initialFaqs = null,
  initialCounts = null,
}: {
  initialFaqs?: Faq[] | null;
  initialCounts?: Counts | null;
}) {
  const toast = useToast();
  const can = useAdminCan();
  const canCreate = can('faqs', 'create');
  const canUpdate = can('faqs', 'update');
  const canDelete = can('faqs', 'delete');

  const [faqs, setFaqs] = useState<Faq[]>(initialFaqs || []);
  const [counts, setCounts] = useState<Counts>(initialCounts || { all: 0, published: 0, draft: 0 });
  const [loading, setLoading] = useState(!initialFaqs);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [formTarget, setFormTarget] = useState<Faq | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Faq | null>(null);

  const recount = (list: Faq[]) =>
    setCounts({
      all: list.length,
      published: list.filter((f) => f.status === 'published').length,
      draft: list.filter((f) => f.status === 'draft').length,
    });

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getFaqs();
      setFaqs(res.faqs || []);
      setCounts(res.counts);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load FAQs', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (initialFaqs) return;
    const timer = setTimeout(() => void loadFaqs(), 0);
    return () => clearTimeout(timer);
  }, [initialFaqs, loadFaqs]);

  const categories = useMemo(() => Array.from(new Set(faqs.map((f) => f.category || 'General'))), [faqs]);
  const visible = faqs.filter((f) => filter === 'all' || f.status === filter);
  const homeIds = new Set(
    faqs.filter((f) => f.status === 'published' && f.showOnHome).slice(0, 8).map((f) => f._id),
  );

  const handleSubmit = async (values: FaqPayload) => {
    setSaving(true);
    try {
      if (formTarget === 'new') {
        const res = await adminApi.createFaq(values);
        const next = [...faqs, res.faq];
        setFaqs(next);
        recount(next);
        toast(values.status === 'published' ? 'FAQ published' : 'FAQ saved as draft', 'success');
      } else if (formTarget) {
        const res = await adminApi.updateFaq(formTarget._id, values);
        const next = faqs.map((f) => (f._id === res.faq._id ? res.faq : f));
        setFaqs(next);
        recount(next);
        toast('FAQ updated', 'success');
      }
      setFormTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save FAQ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (faq: Faq) => {
    setBusy(true);
    try {
      const res = await adminApi.updateFaq(faq._id, { status: faq.status === 'published' ? 'draft' : 'published' });
      const next = faqs.map((f) => (f._id === res.faq._id ? res.faq : f));
      setFaqs(next);
      recount(next);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update FAQ', 'error');
    } finally {
      setBusy(false);
    }
  };

  /** Moves an FAQ one step up/down in the full list and saves the order. */
  const move = async (faq: Faq, dir: -1 | 1) => {
    const idx = faqs.findIndex((f) => f._id === faq._id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= faqs.length) return;
    const prev = faqs;
    const next = [...faqs];
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setFaqs(next);
    try {
      await adminApi.reorderFaqs(next.map((f) => f._id));
    } catch (err) {
      setFaqs(prev);
      toast(err instanceof Error ? err.message : 'Failed to save order', 'error');
    }
  };

  const addStarters = async () => {
    setBusy(true);
    try {
      const created: Faq[] = [];
      for (const item of STARTER_FAQS) {
        const res = await adminApi.createFaq({ ...item, status: 'draft', showOnHome: true });
        created.push(res.faq);
      }
      const next = [...faqs, ...created];
      setFaqs(next);
      recount(next);
      toast(`${created.length} starter FAQs added as drafts. Check each answer, then publish.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add starter FAQs', 'error');
      void loadFaqs();
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await adminApi.deleteFaq(deleteTarget._id);
      const next = faqs.filter((f) => f._id !== deleteTarget._id);
      setFaqs(next);
      recount(next);
      toast(res.message || 'FAQ moved to Trash', 'success');
      setDeleteTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete FAQ', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[97.1429rem]">
      <AdminPageHeader
        section="FAQ"
        title={`FAQ (${counts.all})`}
        description="Questions shown in the home page FAQ section and on the public /faq page. Use the arrows to set the order."
        onRefresh={() => void loadFaqs()}
        refreshing={loading}
        actions={
          <>
            <Button render={<Link href="/faq" target="_blank" />} variant="outline" className="no-underline">
              <ExternalLink className="size-3.5" /> View FAQ page
            </Button>
            {canCreate && (
              <Button type="button" onClick={() => setFormTarget('new')}>
                <Plus className="size-3.5" /> New FAQ
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="tf-card-pad">
          <div className="mb-4 flex flex-wrap gap-1.5">
            {(['all', 'published', 'draft'] as const).map((f) => (
              <Button key={f} type="button" size="sm" variant={filter === f ? 'default' : 'outline'} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : f === 'published' ? 'Published' : 'Drafts'} ({counts[f]})
              </Button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10">
                <CircleHelp size={22} className="text-primary" />
              </div>
              <div className="text-base font-semibold text-foreground">
                {loading ? 'Loading FAQs…' : faqs.length ? 'No FAQs match this filter' : 'No FAQs yet'}
              </div>
              {!loading && !faqs.length && canCreate && (
                <>
                  <p className="max-w-md text-sm text-muted-foreground">
                    Start from 8 common CRM questions. They are added as drafts so you can check every answer before it goes live.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button type="button" onClick={() => void addStarters()} disabled={busy}>
                      <Sparkles className="size-3.5" /> {busy ? 'Adding…' : 'Add starter questions'}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setFormTarget('new')}>
                      <Plus className="size-3.5" /> Write my own
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {visible.map((faq) => {
                const idx = faqs.findIndex((f) => f._id === faq._id);
                return (
                  <li key={faq._id} className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-page p-3 sm:flex-nowrap sm:p-4">
                    {canUpdate && filter === 'all' && (
                      <div className="flex shrink-0 flex-col gap-1">
                        <Button type="button" size="icon-xs" variant="outline" onClick={() => void move(faq, -1)} disabled={idx === 0} aria-label={`Move "${faq.question}" up`}>
                          <ArrowUp className="size-3" />
                        </Button>
                        <Button type="button" size="icon-xs" variant="outline" onClick={() => void move(faq, 1)} disabled={idx === faqs.length - 1} aria-label={`Move "${faq.question}" down`}>
                          <ArrowDown className="size-3" />
                        </Button>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => setFormTarget(faq)} className="text-left font-medium text-foreground hover:text-primary">
                        {faq.question}
                      </button>
                      <p className="m-0 mt-1 line-clamp-2 text-sm text-muted-foreground">{faq.answer}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {faq.status === 'published' ? (
                          <Badge className="bg-success-soft text-xs font-medium text-success-strong">Published</Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs font-medium text-muted-foreground">Draft</Badge>
                        )}
                        <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-muted-foreground">{faq.category || 'General'}</span>
                        {homeIds.has(faq._id) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                            <Home size={11} /> On home page
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {canUpdate && (
                        <Button type="button" size="xs" variant="outline" onClick={() => void togglePublish(faq)} disabled={busy}>
                          {faq.status === 'published' ? 'Unpublish' : 'Publish'}
                        </Button>
                      )}
                      <Button type="button" size="xs" variant="outline" onClick={() => setFormTarget(faq)}>
                        <Pencil className="size-3" /> {canUpdate ? 'Edit' : 'View'}
                      </Button>
                      {canDelete && (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(faq)}
                          title="Move to Trash"
                          aria-label={`Delete "${faq.question}"`}
                          className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      {formTarget && (
        <FaqFormModal
          faq={formTarget === 'new' ? null : formTarget}
          categories={categories}
          saving={saving}
          readOnly={formTarget !== 'new' && !canUpdate}
          onClose={() => setFormTarget(null)}
          onSubmit={handleSubmit}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Move FAQ to Trash?"
        message={
          <>
            <strong>{deleteTarget?.question}</strong> will be taken off the site and moved to Trash &amp; Recovery, where it can be restored or deleted forever.
          </>
        }
        confirmText="Move to Trash"
        variant="danger"
        isLoading={busy}
        hideDeletePolicyHint
      />
    </div>
  );
}
