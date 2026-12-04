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
        <div style={{ marginBottom: 20, position: 'relative' }} ref={candidateDropdownRef}>
          <FieldLabel>Member Email or Name</FieldLabel>
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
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
                borderColor: activeMatchedCandidate?.projectAddPrivacy === 'nobody' ? '#ef4444' : undefined,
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
                background: '#121318',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: 12,
                boxShadow: '0 12px 36px rgba(0,0,0,0.7)',
                maxHeight: 250,
                overflowY: 'auto',
                padding: 6,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {(isSearchingCandidates || loadingCandidates) ? (
                <div style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 12 }}>
                  <Clock size={13} className="animate-spin" />
                  <span>Searching team members…</span>
                </div>
              ) : memberCandidates.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                  No members found matching &ldquo;<strong style={{ color: 'var(--text-primary)' }}>{debouncedSearchQuery || memberSearchQuery}</strong>&rdquo;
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
                        gap: 10,
                        cursor: isDisabled ? 'not-allowed' : 'pointer',
                        opacity: isDisabled ? (isNobody ? 0.75 : 0.45) : 1,
                        background: isNobody
                          ? 'rgba(239, 68, 68, 0.05)'
                          : 'transparent',
                        border: isNobody
                          ? '1px dashed rgba(239, 68, 68, 0.35)'
                          : '1px solid transparent',
                        transition: 'all 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        if (!isDisabled) {
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                        } else if (isNobody) {
                          e.currentTarget.style.background = 'rgba(239, 68, 68, 0.12)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isDisabled) {
                          e.currentTarget.style.background = 'transparent';
                        } else if (isNobody) {
                          e.currentTarget.style.background = 'rgba(239, 68, 68, 0.05)';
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Avatar className="size-8 after:hidden">
                          {c.avatar && <AvatarImage src={c.avatar} alt={c.name} />}
                          <AvatarFallback
                            className="text-[13px] font-semibold"
                            style={{
                              background: isNobody
                                ? 'rgba(239, 68, 68, 0.2)'
                                : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                              color: isNobody ? '#f87171' : '#fff',
                            }}
                          >
                            {c.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 500,
                              color: isNobody ? '#fca5a5' : 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {c.name}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              color: isNobody ? '#f87171' : 'var(--text-secondary)',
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
                          <Badge
                            variant="outline"
                            className="border-transparent font-normal"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 10,
                              color: 'var(--text-muted)',
                              background: 'rgba(255,255,255,0.06)',
                              padding: '2px 8px',
                              borderRadius: 12,
                              cursor: 'not-allowed',
                            }}
                          >
                            Already Member
                          </Badge>
                        ) : isPending ? (
                          <Badge
                            variant="outline"
                            className="border-transparent font-normal"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 10,
                              color: '#facc15',
                              background: 'rgba(234, 179, 8, 0.15)',
                              padding: '2px 8px',
                              borderRadius: 12,
                              cursor: 'not-allowed',
                            }}
                          >
                            Invite Pending
                          </Badge>
                        ) : isNobody ? (
                          <Badge
                            variant="outline"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 10,
                              fontWeight: 600,
                              color: '#f87171',
                              background: 'rgba(239, 68, 68, 0.2)',
                              border: '1px solid rgba(239, 68, 68, 0.4)',
                              padding: '2px 8px',
                              borderRadius: 12,
                              cursor: 'not-allowed',
                            }}
                          >
                            <Ban size={11} color="#f87171" /> Blocked (Nobody)
                          </Badge>
                        ) : isRequest ? (
                          <Badge
                            variant="outline"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 10,
                              fontWeight: 500,
                              color: '#fb923c',
                              background: 'rgba(249, 115, 22, 0.15)',
                              border: '1px solid rgba(249, 115, 22, 0.3)',
                              padding: '2px 8px',
                              borderRadius: 12,
                            }}
                          >
                            <Mail size={11} color="#fb923c" /> Requires Request
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 10,
                              fontWeight: 500,
                              color: '#34d399',
                              background: 'rgba(16, 185, 129, 0.15)',
                              border: '1px solid rgba(16, 185, 129, 0.3)',
                              padding: '2px 8px',
                              borderRadius: 12,
                            }}
                          >
                            <Check size={11} color="#34d399" /> Direct Add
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
            <div style={{ marginTop: 10 }}>
              {activeMatchedCandidate.projectAddPrivacy === 'nobody' ? (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: '#f87171',
                    fontSize: 12,
                    lineHeight: 1.4,
                  }}
                >
                  <Ban size={18} color="#ef4444" style={{ flexShrink: 0 }} />
                  <div>
                    <strong style={{ color: '#fca5a5' }}>Cannot be added:</strong> {activeMatchedCandidate.name}&apos;s privacy preference is set to <strong>Nobody</strong>. They do not allow anyone to add them to projects.
                  </div>
                </div>
              ) : activeMatchedCandidate.isAlreadyMember ? (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: 'var(--text-secondary)',
                    fontSize: 12,
                  }}
                >
                  <Users size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                  <div>
                    {activeMatchedCandidate.name} is already a member of this project.
                  </div>
                </div>
              ) : activeMatchedCandidate.isPendingInvitation ? (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'rgba(234, 179, 8, 0.1)',
                    border: '1px solid rgba(234, 179, 8, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: '#facc15',
                    fontSize: 12,
                  }}
                >
                  <Mail size={16} color="#facc15" style={{ flexShrink: 0 }} />
                  <div>
                    An invitation request is already pending for {activeMatchedCandidate.name}.
                  </div>
                </div>
              ) : activeMatchedCandidate.projectAddPrivacy === 'request' ? (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'rgba(249, 115, 22, 0.1)',
                    border: '1px solid rgba(249, 115, 22, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: '#fb923c',
                    fontSize: 12,
                    lineHeight: 1.4,
                  }}
                >
                  <Mail size={16} color="#fb923c" style={{ flexShrink: 0 }} />
                  <div>
                    <strong>Invitation Required:</strong> {activeMatchedCandidate.name} requires approval. Submitting will send an invitation request to their notifications.
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: '#34d399',
                    fontSize: 12,
                  }}
                >
                  <Check size={16} color="#34d399" style={{ flexShrink: 0 }} />
                  <div>
                    <strong>Direct Addition:</strong> {activeMatchedCandidate.name} will be added directly to this project.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 32 }}>
          <FieldLabel>Role</FieldLabel>
          <NativeSelect className="w-full" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value as 'admin' | 'member' })}>
            {ROLES.map((r) => <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>)}
          </NativeSelect>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onClose}
            className="px-5"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            className="px-6"
            disabled={
              saving ||
              !memberForm.email.trim() ||
              activeMatchedCandidate?.projectAddPrivacy === 'nobody' ||
              activeMatchedCandidate?.isAlreadyMember ||
              activeMatchedCandidate?.isPendingInvitation
            }
            style={{
              cursor:
                activeMatchedCandidate?.projectAddPrivacy === 'nobody' ||
                activeMatchedCandidate?.isAlreadyMember ||
                activeMatchedCandidate?.isPendingInvitation
                  ? 'not-allowed'
                  : 'pointer',
              background:
                activeMatchedCandidate?.projectAddPrivacy === 'nobody'
                  ? 'rgba(239, 68, 68, 0.2)'
                  : activeMatchedCandidate?.projectAddPrivacy === 'request'
                  ? 'linear-gradient(135deg, #f97316, #ea580c)'
                  : undefined,
              border:
                activeMatchedCandidate?.projectAddPrivacy === 'nobody'
                  ? '1px solid rgba(239, 68, 68, 0.4)'
                  : undefined,
              color:
                activeMatchedCandidate?.projectAddPrivacy === 'nobody'
                  ? '#f87171'
                  : undefined,
            }}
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
