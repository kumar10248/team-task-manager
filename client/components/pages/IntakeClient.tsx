'use client';
import { useEffect, useState, FormEvent } from 'react';
import { useParams } from 'next/navigation';
import { intakeApi } from '@/lib/api';
import type { TicketCategory, TicketPriority } from '@/lib/api';
import {
  Inbox, Send, CheckCircle2, AlertCircle,
  Sparkles, Building, Mail, User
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
  const [submittedTicket, setSubmittedTicket] = useState<{ _id: string; title: string } | null>(null);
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
      <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground">
        <div className="text-center space-y-4">
          <Spinner className="w-8 h-8 mx-auto text-indigo-400" />
          <p className="text-sm">Connecting to client portal…</p>
        </div>
      </div>
    );
  }

  if (loadError || !projectInfo) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-[440px] w-full text-center bg-card/60 border-border/70 p-6">
          <CardContent className="pt-4 space-y-4">
            <div className="w-13 h-13 rounded-full bg-red-500/10 border border-red-500/25 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 text-red-400" />
            </div>
            <h3 className="font-serif text-2xl text-foreground">Portal Unavailable</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {loadError || 'This intake portal link is invalid or the project no longer exists.'}
            </p>
            <Button variant="ghost" render={<Link href="/" />}>
              Return to TaskForge
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-5 py-12 flex flex-col items-center">
      {/* Brand Header */}
      <div className="max-w-[640px] w-full mb-8 text-center">
        <Badge variant="outline" className="mb-4 gap-1.5 border-indigo-400/30 bg-indigo-500/10 text-indigo-300 px-3 py-1">
          <Sparkles className="w-3.5 h-3.5" /> TaskForge Client Intake
        </Badge>
        <h1 className="font-serif text-3xl text-foreground mb-2.5 tracking-tight">
          {projectInfo.name}
        </h1>
        {projectInfo.description && (
          <p className="text-sm text-muted-foreground mx-auto max-w-[520px] leading-relaxed">
            {projectInfo.description}
          </p>
        )}
      </div>

      {/* Main Container */}
      <Card className="max-w-[640px] w-full bg-card/70 border-border/70 p-2 sm:p-4 shadow-2xl">
        <CardContent className="pt-4">
          {submittedTicket ? (
            /* Success Screen */
            <div className="text-center py-6 space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>

              <div>
                <h3 className="font-serif text-2xl text-foreground mb-2">Request Received!</h3>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-[460px] mx-auto">
                  Thank you, <strong className="text-foreground">{clientName}</strong>. Your ticket has been logged into the project triage queue. Our team has been notified and will review it shortly.
                </p>
              </div>

              <Card className="inline-block px-4 py-3 bg-muted/40 border-border/60 text-left">
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1">
                  Reference Ticket ID
                </div>
                <div className="text-xs text-indigo-300 font-mono font-semibold">
                  #{submittedTicket._id}
                </div>
              </Card>

              <div>
                <Button type="button" onClick={handleReset}>
                  Submit Another Request
                </Button>
              </div>
            </div>
          ) : (
            /* Intake Form */
            <form onSubmit={handleSubmit} className="space-y-5">
              <CardHeader className="px-0 pt-0 pb-4 border-b border-border/60">
                <CardTitle className="font-serif text-xl flex items-center gap-2">
                  <Inbox className="w-5 h-5 text-indigo-400" />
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
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                    Your Name *
                  </Label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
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
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                    Work Email *
                  </Label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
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
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Company / Organization (Optional)
                </Label>
                <div className="relative">
                  <Building className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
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
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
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
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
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
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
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
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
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
                <span className="text-xs text-muted-foreground">
                  Powered by <strong>TaskForge CRM</strong>
                </span>
                <Button type="submit" disabled={submitting} className="gap-2 px-6">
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
