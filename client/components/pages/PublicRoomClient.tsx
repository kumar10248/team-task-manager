'use client';

import { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Video, PhoneOff, Copy, Check, Maximize2, Minimize2,
  ShieldCheck, Share2, ArrowLeft, Loader2, User
} from 'lucide-react';
import Link from 'next/link';
import { LogoMark } from '@/components/brand/Logo';

export default function MeetingRoomPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();

  const [inCall, setInCall] = useState(false);
  const [meetingEnded, setMeetingEnded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [loadingOverlayVisible, setLoadingOverlayVisible] = useState(true);
  const [loadingOverlayOpacity, setLoadingOverlayOpacity] = useState(1);

  const containerRef = useRef<HTMLDivElement>(null);
  const loadCountRef = useRef(0);

  // Set default display name from auth user or query parameter
  useEffect(() => {
    const queryName = searchParams?.get('name');
    const resolvedName = queryName || user?.name;
    if (!resolvedName) return;
    const timer = setTimeout(() => {
      setDisplayName(resolvedName);
      setInCall(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [user, searchParams]);

  // Pre-request media device permissions on Karyoflow's origin and smoothly fade out Karyoflow loading overlay
  useEffect(() => {
    if (!inCall || meetingEnded) return;
    let active = true;
    const resetTimer = setTimeout(() => {
      if (active) {
        setLoadingOverlayVisible(true);
        setLoadingOverlayOpacity(1);
      }
    }, 0);

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: true })
        .then((stream) => {
          // Release tracks immediately so the iframe in the background can acquire them cleanly
          stream.getTracks().forEach((track) => track.stop());
          setTimeout(() => {
            if (!active) return;
            setLoadingOverlayOpacity(0);
            setTimeout(() => {
              if (active) setLoadingOverlayVisible(false);
            }, 500);
          }, 1800);
        })
        .catch(() => {
          // Fallback timer if user dismisses or has restricted devices
          setTimeout(() => {
            if (!active) return;
            setLoadingOverlayOpacity(0);
            setTimeout(() => {
              if (active) setLoadingOverlayVisible(false);
            }, 500);
          }, 3000);
        });
    } else {
      setTimeout(() => {
        if (!active) return;
        setLoadingOverlayOpacity(0);
        setTimeout(() => {
          if (active) setLoadingOverlayVisible(false);
        }, 500);
      }, 2500);
    }

    return () => {
      active = false;
      clearTimeout(resetTimer);
    };
  }, [inCall, meetingEnded]);

  // Call duration timer
  useEffect(() => {
    if (!inCall || meetingEnded) return;
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [inCall, meetingEnded]);

  // Detect iframe navigation (e.g. user clicked leave inside MiroTalk)
  const handleIframeLoad = () => {
    loadCountRef.current += 1;
    if (loadCountRef.current === 1) {
      setIframeLoaded(true);
    } else if (loadCountRef.current > 1) {
      // The user clicked "Leave" or MiroTalk navigated to its rating/newcall page!
      // Immediately unmount the iframe and show Karyoflow's clean Meeting Ended summary!
      setInCall(false);
      setMeetingEnded(true);
    }
  };

  const handleRejoin = () => {
    loadCountRef.current = 0;
    setIframeLoaded(false);
    setMeetingEnded(false);
    setLoadingOverlayVisible(true);
    setLoadingOverlayOpacity(1);
    setInCall(true);
  };

  // Format call duration MM:SS or HH:MM:SS
  const formatDuration = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Fullscreen listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleCopyLink = () => {
    const url = typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';
    if (url) {
      navigator.clipboard.writeText(url);
      setCopied(true);
      toast('Meeting invitation link copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleLeaveMeeting = () => {
    setShowLeaveConfirm(false);
    toast('You have left the meeting', 'success');
    setInCall(false);
    setMeetingEnded(true);
  };

  // Construct MiroTalk P2P embedded URL strictly from NEXT_PUBLIC_MIROTALK_URL
  const mirotalkUrl = useMemo(() => {
    if (!id) return '';
    const baseUrl = (process.env.NEXT_PUBLIC_MIROTALK_URL || '').trim().replace(/\/+$/, '');
    if (!baseUrl) return '';
    const cleanRoom = encodeURIComponent(id);
    const participantName = encodeURIComponent(displayName || user?.name || 'Karyoflow Member');
    const participantAvatar = encodeURIComponent(user?.avatar || searchParams?.get('avatar') || '');
    return `${baseUrl}/join?room=${cleanRoom}&name=${participantName}${participantAvatar ? `&avatar=${participantAvatar}` : ''}&notify=0`;
  }, [id, displayName, user, searchParams]);

  // Loading state while checking auth
  if (authLoading && !inCall) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--color-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className="animate-spin" size={32} color="var(--color-primary)" />
      </div>
    );
  }

  // Meeting Ended Summary Screen (shown when user leaves call)
  if (meetingEnded) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--color-bg)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          color: 'var(--color-text)',
        }}
      >
        <Card
          className="block"
          style={{
            width: '100%',
            maxWidth: 480,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 12,
            padding: 32,
            boxShadow: 'var(--shadow-card)',
            textAlign: 'center',
          }}
        >
          {/* Logo Badge */}
          <div
            style={{
              width: 48,
              height: 48,
              margin: '0 auto 16px',
              borderRadius: 12,
              background: 'var(--color-success-bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Check size={24} color="var(--color-success-text)" strokeWidth={2.5} />
          </div>

          <h1
            style={{
              fontSize: 24,
              fontWeight: 600,
              color: 'var(--color-heading)',
              marginBottom: 8,
            }}
          >
            You Left the Meeting
          </h1>
          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 24 }}>
            Thank you for participating in this Karyoflow video session.
          </p>

          {/* Stats Box */}
          <Card
            className="flex-row gap-0 ring-0"
            style={{
              background: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: '16px 24px',
              boxShadow: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              marginBottom: 24,
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-muted)', marginBottom: 4 }}>
                Call Duration
              </div>
              <div style={{ fontSize: 16, fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-text)' }}>
                {formatDuration(callDuration)}
              </div>
            </div>
            <Separator orientation="vertical" className="self-center" style={{ height: 32, background: 'var(--color-border)' }} />
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-muted)', marginBottom: 4 }}>
                Room ID
              </div>
              <div style={{ fontSize: 14, fontFamily: 'monospace', fontWeight: 500, color: 'var(--color-text)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {id}
              </div>
            </div>
          </Card>

          {/* Action buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button
              type="button"
              size="lg"
              onClick={handleRejoin}
              className="w-full gap-2"
            >
              <Video size={16} /> Rejoin Meeting
            </Button>

            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => router.push('/meetings')}
              className="w-full gap-2"
            >
              <ArrowLeft size={16} /> Return to Meetings Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Pre-Meeting Lobby (shown if guest joins and needs to specify their name)
  if (!inCall) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--color-bg)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          color: 'var(--color-text)',
        }}
      >
        <Card
          className="block"
          style={{
            width: '100%',
            maxWidth: 480,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 12,
            padding: 32,
            boxShadow: 'var(--shadow-card)',
            textAlign: 'center',
          }}
        >
          {/* Logo Badge */}
          <LogoMark size={40} className="mx-auto mb-4" />

          <h1
            style={{
              fontSize: 24,
              fontWeight: 600,
              color: 'var(--color-heading)',
              marginBottom: 8,
            }}
          >
            Karyoflow Video Meet
          </h1>
          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 24 }}>
            Direct encrypted P2P audio &amp; video conferencing
          </p>

          {/* Room info chip */}
          <Badge
            variant="neutral"
            className="h-auto font-normal"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 12px',
              borderRadius: 999,
              fontSize: 12,
              marginBottom: 24,
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-success)' }} />
            <span>Room:</span>
            <code style={{ color: 'var(--color-primary)', fontFamily: 'monospace' }}>{id}</code>
          </Badge>

          {/* Name input */}
          <div style={{ textAlign: 'left', marginBottom: 16 }}>
            <Label htmlFor="public-room-display-name" className="mb-2 text-sm font-medium text-ink">
              Your Display Name
            </Label>
            <div style={{ position: 'relative' }}>
              <User size={16} color="var(--color-text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <Input
                id="public-room-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Kumar Devashish"
                className="h-[2.7143rem] pl-9"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && displayName.trim()) {
                    setInCall(true);
                  }
                }}
              />
            </div>
          </div>

          {/* Join Button */}
          <Button
            type="button"
            size="lg"
            onClick={() => {
              if (!displayName.trim()) {
                toast('Please enter your name to enter the meeting', 'error');
                return;
              }
              setInCall(true);
            }}
            className="w-full gap-2"
          >
            <Video size={16} /> Join Meeting Room
          </Button>

          {/* Copy link option */}
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center' }}>
            <Button
              type="button"
              variant="ghost"
              onClick={handleCopyLink}
              className="text-sm text-ink-muted"
            >
              {copied ? <Check size={14} color="var(--color-success)" /> : <Copy size={14} />}
              {copied ? 'Link Copied!' : 'Copy Invitation Link'}
            </Button>
          </div>
        </Card>

        {/* Back Link */}
        <div style={{ marginTop: 24 }}>
          <Link
            href="/meetings"
            className="hover:text-ink"
            style={{
              color: 'var(--color-text-muted)',
              fontSize: 14,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ArrowLeft size={14} /> Back to Meetings Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Active In-Call View (Integrated Video Conference Canvas)
  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        background: 'var(--color-navy)',
        display: 'flex',
        flexDirection: 'column',
        // Above app chrome (sidebar 70, app modals 1000) but below shadcn dialogs/sheets (1100),
        // so the "Leave meeting?" confirmation renders on top of the room instead of behind it.
        zIndex: 1050,
        overflow: 'hidden',
      }}
    >
      {/* Top Header Bar */}
      <header
        className="tf-room-header"
        style={{
          height: 56,
          background: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          zIndex: 10,
        }}
      >
        {/* Left Section: Branding & Room Info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <LogoMark size={28} />
            <span
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: 'var(--color-heading)',
                letterSpacing: '-0.01em',
              }}
            >
              Karyoflow Meet
            </span>
          </div>

          <Separator
            orientation="vertical"
            className="tf-hide-mobile self-center"
            style={{
              height: 16,
              background: 'var(--color-border)',
            }}
          />

          {/* Room Badge */}
          <div
            className="tf-hide-mobile hover:bg-page"
            onClick={handleCopyLink}
            title="Click to copy invitation link"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: '1px solid var(--color-border)',
              padding: '4px 8px',
              borderRadius: 8,
              cursor: 'pointer',
              transition: 'background-color 0.15s',
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Room:</span>
            <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-primary)', fontWeight: 500 }}>
              {id}
            </span>
            {copied ? <Check size={12} color="var(--color-success)" /> : <Copy size={12} color="var(--color-text-muted)" />}
          </div>

          {/* P2P Encrypted Badge */}
          <Badge
            variant="success"
            className="tf-hide-mobile h-auto"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <ShieldCheck size={12} />
            <span>P2P Encrypted</span>
          </Badge>
        </div>

        {/* Center Section: Live Call Timer */}
        <Badge
          variant="neutral"
          className="h-auto"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '4px 12px',
            borderRadius: 999,
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-danger)', animation: 'pulse 2s infinite' }} />
          <span style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-text)' }}>
            {formatDuration(callDuration)}
          </span>
        </Badge>

        {/* Right Section: Actions & Leave Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Copy Link Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyLink}
          >
            {copied ? <Check size={14} color="var(--color-success)" /> : <Share2 size={14} />}
            <span>{copied ? 'Copied!' : 'Share Invite'}</span>
          </Button>

          {/* Fullscreen Toggle */}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </Button>

          {/* Leave Call Button */}
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => setShowLeaveConfirm(true)}
          >
            <PhoneOff size={14} /> Leave Call
          </Button>
        </div>
      </header>

      {/* Main Video Conference Area */}
      <div style={{ flex: 1, position: 'relative', width: '100%', height: 'calc(100vh - 56px)', background: 'var(--color-navy)' }}>
        <style>{`
          @keyframes tfSpinRing {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>

        {/* Karyoflow Branded Loading Overlay (Replaces MiroTalk loading screen & logo) */}
        {loadingOverlayVisible && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--color-navy)',
              zIndex: 30,
              opacity: loadingOverlayOpacity,
              transition: 'opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
              pointerEvents: loadingOverlayOpacity === 0 ? 'none' : 'auto',
            }}
          >
            {/* Spinning Ring with Karyoflow Logo inside */}
            <div
              style={{
                position: 'relative',
                width: 96,
                height: 96,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 24,
              }}
            >
              {/* Outer Circular Orbit Ring */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: '3px solid rgba(255, 255, 255, 0.12)',
                  borderTop: '3px solid #FFFFFF',
                  animation: 'tfSpinRing 1.3s cubic-bezier(0.5, 0.1, 0.5, 0.9) infinite',
                }}
              />

              {/* Karyoflow Center Logo Badge */}
              <LogoMark size={48} className="relative z-[2]" />
            </div>

            {/* Typography */}
            <h2
              style={{
                fontSize: 24,
                fontWeight: 600,
                color: '#FFFFFF',
                marginBottom: 8,
                letterSpacing: '-0.01em',
              }}
            >
              Loading
            </h2>

            <p
              style={{
                fontSize: 14,
                color: 'rgba(255, 255, 255, 0.75)',
                textAlign: 'center',
                maxWidth: 340,
                lineHeight: 1.5,
              }}
            >
              Please allow the camera or microphone access to use this app.
            </p>
          </div>
        )}

        {/* Embedded MiroTalk P2P WebRTC Canvas */}
        {mirotalkUrl ? (
          <iframe
            src={mirotalkUrl}
            title="Karyoflow P2P Video Meeting"
            allow="camera; microphone; speaker-selection; display-capture; fullscreen; clipboard-read; clipboard-write; web-share; autoplay; picture-in-picture"
            onLoad={handleIframeLoad}
            style={{
              width: '100%',
              height: '100%',
              border: 'none',
              display: 'block',
              background: 'var(--color-navy)',
            }}
          />
        ) : (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#FCA5A5', fontSize: 14 }}>
            Video room service URL is not configured (set NEXT_PUBLIC_MIROTALK_URL in environment variables).
          </div>
        )}
      </div>

      {/* Confirm Leave Modal */}
      <ConfirmModal
        isOpen={showLeaveConfirm}
        onClose={() => setShowLeaveConfirm(false)}
        onConfirm={handleLeaveMeeting}
        title="Leave Meeting?"
        message="Are you sure you want to leave this video meeting room? You can rejoin anytime using the room link."
        confirmText="Leave Meeting"
        cancelText="Stay in Meeting"
        variant="danger"
        iconType="alert"
      />
    </div>
  );
}
