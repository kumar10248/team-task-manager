'use client';
import { useEffect, useState, useCallback, useRef, ReactElement } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { authApi, projectsApi, ProjectInvitation, ProjectAddPrivacy } from '@/lib/api';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import ConfirmModal from '@/components/ConfirmModal';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import {
  User, Lock, Save, Bell, Moon, Smartphone, ShieldCheck, Mail,
  Shield, Users, UserPlus, ShieldAlert, Check, X, Clock, CheckCircle2,
  Camera, Trash2, Loader2, Cloud
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';

interface ProfileForm {
  name: string;
  email: string;
}

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
}

type SettingsTab = 'profile' | 'privacy' | 'preferences' | 'security';
const VALID_SETTINGS_TABS: SettingsTab[] = ['profile', 'privacy', 'preferences', 'security'];

export default function SettingsClient({ initialTab = 'profile' }: { initialTab?: SettingsTab }): ReactElement {
  const { user, loading: authLoading, setUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const rawTab = searchParams?.get('tab') as SettingsTab | null;
  const tab: SettingsTab = rawTab && VALID_SETTINGS_TABS.includes(rawTab) ? rawTab : initialTab;
  const [profile, setProfile] = useState<ProfileForm>({ name: '', email: '' });
  const [privacy, setPrivacy] = useState<ProjectAddPrivacy>('anyone');
  const [savingPrivacy, setSavingPrivacy] = useState<boolean>(false);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [loadingInvites, setLoadingInvites] = useState<boolean>(false);
  const [passwords, setPasswords] = useState<PasswordForm>({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState<boolean>(false);
  const [savingPw, setSavingPw] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false);
  const [showRemoveAvatarConfirm, setShowRemoveAvatarConfirm] = useState<boolean>(false);

  const [prefs, setPrefs] = useState({
    emailNotifs: true,
    pushNotifs: false,
    weeklyReport: true,
    darkMode: true,
  });

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (user) {
      queueMicrotask(() => {
        setProfile({ name: user.name, email: user.email });
        setPrivacy(user.projectAddPrivacy || 'anyone');
      });
    }
  }, [user]);

  const fetchInvitations = useCallback(() => {
    setLoadingInvites(true);
    projectsApi
      .getInvitations()
      .then((res) => {
        if (res.success) setInvitations(res.invitations);
      })
      .catch(console.error)
      .finally(() => setLoadingInvites(false));
  }, []);

  useEffect(() => {
    let active = true;
    if (user && tab === 'privacy') {
      const timer = setTimeout(() => {
        if (!active) return;
        setLoadingInvites(true);
        projectsApi
          .getInvitations()
          .then((res) => {
            if (active && res.success) setInvitations(res.invitations);
          })
          .catch(console.error)
          .finally(() => {
            if (active) setLoadingInvites(false);
          });
      }, 0);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
    return () => {
      active = false;
    };
  }, [user, tab]);

  const handleAvatarSelect = () => {
    fileInputRef.current?.click();
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast('Please select an image file (PNG, JPG, WebP, etc.)', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast('Image file size must be less than 5MB', 'error');
      return;
    }

    setUploadingAvatar(true);
    const reader = new FileReader();

    reader.onload = async () => {
      try {
        const base64Data = reader.result as string;
        const res = await authApi.uploadAvatar(base64Data);
        if (res.success) {
          setUser(res.user);
          toast(res.isCloudinary ? '☁️ Avatar uploaded to Cloudinary!' : 'Avatar updated successfully', 'success');
        }
      } catch (err: unknown) {
        toast(err instanceof Error ? err.message : 'Failed to upload avatar', 'error');
      } finally {
        setUploadingAvatar(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    reader.onerror = () => {
      toast('Failed to read image file', 'error');
      setUploadingAvatar(false);
    };

    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setShowRemoveAvatarConfirm(true);
  };

  const confirmRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      const res = await authApi.deleteAvatar();
      if (res.success) {
        setUser(res.user);
        toast('Avatar removed successfully', 'success');
        setShowRemoveAvatarConfirm(false);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to remove avatar', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const saveProfile = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const d = await authApi.updateMe({ name: profile.name });
      setUser(d.user);
      toast('Profile updated successfully', 'success');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'An error occurred', 'error');
    } finally {
      setSaving(false);
    }
  };

  const savePrivacy = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setSavingPrivacy(true);
    try {
      const res = await authApi.updateMe({ projectAddPrivacy: privacy });
      setUser(res.user);
      toast('Project member privacy settings updated successfully!', 'success');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update privacy settings', 'error');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleAcceptInvitation = async (invId: string) => {
    try {
      const res = await projectsApi.acceptInvitation(invId);
      toast(res.message || 'Successfully joined project! 🎉', 'success');
      setInvitations((prev) => prev.filter((i) => i._id !== invId));
      fetchInvitations();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to accept invitation', 'error');
    }
  };

  const handleDeclineInvitation = async (invId: string) => {
    try {
      await projectsApi.declineInvitation(invId);
      toast('Invitation declined', 'success');
      setInvitations((prev) => prev.filter((i) => i._id !== invId));
      fetchInvitations();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to decline invitation', 'error');
    }
  };

  const changePassword = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (passwords.newPassword.length < 6) {
      toast('New password must be at least 6 characters', 'error');
      return;
    }
    setSavingPw(true);
    try {
      await authApi.changePassword(passwords);
      toast('Password changed successfully', 'success');
      setPasswords({ currentPassword: '', newPassword: '' });
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'An error occurred', 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const passwordFields: { key: keyof PasswordForm; label: string }[] = [
    { key: 'currentPassword', label: 'Current Password' },
    { key: 'newPassword', label: 'New Password (min 6 chars)' },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)', position: 'relative' }}>
      <Sidebar />
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflow: 'auto', position: 'relative', zIndex: 1 }}>
        <div
          className="pointer-events-none absolute right-0 top-0 -z-10 size-[50vw] blur-[80px]"
          style={{ background: 'radial-gradient(circle, rgba(192, 132, 252, 0.04) 0%, transparent 60%)' }}
        />

        <div className="animate-fade-in max-w-[780px]">
          <div className="mb-10">
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-purple-400">Account</p>
            <h1 className="font-display text-4xl font-normal tracking-tight text-foreground">Settings Hub</h1>
          </div>

          {/* ── Tabs ── */}
          <div className="mb-10 flex gap-2 overflow-x-auto border-b border-white/5 pb-px">
            {VALID_SETTINGS_TABS.map((t) => {
              const active = tab === t;
              return (
                <Button
                  key={t}
                  render={<Link href={t === 'profile' ? '/settings' : `/settings?tab=${t}`} />}
                  variant="ghost"
                  className={`rounded-none border-b-2 px-6 py-3 text-sm font-medium uppercase tracking-wider transition-colors ${
                    active
                      ? 'border-primary text-primary hover:bg-transparent hover:text-primary'
                      : 'border-transparent text-muted-foreground hover:bg-white/5 hover:text-foreground'
                  }`}
                >
                  {t}
                </Button>
              );
            })}
          </div>

          {/* ══ PROFILE TAB ══ */}
          {tab === 'profile' && (
            <div className="animate-slide-up">
              <Card className="relative mb-6 overflow-hidden border-border/80 bg-card/60 backdrop-blur-xl">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-28"
                  style={{ background: 'linear-gradient(180deg, rgba(129, 140, 248, 0.1) 0%, transparent 100%)' }}
                />
                <CardContent className="relative z-10 p-8">
                  <div className="tf-profile-row">
                    <div className="flex flex-col items-center">
                      <div className="relative mb-3.5">
                        <Avatar
                          className="size-[104px] border-3 border-indigo-400/35 shadow-[0_0_35px_rgba(129,140,248,0.35)]"
                        >
                          {user?.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
                          <AvatarFallback
                            className="text-4xl font-semibold text-white"
                            style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                          >
                            {user?.name?.[0]?.toUpperCase() ?? 'U'}
                          </AvatarFallback>
                        </Avatar>

                        {uploadingAvatar && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-full bg-black/75 backdrop-blur-sm">
                            <Loader2 size={24} color="#818cf8" className="animate-spin" />
                            <span className="text-[10px] text-white">Uploading…</span>
                          </div>
                        )}

                        <Button
                          type="button"
                          size="icon-sm"
                          onClick={handleAvatarSelect}
                          disabled={uploadingAvatar}
                          title="Upload Photo"
                          className="absolute bottom-0 right-0 size-8 rounded-full border-2 border-background shadow-md"
                          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                        >
                          <Camera className="size-3.5 text-white" />
                        </Button>
                      </div>

                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*"
                        onChange={handleAvatarChange}
                        className="hidden"
                      />

                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAvatarSelect}
                          disabled={uploadingAvatar}
                        >
                          <Camera className="size-3.5" />
                          {uploadingAvatar ? 'Uploading…' : user?.avatar ? 'Change' : 'Upload Avatar'}
                        </Button>

                        {user?.avatar && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={handleRemoveAvatar}
                            disabled={uploadingAvatar}
                          >
                            <Trash2 className="size-3.5" /> Remove
                          </Button>
                        )}
                      </div>

                      {user?.avatar && user.avatar.includes('cloudinary.com') && (
                        <Badge variant="outline" className="mt-2.5 gap-1 border-sky-400/25 bg-sky-400/10 text-[10px] text-sky-400">
                          <Cloud className="size-2.5" /> Cloudinary CDN Active
                        </Badge>
                      )}
                    </div>

                    <form onSubmit={saveProfile} className="flex-1 space-y-6">
                      <div className="flex items-center gap-2.5">
                        <User size={18} color="var(--accent-primary)" />
                        <h2 className="font-display text-2xl font-normal text-foreground">Personal Information</h2>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="settings-name" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Full Name
                        </Label>
                        <Input
                          id="settings-name"
                          type="text"
                          value={profile.name}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setProfile({ ...profile, name: e.target.value })}
                          className="h-11 bg-white/[0.02] px-4 text-[15px]"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="settings-email" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Email Address
                        </Label>
                        <Input
                          id="settings-email"
                          type="email"
                          value={profile.email}
                          disabled
                          className="h-11 px-4 text-[15px]"
                        />
                        <p className="text-xs text-muted-foreground">
                          Your email address is used for login and cannot be changed.
                        </p>
                      </div>

                      <Button
                        type="submit"
                        disabled={saving}
                        size="lg"
                        className="px-6"
                        style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                      >
                        <Save className="size-4" /> {saving ? 'Saving Changes…' : 'Save Changes'}
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ══ PRIVACY TAB ══ */}
          {tab === 'privacy' && (
            <div className="animate-slide-up space-y-8">
              <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
                <CardContent className="p-8">
                  <div className="mb-2 flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-400/15">
                      <Shield size={18} color="var(--accent-primary)" />
                    </div>
                    <h2 className="font-display text-2xl font-normal text-foreground">
                      Project Member Privacy
                    </h2>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Configure who can add you to projects and whether additions require your review and acceptance.
                  </p>

                  <form onSubmit={savePrivacy} className="space-y-7">
                    <RadioGroup
                      name="privacy"
                      value={privacy}
                      onValueChange={(value) => setPrivacy(value as ProjectAddPrivacy)}
                      className="flex flex-col gap-4"
                    >
                      <div
                        onClick={() => setPrivacy('anyone')}
                        className={`flex cursor-pointer items-start gap-4 rounded-xl border p-4.5 transition-all ${
                          privacy === 'anyone'
                            ? 'border-primary bg-indigo-400/10'
                            : 'border-white/5 bg-white/[0.02] hover:border-white/15'
                        }`}
                      >
                        <RadioGroupItem value="anyone" aria-label="Anyone can add you directly" className="mt-1 size-4.5" />
                        <div className="flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2.5">
                            <Users size={16} color="var(--accent-primary)" />
                            <span className="text-[15px] font-semibold text-foreground">
                              Anyone can add you directly
                            </span>
                            <Badge variant="secondary" className="text-[11px]">Default</Badge>
                          </div>
                          <p className="text-[13px] leading-relaxed text-muted-foreground">
                            Any project admin can immediately add you as a project member. You become a member instantly without prior approval.
                          </p>
                        </div>
                      </div>

                      <div
                        onClick={() => setPrivacy('request')}
                        className={`flex cursor-pointer items-start gap-4 rounded-xl border p-4.5 transition-all ${
                          privacy === 'request'
                            ? 'border-primary bg-indigo-400/10'
                            : 'border-white/5 bg-white/[0.02] hover:border-white/15'
                        }`}
                      >
                        <RadioGroupItem value="request" aria-label="Require acceptance before being added" className="mt-1 size-4.5" />
                        <div className="flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2.5">
                            <UserPlus size={16} color="var(--accent-primary)" />
                            <span className="text-[15px] font-semibold text-foreground">
                              Request for adding in project member (Requires acceptance)
                            </span>
                            <Badge variant="outline" className="border-emerald-400/25 bg-emerald-400/10 text-[11px] text-emerald-400">
                              Recommended
                            </Badge>
                          </div>
                          <p className="text-[13px] leading-relaxed text-muted-foreground">
                            When an admin adds you, an invitation request is sent to you first. You are only added to the project after you review and accept the request.
                          </p>
                        </div>
                      </div>

                      <div
                        onClick={() => setPrivacy('nobody')}
                        className={`flex cursor-pointer items-start gap-4 rounded-xl border p-4.5 transition-all ${
                          privacy === 'nobody'
                            ? 'border-red-400 bg-red-400/10'
                            : 'border-white/5 bg-white/[0.02] hover:border-white/15'
                        }`}
                      >
                        <RadioGroupItem value="nobody" aria-label="Nobody can add you as project member" className="mt-1 size-4.5 data-checked:border-red-400 data-checked:bg-red-400 dark:data-checked:bg-red-400" />
                        <div className="flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2.5">
                            <ShieldAlert size={16} color="#f87171" />
                            <span className="text-[15px] font-semibold text-foreground">
                              Nobody can add you as project member
                            </span>
                            <Badge variant="destructive" className="text-[11px]">Strict</Badge>
                          </div>
                          <p className="text-[13px] leading-relaxed text-muted-foreground">
                            Completely blocks everyone from adding you to any project. Admins who try to add you will be notified that your privacy settings do not permit it.
                          </p>
                        </div>
                      </div>
                    </RadioGroup>

                    <Button
                      type="submit"
                      disabled={savingPrivacy}
                      size="lg"
                      className="px-6"
                      style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                    >
                      <Save className="size-4" /> {savingPrivacy ? 'Saving Privacy Setting…' : 'Save Privacy Setting'}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
                <CardContent className="p-8">
                  <div className="mb-5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-9 items-center justify-center rounded-xl border border-white/5 bg-white/[0.03]">
                        <Clock size={18} color="var(--accent-secondary)" />
                      </div>
                      <h2 className="font-display text-2xl font-normal text-foreground">
                        Pending Project Invitations
                      </h2>
                    </div>
                    {invitations.length > 0 && (
                      <Badge variant="outline" className="border-indigo-400/30 bg-indigo-400/15 font-semibold text-indigo-300">
                        {invitations.length} Pending
                      </Badge>
                    )}
                  </div>

                  <SmoothFilterContainer filterKey={`privacy|${invitations.length}`} loading={loadingInvites}>
                    {loadingInvites ? (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        Loading invitations…
                      </div>
                    ) : invitations.length === 0 ? (
                      <Empty className="border border-dashed border-border bg-white/[0.01] py-10">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <CheckCircle2 className="size-6 text-primary" />
                          </EmptyMedia>
                          <EmptyTitle className="font-display text-lg">No Pending Invitations</EmptyTitle>
                          <EmptyDescription>
                            When a team admin requests to add you to their project, invitations will appear here for you to accept or decline.
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {invitations.map((inv) => (
                          <div
                            key={inv._id}
                            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/5 bg-white/[0.02] px-5 py-4"
                          >
                            <div className="flex items-center gap-3.5">
                              <div
                                className="size-3 rounded-full"
                                style={{
                                  background: inv.project?.color || 'var(--accent-primary)',
                                  boxShadow: `0 0 10px ${inv.project?.color || 'var(--accent-primary)'}`,
                                }}
                              />
                              <div>
                                <div className="text-[15px] font-semibold text-foreground">
                                  {inv.project?.name || 'Project'}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <span>
                                    Invited by <span className="font-medium text-foreground">{inv.invitedBy?.name || 'Admin'}</span> as
                                  </span>
                                  <Badge variant="secondary" className="text-[10px]">{inv.role}</Badge>
                                  <span>• {new Date(inv.createdAt).toLocaleDateString('en-IN')}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2.5">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleAcceptInvitation(inv._id)}
                                className="border border-emerald-400/30 bg-emerald-400/15 text-emerald-400 hover:bg-emerald-400/25"
                              >
                                <Check className="size-3.5" /> Accept &amp; Join
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleDeclineInvitation(inv._id)}
                              >
                                <X className="size-3.5" /> Decline
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </SmoothFilterContainer>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ══ PREFERENCES TAB ══ */}
          {tab === 'preferences' && (
            <div className="animate-slide-up">
              <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
                <CardContent className="p-8">
                  <div className="mb-8 flex items-center gap-2.5">
                    <div className="flex size-9 items-center justify-center rounded-xl border border-white/5 bg-white/[0.03]">
                      <Bell size={18} color="var(--accent-secondary)" />
                    </div>
                    <h2 className="font-display text-2xl font-normal text-foreground">App Preferences</h2>
                  </div>

                  <div className="flex flex-col gap-6">
                    <div className="flex items-center justify-between border-b border-white/5 pb-6">
                      <div className="flex items-center gap-4">
                        <Mail size={20} color="var(--text-muted)" />
                        <div>
                          <div className="mb-1 text-[15px] font-medium text-foreground">Email Notifications</div>
                          <div className="text-[13px] text-muted-foreground">Receive task assignments and updates via email.</div>
                        </div>
                      </div>
                      <Switch
                        checked={prefs.emailNotifs}
                        onCheckedChange={(checked) => setPrefs({ ...prefs, emailNotifs: checked })}
                        aria-label="Email Notifications"
                      />
                    </div>

                    <div className="flex items-center justify-between border-b border-white/5 pb-6">
                      <div className="flex items-center gap-4">
                        <Smartphone size={20} color="var(--text-muted)" />
                        <div>
                          <div className="mb-1 text-[15px] font-medium text-foreground">Push Notifications</div>
                          <div className="text-[13px] text-muted-foreground">Get notified instantly in your browser.</div>
                        </div>
                      </div>
                      <Switch
                        checked={prefs.pushNotifs}
                        onCheckedChange={(checked) => setPrefs({ ...prefs, pushNotifs: checked })}
                        aria-label="Push Notifications"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <Moon size={20} color="var(--text-muted)" />
                        <div>
                          <div className="mb-1 text-[15px] font-medium text-foreground">Dark Mode</div>
                          <div className="text-[13px] text-muted-foreground">Enable the immersive glassmorphic dark theme.</div>
                        </div>
                      </div>
                      <Switch
                        checked={prefs.darkMode}
                        onCheckedChange={() => {
                          toast('Dark mode is permanently locked in for this aesthetic!', 'success');
                          setPrefs({ ...prefs, darkMode: true });
                        }}
                        aria-label="Dark Mode"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ══ SECURITY TAB ══ */}
          {tab === 'security' && (
            <div className="animate-slide-up">
              <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
                <CardContent className="p-8">
                  <div className="mb-8 flex items-center gap-2.5">
                    <div className="flex size-9 items-center justify-center rounded-xl border border-white/5 bg-white/[0.03]">
                      <ShieldCheck size={18} color="#f87171" />
                    </div>
                    <h2 className="font-display text-2xl font-normal text-foreground">Security Settings</h2>
                  </div>

                  <form onSubmit={changePassword} className="max-w-[420px] space-y-6">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Regularly updating your password helps keep your account secure. Ensure your new password is at least 6 characters long.
                    </p>

                    {passwordFields.map(({ key, label }) => (
                      <div key={key} className="space-y-2">
                        <Label htmlFor={`security-${key}`} className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          {label}
                        </Label>
                        <Input
                          id={`security-${key}`}
                          type="password"
                          required
                          value={passwords[key]}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPasswords({ ...passwords, [key]: e.target.value })}
                          placeholder="••••••••"
                          className="h-11 bg-white/[0.02] px-4 text-[15px]"
                        />
                      </div>
                    ))}

                    <Button
                      type="submit"
                      disabled={savingPw}
                      size="lg"
                      className="mt-2 px-6"
                      style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                    >
                      <Lock className="size-4" /> {savingPw ? 'Updating Password…' : 'Update Password'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      <ConfirmModal
        isOpen={showRemoveAvatarConfirm}
        title="Remove Profile Avatar"
        confirmText="Remove Avatar"
        variant="danger"
        iconType="trash"
        isLoading={uploadingAvatar}
        onClose={() => setShowRemoveAvatarConfirm(false)}
        onConfirm={confirmRemoveAvatar}
        message={
          <>
            Are you sure you want to remove your custom profile avatar? Your display initials will be shown across the workspace instead.
          </>
        }
      />
    </div>
  );
}
