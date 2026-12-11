'use client';
import { useEffect, useState, useCallback, useRef, ReactElement } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { applyDarkMode, readStoredDarkMode } from '@/lib/theme';
import { authApi, projectsApi, tokenHelpers, ProjectInvitation, ProjectAddPrivacy, UserPreferences } from '@/lib/api';
import { browserTimeZone, zoneChoices, tzShortName } from '@/lib/timezone';
import { useToast } from '@/components/Toast';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import ConfirmModal from '@/components/ConfirmModal';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import {
  User, Lock, Save, Bell, Moon, Smartphone, ShieldCheck, Mail,
  Shield, Users, UserPlus, ShieldAlert, Check, X, Clock, CheckCircle2,
  Camera, Trash2, Loader2, Cloud, AlertTriangle, RefreshCw, Globe
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface ProfileForm {
  name: string;
  email: string;
}

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
}

type SettingsTab = 'profile' | 'privacy' | 'preferences' | 'security' | 'danger';
const VALID_SETTINGS_TABS: SettingsTab[] = ['profile', 'privacy', 'preferences', 'security', 'danger'];
const SETTINGS_TAB_LABELS: Record<SettingsTab, string> = {
  profile: 'Profile',
  privacy: 'Privacy',
  preferences: 'Preferences',
  security: 'Security',
  danger: 'Danger Zone',
};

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
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState<boolean>(false);
  const [deleteStep, setDeleteStep] = useState<'confirm' | 'otp'>('confirm');
  const [deletePassword, setDeletePassword] = useState<string>('');
  const [deleteConsent, setDeleteConsent] = useState<boolean>(false);
  const [deleteOtp, setDeleteOtp] = useState<string>('');
  const [sendingDeleteOtp, setSendingDeleteOtp] = useState<boolean>(false);
  const [deleteCountdown, setDeleteCountdown] = useState<number>(0);
  const [deletingAccount, setDeletingAccount] = useState<boolean>(false);

  useEffect(() => {
    if (deleteCountdown <= 0) return;
    const timer = setInterval(() => {
      setDeleteCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [deleteCountdown]);

  const resetDeleteDialog = () => {
    setShowDeleteAccountModal(false);
    setDeleteStep('confirm');
    setDeletePassword('');
    setDeleteConsent(false);
    setDeleteOtp('');
    setDeleteCountdown(0);
  };

  const [prefs, setPrefs] = useState<UserPreferences>({
    emailNotifs: true,
    pushNotifs: false,
    darkMode: false,
  });
  const [savingPrefKey, setSavingPrefKey] = useState<string | null>(null);
  const [timezonePref, setTimezonePref] = useState<string>('');
  const [browserNotifPermission, setBrowserNotifPermission] = useState<string>('default');

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      queueMicrotask(() => setBrowserNotifPermission(window.Notification.permission));
    }
  }, []);

  useEffect(() => {
    if (user) {
      queueMicrotask(() => {
        setProfile({ name: user.name, email: user.email });
        setPrivacy(user.projectAddPrivacy || 'anyone');
        const fallbackDark = user.preferences?.darkMode === undefined ? (readStoredDarkMode() ?? false) : false;
        setPrefs({
          emailNotifs: user.preferences?.emailNotifs !== false,
          pushNotifs: Boolean(user.preferences?.pushNotifs),
          darkMode: user.preferences?.darkMode !== undefined ? Boolean(user.preferences.darkMode) : fallbackDark,
        });
        setTimezonePref(user.timezone || browserTimeZone());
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
      await runOptimistic({
        snapshot: () => user,
        apply: (prevUser) => {
          if (prevUser) {
            setUser({ ...prevUser, projectAddPrivacy: privacy });
          }
        },
        commit: () => authApi.updateMe({ projectAddPrivacy: privacy }),
        rollback: (prevUser) => {
          if (prevUser) setUser(prevUser);
        },
        onSuccess: (res) => {
          setUser(res.user);
          toast('Project member privacy settings updated successfully!', 'success');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to update privacy settings'), 'error');
        },
      });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleAcceptInvitation = async (invId: string) => {
    await runOptimistic({
      snapshot: () => invitations,
      apply: () => setInvitations((prev) => prev.filter((i) => i._id !== invId)),
      commit: () => projectsApi.acceptInvitation(invId),
      rollback: (prevInvitations) => setInvitations(prevInvitations),
      onSuccess: (res) => {
        toast(res.message || 'Successfully joined project! 🎉', 'success');
        fetchInvitations();
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to accept invitation'), 'error');
      },
    });
  };

  const handleDeclineInvitation = async (invId: string) => {
    await runOptimistic({
      snapshot: () => invitations,
      apply: () => setInvitations((prev) => prev.filter((i) => i._id !== invId)),
      commit: () => projectsApi.declineInvitation(invId),
      rollback: (prevInvitations) => setInvitations(prevInvitations),
      onSuccess: () => {
        toast('Invitation declined', 'success');
        fetchInvitations();
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to decline invitation'), 'error');
      },
    });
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

  const updatePreference = async (key: keyof UserPreferences, nextVal: boolean) => {
    if (key === 'pushNotifs' && nextVal) {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        toast('Browser notifications are not supported in this browser.', 'error');
        return;
      }
      let perm = window.Notification.permission;
      if (perm === 'default') {
        perm = await window.Notification.requestPermission();
        setBrowserNotifPermission(perm);
      }
      if (perm !== 'granted') {
        toast('Browser notification permission is blocked. Allow notifications in browser site settings to enable Push Notifications.', 'error');
        return;
      }
    }

    const previous = { ...prefs };
    const optimistic = { ...prefs, [key]: nextVal };
    setPrefs(optimistic);
    if (key === 'darkMode') {
      applyDarkMode(nextVal, true);
    }

    setSavingPrefKey(key);
    try {
      const res = await authApi.updateMe({ preferences: { [key]: nextVal } });
      if (res.user) {
        setUser({
          ...res.user,
          preferences: {
            ...optimistic,
            ...(res.user.preferences || {}),
          },
        });
      }
      if (key === 'emailNotifs') {
        toast(nextVal ? 'Email notifications enabled' : 'Email notifications muted', 'success');
      } else if (key === 'pushNotifs') {
        toast(nextVal ? 'Browser push notifications enabled' : 'Browser push notifications disabled', 'success');
        if (nextVal && typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
          try {
            new window.Notification('Karyoflow', {
              body: 'Browser push notifications are now active.',
              icon: '/icon-192.png',
            });
          } catch {
            // Ignore browser Notification fallback failure
          }
        }
      } else if (key === 'darkMode') {
        toast(nextVal ? 'Dark mode enabled' : 'Light mode enabled', 'success');
      }
    } catch (err: unknown) {
      setPrefs(previous);
      if (key === 'darkMode') {
        applyDarkMode(previous.darkMode, true);
      }
      toast(err instanceof Error ? err.message : 'Failed to save preference', 'error');
    } finally {
      setSavingPrefKey(null);
    }
  };

  const updateTimezonePreference = async (nextTz: string) => {
    const previous = timezonePref;
    setTimezonePref(nextTz);
    setSavingPrefKey('timezone');
    try {
      const res = await authApi.updateMe({ timezone: nextTz });
      if (res.user) setUser(res.user);
      toast(`Time zone updated to ${nextTz} (${tzShortName(nextTz)})`, 'success');
    } catch (err: unknown) {
      setTimezonePref(previous);
      toast(err instanceof Error ? err.message : 'Failed to update time zone', 'error');
    } finally {
      setSavingPrefKey(null);
    }
  };

  const handleRequestDeleteOtp = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!deletePassword) {
      toast('Please enter your current password', 'error');
      return;
    }
    if (!deleteConsent) {
      toast('Please confirm your consent before deleting your account', 'error');
      return;
    }

    setSendingDeleteOtp(true);
    try {
      const res = await authApi.requestDeleteAccountOtp({ password: deletePassword });
      toast(res.message || 'Verification OTP sent to your email.', 'success');
      setDeleteOtp('');
      setDeleteStep('otp');
      setDeleteCountdown(60);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to send verification OTP', 'error');
    } finally {
      setSendingDeleteOtp(false);
    }
  };

  const handleResendDeleteOtp = async (): Promise<void> => {
    if (deleteCountdown > 0 || sendingDeleteOtp || !deletePassword) return;
    setSendingDeleteOtp(true);
    try {
      const res = await authApi.requestDeleteAccountOtp({ password: deletePassword });
      toast(res.message || 'A new verification OTP has been sent to your email.', 'success');
      setDeleteCountdown(60);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to resend verification OTP', 'error');
    } finally {
      setSendingDeleteOtp(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const cleanCode = deleteOtp.replace(/\D/g, '');
    if (!deleteConsent) {
      toast('Please confirm your consent that your account and data will be deleted permanently', 'error');
      return;
    }
    if (cleanCode.length !== 6) {
      toast('Please enter the 6-digit verification OTP sent to your email', 'error');
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await authApi.deleteAccount({
        password: deletePassword,
        code: cleanCode,
        consent: true,
      });
      toast(res.message || 'Your account has been deleted.', 'success');
      resetDeleteDialog();
      await tokenHelpers.clearSession();
      window.location.href = '/login';
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to delete account', 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const passwordFields: { key: keyof PasswordForm; label: string }[] = [
    { key: 'currentPassword', label: 'Current Password' },
    { key: 'newPassword', label: 'New Password (min 6 chars)' },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)', position: 'relative' }}>
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 48px', overflow: 'auto', position: 'relative', zIndex: 1 }}>
        <div className="animate-fade-in max-w-[55.7143rem]">
          <div className="mb-6">
            <h1 className="tf-page-title">Settings Hub</h1>
            <p className="mt-1 text-sm text-muted-foreground">Account</p>
          </div>

          {/* ── Tabs ── */}
          <div className="mb-8 flex gap-1 overflow-x-auto border-b border-border">
            {VALID_SETTINGS_TABS.map((t) => {
              const active = tab === t;
              const isDangerTab = t === 'danger';
              return (
                <Button
                  key={t}
                  render={<Link href={t === 'profile' ? '/settings' : `/settings?tab=${t}`} />}
                  variant="ghost"
                  className={`-mb-px rounded-none border-0 border-b-2 px-4 text-sm font-medium transition-colors ${
                    active
                      ? isDangerTab
                        ? 'border-danger text-danger-strong hover:bg-transparent hover:text-danger-strong'
                        : 'border-primary text-primary hover:bg-transparent hover:text-primary'
                      : isDangerTab
                      ? 'border-transparent text-danger/80 hover:bg-transparent hover:text-danger-strong'
                      : 'border-transparent text-muted-foreground hover:bg-transparent hover:text-foreground'
                  }`}
                >
                  {isDangerTab && <AlertTriangle className="size-3.5" />}
                  {SETTINGS_TAB_LABELS[t]}
                </Button>
              );
            })}
          </div>

          {/* ══ PROFILE TAB ══ */}
          {tab === 'profile' && (
            <div className="animate-slide-up">
              <Card className="relative mb-6 overflow-hidden border-border bg-surface shadow-[var(--shadow-card)]">
                <CardContent className="relative p-6">
                  <div className="tf-profile-row flex items-start gap-8">
                    <div className="flex flex-col items-center">
                      <div className="relative mb-3">
                        <Avatar
                          className="size-24 border border-border"
                        >
                          {user?.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
                          <AvatarFallback
                            className="bg-brand text-2xl font-semibold text-white"
                          >
                            {user?.name?.[0]?.toUpperCase() ?? 'U'}
                          </AvatarFallback>
                        </Avatar>

                        {uploadingAvatar && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-full bg-surface/85">
                            <Loader2 size={24} color="var(--color-primary)" className="animate-spin" />
                            <span className="text-xs text-ink">Uploading…</span>
                          </div>
                        )}

                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          onClick={handleAvatarSelect}
                          disabled={uploadingAvatar}
                          title="Upload Photo"
                          className="absolute bottom-0 right-0 size-8 rounded-full border border-border bg-surface shadow-[var(--shadow-card)]"
                        >
                          <Camera className="size-3.5 text-muted-foreground" />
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
                            variant="outline"
                            size="sm"
                            className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                            onClick={handleRemoveAvatar}
                            disabled={uploadingAvatar}
                          >
                            <Trash2 className="size-3.5" /> Remove
                          </Button>
                        )}
                      </div>

                      {user?.avatar && user.avatar.includes('cloudinary.com') && (
                        <Badge variant="default" className="mt-2 gap-1">
                          <Cloud className="size-2.5" /> Cloudinary CDN Active
                        </Badge>
                      )}
                    </div>

                    <form onSubmit={saveProfile} className="flex-1 space-y-4">
                      <div className="flex items-center gap-2.5">
                        <User size={18} color="var(--color-primary)" />
                        <h2 className="tf-section-title">Personal Information</h2>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="settings-name" className="text-sm font-medium text-foreground">
                          Full Name
                        </Label>
                        <Input
                          id="settings-name"
                          type="text"
                          value={profile.name}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setProfile({ ...profile, name: e.target.value })}
                          className="h-9"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="settings-email" className="text-sm font-medium text-foreground">
                          Email Address
                        </Label>
                        <Input
                          id="settings-email"
                          type="email"
                          value={profile.email}
                          disabled
                          className="h-9"
                        />
                        <p className="text-xs text-muted-foreground">
                          Your email address is used for login and cannot be changed.
                        </p>
                      </div>

                      <Button
                        type="submit"
                        disabled={saving}
                        size="lg"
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
              <Card className="border-border bg-surface shadow-[var(--shadow-card)]">
                <CardContent className="p-6">
                  <div className="mb-2 flex items-center gap-3">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
                      <Shield size={16} color="var(--color-primary)" />
                    </div>
                    <h2 className="tf-section-title">
                      Project Member Privacy
                    </h2>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Configure who can add you to projects and whether additions require your review and acceptance.
                  </p>

                  <form onSubmit={savePrivacy} className="space-y-6">
                    <RadioGroup
                      name="privacy"
                      value={privacy}
                      onValueChange={(value) => setPrivacy(value as ProjectAddPrivacy)}
                      className="flex flex-col gap-4"
                    >
                      <div
                        onClick={() => setPrivacy('anyone')}
                        className={`flex cursor-pointer items-start gap-4 rounded-lg border p-4 transition-colors ${
                          privacy === 'anyone'
                            ? 'border-primary bg-primary/8'
                            : 'border-border bg-surface hover:bg-page'
                        }`}
                      >
                        <RadioGroupItem value="anyone" aria-label="Anyone can add you directly" className="mt-1 size-4" />
                        <div className="flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <Users size={16} color="var(--color-primary)" />
                            <span className="text-sm font-semibold text-foreground">
                              Anyone can add you directly
                            </span>
                            <Badge variant="neutral">Default</Badge>
                          </div>
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            Any project admin can immediately add you as a project member. You become a member instantly without prior approval.
                          </p>
                        </div>
                      </div>

                      <div
                        onClick={() => setPrivacy('request')}
                        className={`flex cursor-pointer items-start gap-4 rounded-lg border p-4 transition-colors ${
                          privacy === 'request'
                            ? 'border-primary bg-primary/8'
                            : 'border-border bg-surface hover:bg-page'
                        }`}
                      >
                        <RadioGroupItem value="request" aria-label="Require acceptance before being added" className="mt-1 size-4" />
                        <div className="flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <UserPlus size={16} color="var(--color-primary)" />
                            <span className="text-sm font-semibold text-foreground">
                              Request for adding in project member (Requires acceptance)
                            </span>
                            <Badge variant="success">
                              Recommended
                            </Badge>
                          </div>
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            When an admin adds you, an invitation request is sent to you first. You are only added to the project after you review and accept the request.
                          </p>
                        </div>
                      </div>

                      <div
                        onClick={() => setPrivacy('nobody')}
                        className={`flex cursor-pointer items-start gap-4 rounded-lg border p-4 transition-colors ${
                          privacy === 'nobody'
                            ? 'border-danger bg-danger-soft'
                            : 'border-border bg-surface hover:bg-page'
                        }`}
                      >
                        <RadioGroupItem value="nobody" aria-label="Nobody can add you as project member" className="mt-1 size-4 data-checked:border-danger data-checked:bg-danger" />
                        <div className="flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <ShieldAlert size={16} color="var(--color-danger)" />
                            <span className="text-sm font-semibold text-foreground">
                              Nobody can add you as project member
                            </span>
                            <Badge variant="danger">Strict</Badge>
                          </div>
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            Completely blocks everyone from adding you to any project. Admins who try to add you will be notified that your privacy settings do not permit it.
                          </p>
                        </div>
                      </div>
                    </RadioGroup>

                    <Button
                      type="submit"
                      disabled={savingPrivacy}
                      size="lg"
                    >
                      <Save className="size-4" /> {savingPrivacy ? 'Saving Privacy Setting…' : 'Save Privacy Setting'}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="border-border bg-surface shadow-[var(--shadow-card)]">
                <CardContent className="p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
                        <Clock size={16} color="var(--color-primary)" />
                      </div>
                      <h2 className="tf-section-title">
                        Pending Project Invitations
                      </h2>
                    </div>
                    {invitations.length > 0 && (
                      <Badge variant="warning">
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
                      <Empty className="border border-dashed border-border bg-page py-12">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <CheckCircle2 className="size-6 text-primary" />
                          </EmptyMedia>
                          <EmptyTitle className="text-base font-semibold">No Pending Invitations</EmptyTitle>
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
                            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface px-4 py-4"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className="size-3 rounded-full"
                                style={{
                                  background: inv.project?.color || 'var(--color-primary)',
                                }}
                              />
                              <div>
                                <div className="text-sm font-semibold text-foreground">
                                  {inv.project?.name || 'Project'}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <span>
                                    Invited by <span className="font-medium text-foreground">{inv.invitedBy?.name || 'Admin'}</span> as
                                  </span>
                                  <Badge variant="neutral">{inv.role}</Badge>
                                  <span>• {new Date(inv.createdAt).toLocaleDateString('en-IN')}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleAcceptInvitation(inv._id)}
                                className="text-success-strong hover:bg-success-soft hover:text-success-strong"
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
              <Card className="border-border bg-surface shadow-[var(--shadow-card)]">
                <CardContent className="p-6">
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
                      <Bell size={16} color="var(--color-primary)" />
                    </div>
                    <h2 className="tf-section-title">App Preferences</h2>
                  </div>

                  <div className="flex flex-col gap-6">
                    <div className="flex items-center justify-between gap-4 border-b border-border pb-6">
                      <div className="flex items-center gap-4">
                        <Mail size={20} color="var(--color-text-muted)" />
                        <div>
                          <div className="mb-1 text-sm font-medium text-foreground">Email Notifications</div>
                          <div className="text-sm text-muted-foreground">Receive task assignments, mentions, and workspace updates via email.</div>
                        </div>
                      </div>
                      <Switch
                        checked={prefs.emailNotifs}
                        disabled={savingPrefKey === 'emailNotifs'}
                        onCheckedChange={(checked) => void updatePreference('emailNotifs', checked)}
                        aria-label="Email Notifications"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 border-b border-border pb-6">
                      <div className="flex items-center gap-4">
                        <Smartphone size={20} color="var(--color-text-muted)" />
                        <div>
                          <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                            <span>Push Notifications</span>
                            {browserNotifPermission === 'granted' && prefs.pushNotifs && (
                              <Badge variant="success">Active</Badge>
                            )}
                            {browserNotifPermission === 'denied' && (
                              <Badge variant="danger">Blocked in browser</Badge>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">Get instant browser notifications for mentions, assignments, and comments.</div>
                        </div>
                      </div>
                      <Switch
                        checked={prefs.pushNotifs}
                        disabled={savingPrefKey === 'pushNotifs'}
                        onCheckedChange={(checked) => void updatePreference('pushNotifs', checked)}
                        aria-label="Push Notifications"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 border-b border-border pb-6">
                      <div className="flex items-center gap-4">
                        <Moon size={20} color="var(--color-text-muted)" />
                        <div>
                          <div className="mb-1 text-sm font-medium text-foreground">Dark Mode</div>
                          <div className="text-sm text-muted-foreground">Switch between Karyoflow light and dark appearance across your workspace.</div>
                        </div>
                      </div>
                      <Switch
                        checked={prefs.darkMode}
                        disabled={savingPrefKey === 'darkMode'}
                        onCheckedChange={(checked) => void updatePreference('darkMode', checked)}
                        aria-label="Dark Mode"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <Globe size={20} color="var(--color-text-muted)" />
                        <div>
                          <div className="mb-1 text-sm font-medium text-foreground">Time Zone</div>
                          <div className="text-sm text-muted-foreground">Used for due date displays, daily check-ins, and team workload views.</div>
                        </div>
                      </div>
                      <NativeSelect
                        size="sm"
                        value={timezonePref}
                        disabled={savingPrefKey === 'timezone'}
                        onChange={(e) => void updateTimezonePreference(e.target.value)}
                        aria-label="Workspace Time Zone"
                        className="w-60"
                      >
                        {zoneChoices([timezonePref, browserTimeZone()]).map((z) => (
                          <NativeSelectOption key={z} value={z}>
                            {z} ({tzShortName(z)})
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ══ SECURITY TAB ══ */}
          {tab === 'security' && (
            <div className="animate-slide-up">
              <Card className="border-border bg-surface shadow-[var(--shadow-card)]">
                <CardContent className="p-6">
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
                      <ShieldCheck size={16} color="var(--color-primary)" />
                    </div>
                    <h2 className="tf-section-title">Security Settings</h2>
                  </div>

                  <form onSubmit={changePassword} className="max-w-[30rem] space-y-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Regularly updating your password helps keep your account secure. Ensure your new password is at least 6 characters long.
                    </p>

                    {passwordFields.map(({ key, label }) => (
                      <div key={key} className="space-y-2">
                        <Label htmlFor={`security-${key}`} className="text-sm font-medium text-foreground">
                          {label}
                        </Label>
                        <Input
                          id={`security-${key}`}
                          type="password"
                          required
                          value={passwords[key]}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPasswords({ ...passwords, [key]: e.target.value })}
                          placeholder="••••••••"
                          className="h-9"
                        />
                      </div>
                    ))}

                    <Button
                      type="submit"
                      disabled={savingPw}
                      size="lg"
                      className="mt-2"
                    >
                      <Lock className="size-4" /> {savingPw ? 'Updating Password…' : 'Update Password'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ══ DANGER ZONE TAB ══ */}
          {tab === 'danger' && (
            <div className="animate-slide-up">
              <Card className="border-danger/35 bg-danger-soft/20 shadow-[var(--shadow-card)]">
                <CardContent className="p-6">
                  <div className="mb-5 flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-danger-soft text-danger-strong">
                      <AlertTriangle className="size-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-danger-strong">Danger Zone</h2>
                      <p className="text-xs text-muted-foreground">Irreversible account actions</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-danger/25 bg-surface p-4">
                    <div className="space-y-1">
                      <div className="text-sm font-medium text-foreground">Delete Account</div>
                      <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
                        {user?.isSuperAdmin
                          ? 'Super Admin accounts cannot be deleted from Settings.'
                          : 'Permanently delete your Karyoflow account, profile, attendance logs, check-ins, kudos, subscriptions, and workspace access. Requires your password, explicit consent, and email OTP verification.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={Boolean(user?.isSuperAdmin)}
                      onClick={() => {
                        setDeleteStep('confirm');
                        setDeletePassword('');
                        setDeleteConsent(false);
                        setDeleteOtp('');
                        setDeleteCountdown(0);
                        setShowDeleteAccountModal(true);
                      }}
                    >
                      <Trash2 className="size-4" /> Delete Account
                    </Button>
                  </div>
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

      <Dialog
        open={showDeleteAccountModal}
        onOpenChange={(open) => {
          if (!open && !deletingAccount && !sendingDeleteOtp) {
            resetDeleteDialog();
          }
        }}
      >
        <DialogContent className="sm:max-w-[32.8571rem]">
          {deleteStep === 'confirm' ? (
            <form onSubmit={handleRequestDeleteOtp}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-danger-strong">
                  <AlertTriangle className="size-5" />
                  Delete Account Permanently
                </DialogTitle>
                <DialogDescription>
                  Verify your identity to delete <strong className="text-foreground">{user?.email}</strong>. We will email a 6-digit OTP to complete deletion.
                </DialogDescription>
              </DialogHeader>

              <Alert className="mt-4 border-danger/30 bg-danger-soft/30 text-danger-strong">
                <AlertTriangle className="size-4" />
                <AlertDescription className="text-xs leading-relaxed text-danger-strong">
                  Your account, profile, attendance logs, check-ins, kudos, subscriptions, and workspace access will be deleted permanently.
                </AlertDescription>
              </Alert>

              <div className="my-4 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="delete-account-password" className="text-sm font-medium text-foreground">
                    Current Password
                  </Label>
                  <Input
                    id="delete-account-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={deletePassword}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDeletePassword(e.target.value)}
                  />
                </div>

                <label
                  htmlFor="delete-account-consent"
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-muted/30 p-3"
                >
                  <Checkbox
                    id="delete-account-consent"
                    checked={deleteConsent}
                    onCheckedChange={(checked) => setDeleteConsent(Boolean(checked))}
                    className="mt-0.5"
                  />
                  <span className="text-xs leading-relaxed text-foreground">
                    I understand and consent that my account and all of its associated data will be deleted permanently.
                  </span>
                </label>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={sendingDeleteOtp}
                  onClick={resetDeleteDialog}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={sendingDeleteOtp || !deletePassword || !deleteConsent}
                >
                  {sendingDeleteOtp ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Sending OTP…</span>
                    </>
                  ) : (
                    'Send Verification OTP'
                  )}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <form onSubmit={handleDeleteAccount}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-danger-strong">
                  <AlertTriangle className="size-5" />
                  Enter Verification OTP
                </DialogTitle>
                <DialogDescription>
                  Enter the 6-digit OTP sent to <strong className="text-foreground">{user?.email}</strong> to permanently delete your account and data.
                </DialogDescription>
              </DialogHeader>

              <Alert className="mt-4 border-border bg-[var(--color-primary-soft)] text-ink-muted">
                <Mail className="size-4 text-brand" />
                <AlertDescription className="text-xs leading-relaxed text-ink-muted">
                  Check your inbox and spam folder for the deletion OTP. It expires in 15 minutes.
                </AlertDescription>
              </Alert>

              <div className="my-5 space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="delete-account-otp" className="text-sm font-medium text-foreground">
                    6-Digit OTP
                  </Label>
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    disabled={deletingAccount || sendingDeleteOtp}
                    onClick={() => {
                      setDeleteStep('confirm');
                      setDeleteOtp('');
                    }}
                    className="h-auto p-0 text-xs"
                  >
                    Back
                  </Button>
                </div>

                <div className="flex justify-center">
                  <InputOTP
                    id="delete-account-otp"
                    maxLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={deleteOtp}
                    onChange={(val) => setDeleteOtp(val.replace(/\D/g, '').slice(0, 6))}
                  >
                    <InputOTPGroup>
                      {[0, 1, 2, 3, 4, 5].map((index) => (
                        <InputOTPSlot key={index} index={index} className="h-11 w-11 text-base font-semibold" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    onClick={handleResendDeleteOtp}
                    disabled={deleteCountdown > 0 || sendingDeleteOtp || deletingAccount}
                    className="h-auto gap-1 p-0 text-xs text-brand disabled:text-ink-muted"
                  >
                    <RefreshCw className={`size-3 ${sendingDeleteOtp ? 'animate-spin' : ''}`} />
                    {deleteCountdown > 0
                      ? `Resend OTP in ${deleteCountdown}s`
                      : sendingDeleteOtp
                      ? 'Resending…'
                      : 'Resend OTP'}
                  </Button>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deletingAccount}
                  onClick={resetDeleteDialog}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={deletingAccount || deleteOtp.length !== 6 || !deleteConsent}
                >
                  {deletingAccount ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Deleting Account…</span>
                    </>
                  ) : (
                    'Verify OTP & Delete Account'
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
