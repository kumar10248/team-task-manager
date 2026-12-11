'use client';

import { useCallback, useEffect, useState } from 'react';
import { kudosApi } from '@/lib/api';
import type { Kudos, KudosTargetType } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/Toast';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';

/** Loads kudos for one task (incl. its comments) or one doc, with add/remove helpers. */
export function useKudos(projectId: string, scope: { task?: string; doc?: string }) {
  const [kudos, setKudos] = useState<Kudos[]>([]);
  const { task, doc } = scope;

  useEffect(() => {
    if (!projectId || (!task && !doc)) return;
    let cancelled = false;
    const req = task ? kudosApi.listForTask(projectId, task) : kudosApi.listForDoc(projectId, doc as string);
    req.then((res) => { if (!cancelled) setKudos(res.kudos || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, [projectId, task, doc]);

  const add = useCallback((items: Kudos[]) => setKudos((prev) => [...prev, ...items]), []);
  const remove = useCallback((ids: string[]) => setKudos((prev) => prev.filter((k) => !ids.includes(k._id))), []);
  return { kudos, add, remove };
}

interface KudosButtonProps {
  projectId: string;
  targetType: KudosTargetType;
  targetId: string;
  commentId?: string;
  /** Kudos already given on this exact target. */
  kudos: Kudos[];
  currentUserId: string;
  /** People who did the work (the current user is filtered out). */
  recipientIds: string[];
  onAdded: (items: Kudos[]) => void;
  onRemoved: (ids: string[]) => void;
  size?: 'xs' | 'sm';
  label?: string;
}

export default function KudosButton({
  projectId,
  targetType,
  targetId,
  commentId,
  kudos,
  currentUserId,
  recipientIds,
  onAdded,
  onRemoved,
  size = 'xs',
  label = 'Kudos',
}: KudosButtonProps) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const mine = kudos.filter((k) => k.from?._id === currentUserId);
  const canGive = recipientIds.some((id) => id !== currentUserId);
  const names = [...new Set(kudos.map((k) => k.from?.name).filter(Boolean))];
  const tooltip = kudos.length
    ? `Kudos from ${names.join(', ')}${kudos.find((k) => k.message) ? ` — “${kudos.find((k) => k.message)?.message}”` : ''}`
    : 'Thank them for this work';

  if (!canGive && kudos.length === 0) return null;

  const give = async () => {
    const trimmedMessage = message.trim() || undefined;
    const targets = [...new Set(recipientIds.filter((id) => id !== currentUserId))];
    const now = new Date().toISOString();
    const tempItems: Kudos[] = targets.map((recipientId, index) => ({
      _id: `optimistic-kudos-${Date.now()}-${index}`,
      from: { _id: currentUserId, name: 'You' },
      to: { _id: recipientId, name: '' },
      project: projectId,
      targetType,
      commentId: commentId || null,
      targetTitle: '',
      message: trimmedMessage,
      createdAt: now,
    }));
    const tempIds = tempItems.map((item) => item._id);

    setBusy(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevOpen: open, prevMessage: message }),
        apply: () => {
          onAdded(tempItems);
          setOpen(false);
          setMessage('');
        },
        commit: () => kudosApi.give(projectId, { targetType, targetId, commentId, message: trimmedMessage }),
        rollback: (snap) => {
          onRemoved(tempIds);
          setOpen(snap.prevOpen);
          setMessage(snap.prevMessage);
        },
        onSuccess: (res) => {
          onRemoved(tempIds);
          onAdded(res.kudos || []);
          toast('Kudos sent 👏', 'success');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Could not send kudos'), 'error');
        },
      });
    } finally {
      setBusy(false);
    }
  };

  const takeBack = async () => {
    setBusy(true);
    try {
      await runOptimistic({
        snapshot: () => [...mine],
        apply: (removed) => {
          onRemoved(removed.map((k) => k._id));
        },
        commit: () => Promise.all(mine.map((k) => kudosApi.remove(projectId, k._id))),
        rollback: (removed) => {
          onAdded(removed);
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Could not remove kudos'), 'error');
        },
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <Button
        type="button"
        variant={mine.length ? 'secondary' : 'outline'}
        size={size}
        disabled={busy || (!canGive && !mine.length)}
        title={mine.length ? `${tooltip} · click to take yours back` : tooltip}
        onClick={() => (mine.length ? void takeBack() : setOpen((v) => !v))}
        aria-pressed={mine.length > 0}
      >
        👏 {kudos.length > 0 ? kudos.length : label}
      </Button>
      {open && !mine.length && (
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <Input
            autoFocus
            value={message}
            maxLength={280}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); void give(); }
              if (e.key === 'Escape') setOpen(false);
            }}
            placeholder="Say why (optional)"
            className="h-7 w-48 text-xs"
          />
          <Button type="button" size={size} disabled={busy} onClick={() => void give()}>
            Send
          </Button>
        </span>
      )}
    </span>
  );
}
