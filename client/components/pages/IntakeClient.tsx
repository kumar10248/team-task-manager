'use client';
import { useEffect, useState, FormEvent } from 'react';
import { useParams } from 'next/navigation';
import { intakeApi, ticketStatusUrl } from '@/lib/api';
import type { TicketCategory, TicketPriority } from '@/lib/api';
import {
  Inbox, Send, CheckCircle2, AlertCircle,
  Sparkles, Building, Mail, User, Radar
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

export default function PublicIntakePage() {
  const { id } = useParams<{ id: string }>();

  const [projectInfo, setProjectInfo] = useState<{
    _id: string;
    name: string;
    description?: string;
    color?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form State
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [company, setCompany] = useState('');
  const [category, setCategory] = useState<TicketCategory>('feature_request');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{ _id: string; title: string; trackingToken?: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    intakeApi
      .getPublicInfo(id)
      .then((res) => {
        if (res.success && res.project) {
          setProjectInfo(res.project);
        } else {
          setLoadError('Project not found or intake portal is inactive.');
        }
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Failed to connect to intake portal.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!title.trim() || !description.trim() || !clientName.trim() || !clientEmail.trim()) {
      setSubmitError('Please complete all required fields.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await intakeApi.submitPublic(id, {
        title: title.trim(),
        description: description.trim(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        company: company.trim() || undefined,
        category,
        priority,
      });

      if (res.success && res.ticket) {
        setSubmittedTicket(res.ticket);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setTitle('');
    setDescription('');
    setCompany('');
    setCategory('feature_request');
    setPriority('medium');
    setSubmittedTicket(null);
    setSubmitError(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center text-ink-muted">
        <div className="text-center space-y-4">
          <Spinner className="w-8 h-8 mx-auto text-brand" />
          <p className="text-sm">Connecting to client portal…</p>
        </div>
      </div>
    );
  }

  if (loadError || !projectInfo) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-6">
        <Card className="max-w-[31.4286rem] w-full text-center bg-surface border border-line rounded-xl shadow-[var(--shadow-card)] p-6">
          <CardContent className="pt-4 space-y-4">
            <div className="w-12 h-12 rounded-full bg-danger-soft flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 text-danger" />
            </div>
            <h3 className="text-xl font-semibold text-ink">Portal Unavailable</h3>
            <p className="text-sm text-ink-muted leading-relaxed">
              {loadError || 'This intake portal link is invalid or the project no longer exists.'}
            </p>
            <Button variant="outline" render={<Link href="/" />}>
              Return to Karyoflow
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page px-4 py-12 flex flex-col items-center">
      {/* Brand Header */}
      <div className="max-w-[45.7143rem] w-full mb-8 text-center">
        <Badge variant="default" className="mb-4 gap-1.5 px-2.5 text-xs font-medium">
          <Sparkles className="w-3.5 h-3.5" /> Karyoflow Client Intake
        </Badge>
        <h1 className="text-2xl font-semibold text-heading mb-2">
          {projectInfo.name}
        </h1>
        {projectInfo.description && (
          <p className="text-sm text-ink-muted mx-auto max-w-[37.1429rem] leading-relaxed">
            {projectInfo.description}
          </p>
        )}
      </div>

      {/* Main Container */}
      <Card className="max-w-[45.7143rem] w-full bg-surface border border-line rounded-xl p-2 sm:p-4 shadow-[var(--shadow-card)]">
        <CardContent className="pt-4">
          {submittedTicket ? (
            /* Success Screen */
            <div className="text-center py-6 space-y-4">
              <div className="w-12 h-12 rounded-full bg-success-soft flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-success" />
              </div>

              <div>
                <h3 className="text-xl font-semibold text-ink mb-2">Request Received!</h3>
                <p className="text-sm text-ink-muted leading-relaxed max-w-[32.8571rem] mx-auto">
                  Thank you, <strong className="font-medium text-ink">{clientName}</strong>. Your ticket has been logged into the project triage queue. Our team has been notified and will review it shortly.
                </p>
              </div>

              <Card className="inline-block px-4 py-3 bg-page border border-line rounded-lg shadow-none text-left">
                <div className="text-xs font-medium text-ink-muted mb-1">
                  Reference Ticket ID
                </div>
                <div className="text-sm text-brand font-mono font-medium">
                  #{submittedTicket._id}
                </div>
              </Card>

              {submittedTicket.trackingToken && (
                <div className="space-y-2">
                  <Button variant="outline" render={<Link href={`/intake/status/${submittedTicket.trackingToken}`} />}>
                    <Radar className="w-4 h-4" /> Track this request
                  </Button>
                  <p className="text-xs text-ink-muted max-w-[30rem] mx-auto break-all">
                    Bookmark this link to check progress any time: {ticketStatusUrl(submittedTicket.trackingToken)}
                  </p>
                </div>
              )}

              <div>
                <Button type="button" onClick={handleReset}>
                  Submit Another Request
                </Button>
              </div>
            </div>
          ) : (
            /* Intake Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              <CardHeader className="px-0 pt-0 pb-4 border-b border-line">
                <CardTitle className="text-base font-semibold text-ink flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-brand" />
                  Submit a Request or Bug Ticket
                </CardTitle>
                <CardDescription>
                  Please provide detailed information so our team can prioritize and triage your request quickly.
                </CardDescription>
              </CardHeader>

              {submitError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              )}

              {/* Client Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-ink">
                    Your Name *
                  </Label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-3" />
                    <Input
                      type="text"
                      required
                      placeholder="Alex Morgan"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-ink">
                    Work Email *
                  </Label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-3" />
                    <Input
                      type="email"
                      required
                      placeholder="alex@company.com"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-ink">
                  Company / Organization (Optional)
                </Label>
                <div className="relative">
                  <Building className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-3" />
                  <Input
                    type="text"
                    placeholder="e.g. Acme Corp"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {/* Category & Priority Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-ink">
                    Request Category
                  </Label>
                  <NativeSelect
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TicketCategory)}
                    className="w-full"
                  >
                    <NativeSelectOption value="feature_request">Feature Request</NativeSelectOption>
                    <NativeSelectOption value="bug_report">Bug Report</NativeSelectOption>
                    <NativeSelectOption value="inquiry">Inquiry / Proposal</NativeSelectOption>
                    <NativeSelectOption value="support">Technical Support</NativeSelectOption>
                  </NativeSelect>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-ink">
                    Urgency / Priority
                  </Label>
                  <NativeSelect
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full"
                  >
                    <NativeSelectOption value="low">Low - Nice to have</NativeSelectOption>
                    <NativeSelectOption value="medium">Medium - Standard</NativeSelectOption>
                    <NativeSelectOption value="high">High - Important</NativeSelectOption>
                    <NativeSelectOption value="urgent">Urgent - Blocker</NativeSelectOption>
                  </NativeSelect>
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-2">
                <Label className="text-sm font-medium text-ink">
                  Subject / Summary *
                </Label>
                <Input
                  type="text"
                  required
                  placeholder="e.g. Inability to export analytics CSV in Safari"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label className="text-sm font-medium text-ink">
                  Detailed Description & Expected Outcome *
                </Label>
                <Textarea
                  required
                  rows={5}
                  placeholder="Please describe what happened, expected behavior, screenshots or steps to reproduce..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {/* Submit Button */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-ink-muted">
                  Powered by <strong className="font-medium">Karyoflow</strong>
                </span>
                <Button type="submit" disabled={submitting} size="lg" className="gap-2">
                  {submitting ? (
                    'Submitting…'
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" /> Submit Request
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
