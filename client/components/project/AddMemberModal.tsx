'use client';

import Modal from '@/components/Model';
import { useToast } from '@/components/Toast';
import { MemberCandidate } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Ban, Check, Clock, Mail, Search, Users, X } from 'lucide-react';
import { FieldLabel, ROLES } from './projectShared';

interface AddMemberModalProps {
  candidateDropdownRef: React.RefObject<HTMLDivElement | null>;
  memberSearchQuery: string;
  setMemberSearchQuery: (v: string) => void;
  setDebouncedSearchQuery: (v: string) => void;
  memberForm: { email: string; role: 'admin' | 'member' };
  setMemberForm: (v: { email: string; role: 'admin' | 'member' }) => void;
  selectedCandidate: MemberCandidate | null;
  setSelectedCandidate: (c: MemberCandidate | null) => void;
  memberCandidates: MemberCandidate[];
  setMemberCandidates: (list: MemberCandidate[]) => void;
  candidateDropdownOpen: boolean;
  setCandidateDropdownOpen: (open: boolean) => void;
  isSearchingCandidates: boolean;
  loadingCandidates: boolean;
  debouncedSearchQuery: string;
  activeMatchedCandidate: MemberCandidate | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

export default function AddMemberModal({
  candidateDropdownRef,
  memberSearchQuery,
  setMemberSearchQuery,
  setDebouncedSearchQuery,
  memberForm,
  setMemberForm,
  selectedCandidate,
  setSelectedCandidate,
  memberCandidates,
  setMemberCandidates,
  candidateDropdownOpen,
  setCandidateDropdownOpen,
  isSearchingCandidates,
  loadingCandidates,
  debouncedSearchQuery,
  activeMatchedCandidate,
  saving,
  onClose,
  onSubmit,
}: AddMemberModalProps) {
  const toast = useToast();

  return (
    <Modal title="Add Member to Project" onClose={onClose} width={480}>
      <form onSubmit={onSubmit}>
        <div style={{ marginBottom: 16, position: 'relative' }} ref={candidateDropdownRef}>
          <FieldLabel>Member Email or Name</FieldLabel>
          <div style={{ position: 'relative' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--color-text-muted)',
                pointerEvents: 'none',
              }}
            />
            <Input
              type="email"
              required
              autoComplete="off"
              placeholder="Type name or email to search members..."
              value={memberSearchQuery}
              onFocus={() => {
                if (memberSearchQuery.trim() && memberCandidates.length > 0) {
                  setCandidateDropdownOpen(true);
                }
              }}
              onChange={(e) => {
                const val = e.target.value;
                setMemberSearchQuery(val);
                setMemberForm({ ...memberForm, email: val });
                if (selectedCandidate && selectedCandidate.email.toLowerCase() !== val.trim().toLowerCase()) {
                  setSelectedCandidate(null);
                }
              }}
              style={{
                paddingLeft: 36,
                paddingRight: memberSearchQuery ? 36 : 12,
                borderColor: activeMatchedCandidate?.projectAddPrivacy === 'nobody' ? 'var(--color-danger)' : undefined,
              }}
            />
            {memberSearchQuery && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Clear search"
                onClick={() => {
                  setMemberSearchQuery('');
                  setDebouncedSearchQuery('');
                  setMemberForm({ ...memberForm, email: '' });
                  setSelectedCandidate(null);
                  setMemberCandidates([]);
                  setCandidateDropdownOpen(false);
                }}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
              >
                <X size={14} />
              </Button>
            )}
          </div>

          {/* Dropdown Menu - only visible when user has typed text */}
          {candidateDropdownOpen && memberSearchQuery.trim().length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                right: 0,
                zIndex: 200,
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 12,
                boxShadow: 'var(--shadow-popover)',
                maxHeight: 250,
                overflowY: 'auto',
                padding: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {(isSearchingCandidates || loadingCandidates) ? (
                <div style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--color-text-muted)', fontSize: 12 }}>
                  <Clock size={12} className="animate-spin" />
                  <span>Searching team members…</span>
                </div>
              ) : memberCandidates.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 12 }}>
                  No members found matching &ldquo;<strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{debouncedSearchQuery || memberSearchQuery}</strong>&rdquo;
                </div>
              ) : (
                memberCandidates.map((c) => {
                  const isNobody = c.projectAddPrivacy === 'nobody';
                  const isRequest = c.projectAddPrivacy === 'request';
                  const isMember = c.isAlreadyMember;
                  const isPending = c.isPendingInvitation;
                  const isDisabled = isNobody || isMember || isPending;

                  return (
                    <div
                      key={c._id}
                      onClick={() => {
                        if (isNobody) {
                          toast(`${c.name}'s privacy settings do not allow anyone to add them to projects.`, 'error');
                          return;
                        }
                        if (isMember) {
                          toast(`${c.name} is already a member of this project.`, 'error');
                          return;
                        }
                        if (isPending) {
                          toast(`An invitation request is already pending for ${c.name}.`, 'error');
                          return;
                        }
                        setMemberForm({ ...memberForm, email: c.email });
                        setMemberSearchQuery(c.email);
                        setSelectedCandidate(c);
                        setCandidateDropdownOpen(false);
                      }}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        cursor: isDisabled ? 'not-allowed' : 'pointer',
                        opacity: isDisabled ? (isNobody ? 1 : 0.6) : 1,
                        background: isNobody
                          ? 'var(--color-danger-bg)'
                          : 'transparent',
                        border: '1px solid transparent',
                        transition: 'background-color 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        if (!isDisabled) {
                          e.currentTarget.style.background = 'var(--color-bg)';
                        } else if (isNobody) {
                          e.currentTarget.style.background = 'var(--color-danger-bg)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isDisabled) {
                          e.currentTarget.style.background = 'transparent';
                        } else if (isNobody) {
                          e.currentTarget.style.background = 'var(--color-danger-bg)';
                        }
                      }}
                      title={
                        isNobody
                          ? `${c.name} does not allow project additions (Privacy: Nobody)`
                          : isMember
                          ? `${c.name} is already in this project`
                          : isPending
                          ? `Invitation pending for ${c.name}`
                          : `Add ${c.name} (${c.email})`
                      }
                    >
                      {/* User Avatar & Info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <Avatar className="size-8 after:hidden">
                          {c.avatar && <AvatarImage src={c.avatar} alt={c.name} />}
                          <AvatarFallback
                            className="text-xs font-semibold"
                            style={{
                              background: isNobody
                                ? 'var(--color-surface)'
                                : 'var(--color-primary)',
                              color: isNobody ? 'var(--color-danger-text)' : '#fff',
                            }}
                          >
                            {c.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: 14,
                              fontWeight: 500,
                              color: isNobody ? 'var(--color-danger-text)' : 'var(--color-text)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {c.name}
                          </span>
                          <span
                            style={{
                              fontSize: 12,
                              color: isNobody ? 'var(--color-danger-text)' : 'var(--color-text-muted)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {c.email}
                          </span>
                        </div>
                      </div>

                      {/* Privacy / Membership Badge */}
                      <div style={{ flexShrink: 0 }}>
                        {isMember ? (
                          <Badge variant="outline" className="badge badge-neutral border-0" style={{ cursor: 'not-allowed' }}>
                            Already Member
                          </Badge>
                        ) : isPending ? (
                          <Badge variant="outline" className="badge badge-warning border-0" style={{ cursor: 'not-allowed' }}>
                            Invite Pending
                          </Badge>
                        ) : isNobody ? (
                          <Badge variant="outline" className="badge badge-danger border-0" style={{ cursor: 'not-allowed' }}>
                            <Ban size={12} /> Blocked (Nobody)
                          </Badge>
                        ) : isRequest ? (
                          <Badge variant="outline" className="badge badge-warning border-0">
                            <Mail size={12} /> Requires Request
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="badge badge-success border-0">
                            <Check size={12} /> Direct Add
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Selected User Feedback / Callout Banner */}
          {activeMatchedCandidate && (
            <div style={{ marginTop: 8 }}>
              {activeMatchedCandidate.projectAddPrivacy === 'nobody' ? (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-danger-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--color-danger-text)',
                    fontSize: 12,
                    lineHeight: 1.4,
                  }}
                >
                  <Ban size={16} color="var(--color-danger)" style={{ flexShrink: 0 }} />
                  <div>
                    <strong style={{ fontWeight: 600 }}>Cannot be added:</strong> {activeMatchedCandidate.name}&apos;s privacy preference is set to <strong>Nobody</strong>. They do not allow anyone to add them to projects.
                  </div>
                </div>
              ) : activeMatchedCandidate.isAlreadyMember ? (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-neutral-soft)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--color-neutral-text)',
                    fontSize: 12,
                  }}
                >
                  <Users size={16} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
                  <div>
                    {activeMatchedCandidate.name} is already a member of this project.
                  </div>
                </div>
              ) : activeMatchedCandidate.isPendingInvitation ? (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-warning-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--color-warning-text)',
                    fontSize: 12,
                  }}
                >
                  <Mail size={16} color="var(--color-warning)" style={{ flexShrink: 0 }} />
                  <div>
                    An invitation request is already pending for {activeMatchedCandidate.name}.
                  </div>
                </div>
              ) : activeMatchedCandidate.projectAddPrivacy === 'request' ? (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-warning-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--color-warning-text)',
                    fontSize: 12,
                    lineHeight: 1.4,
                  }}
                >
                  <Mail size={16} color="var(--color-warning)" style={{ flexShrink: 0 }} />
                  <div>
                    <strong style={{ fontWeight: 600 }}>Invitation Required:</strong> {activeMatchedCandidate.name} requires approval. Submitting will send an invitation request to their notifications.
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-success-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--color-success-text)',
                    fontSize: 12,
                  }}
                >
                  <Check size={16} color="var(--color-success)" style={{ flexShrink: 0 }} />
                  <div>
                    <strong style={{ fontWeight: 600 }}>Direct Addition:</strong> {activeMatchedCandidate.name} will be added directly to this project.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 24 }}>
          <FieldLabel>Role</FieldLabel>
          <NativeSelect className="w-full" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value as 'admin' | 'member' })}>
            {ROLES.map((r) => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
          </NativeSelect>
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
            disabled={
              saving ||
              !memberForm.email.trim() ||
              activeMatchedCandidate?.projectAddPrivacy === 'nobody' ||
              activeMatchedCandidate?.isAlreadyMember ||
              activeMatchedCandidate?.isPendingInvitation
            }
          >
            {saving
              ? 'Processing…'
              : activeMatchedCandidate?.projectAddPrivacy === 'nobody'
              ? 'Cannot Add (Blocked by Privacy)'
              : activeMatchedCandidate?.isAlreadyMember
              ? 'Already a Member'
              : activeMatchedCandidate?.isPendingInvitation
              ? 'Invitation Already Sent'
              : activeMatchedCandidate?.projectAddPrivacy === 'request'
              ? 'Send Invitation Request ✉️'
              : 'Add Member Directly'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
