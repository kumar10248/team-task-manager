'use client';
import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { authApi, subscriptionApi, tokenHelpers, fetchClientIp, User, Subscription, SignupResponse } from './api';
import type { ServerSessionPayload } from './serverApi';

interface AuthContextValue {
  user: User | null;
  subscription: Subscription | null;
  isCoveredByAdmin: boolean;
  coveringAdminName: string | null;
  ownedProjectsCount: number;
  isImpersonating: boolean;
  impersonator: { _id: string; name: string; email: string } | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  signup: (name: string, email: string, password: string) => Promise<SignupResponse>;
  verifySignupOtp: (email: string, code: string) => Promise<User>;
  logout: (redirectTo?: string) => void;
  exitImpersonation: () => Promise<void>;
  setUser: (user: User) => void;
  setSubscription: (sub: Subscription | null) => void;
  refreshSubscription: () => Promise<Subscription | null>;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialSession = null,
}: {
  children: ReactNode;
  initialSession?: ServerSessionPayload | null;
}) {
  const [user, setUser]                             = useState<User | null>(initialSession?.user || null);
  const [subscription, setSubscription]             = useState<Subscription | null>(initialSession?.subscription || null);
  const [isCoveredByAdmin, setIsCoveredByAdmin]     = useState<boolean>(Boolean(initialSession?.isCoveredByAdmin));
  const [coveringAdminName, setCoveringAdminName]   = useState<string | null>(initialSession?.coveringAdminName || null);
  const [ownedProjectsCount, setOwnedProjectsCount] = useState<number>(initialSession?.ownedProjectsCount || 0);
  const [isImpersonating, setIsImpersonating]       = useState<boolean>(Boolean(initialSession?.isImpersonating));
  const [impersonator, setImpersonator]             = useState<{ _id: string; name: string; email: string } | null>(initialSession?.impersonator || null);
  const [loading, setLoading]                       = useState<boolean>(!initialSession);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const d = await authApi.getMe();
      if (d.success && d.user) {
        setUser((prev) => {
          if (
            prev &&
            prev._id === d.user._id &&
            prev.accessScope === d.user.accessScope &&
            prev.pageAccessOverride === d.user.pageAccessOverride &&
            JSON.stringify(prev.allowedPages || []) === JSON.stringify(d.user.allowedPages || []) &&
            prev.isActive === d.user.isActive &&
            prev.isSuperAdmin === d.user.isSuperAdmin &&
            prev.isClockedIn === d.user.isClockedIn
          ) {
            return prev;
          }
          return d.user;
        });
        setIsImpersonating(Boolean(d.isImpersonating));
        setImpersonator(d.impersonator || null);
        if (d.subscription) {
          setSubscription(d.subscription);
          setIsCoveredByAdmin(Boolean(d.isCoveredByAdmin));
          setCoveringAdminName(d.coveringAdminName || null);
          setOwnedProjectsCount(d.ownedProjectsCount || 0);
        }
        return d.user;
      }
    } catch {
      // ignore transient network errors
    }
    return null;
  }, []);

  const refreshSubscription = useCallback(async (): Promise<Subscription | null> => {
    try {
      const res = await subscriptionApi.get();
      if (res.success) {
        setSubscription(res.subscription);
        setIsCoveredByAdmin(Boolean(res.isCoveredByAdmin));
        setCoveringAdminName(res.coveringAdminName || null);
        setOwnedProjectsCount(res.ownedProjectsCount || 0);
        return res.subscription;
      }
    } catch {
      // ignore background refresh errors
    }
    return null;
  }, []);

  useEffect(() => {
    let isMounted = true;
    void fetchClientIp();
    (async () => {
      try {
        const d = await authApi.getMe();
        if (!isMounted) return;
        setUser(d.user);
        setIsImpersonating(Boolean(d.isImpersonating));
        setImpersonator(d.impersonator || null);

        if (d.user?.isSuperAdmin) {
          setSubscription(null);
          setIsCoveredByAdmin(false);
          setCoveringAdminName(null);
          setOwnedProjectsCount(0);
        } else if (d.subscription) {
          setSubscription(d.subscription);
          setIsCoveredByAdmin(Boolean(d.isCoveredByAdmin));
          setCoveringAdminName(d.coveringAdminName || null);
          setOwnedProjectsCount(d.ownedProjectsCount || 0);
        } else {
          const sub = await refreshSubscription();
          if (isMounted && sub) {
            setSubscription(sub);
          }
        }
      } catch {
        if (!isMounted) return;
        tokenHelpers.clear();
        setUser(null);
        setSubscription(null);
        setIsCoveredByAdmin(false);
        setCoveringAdminName(null);
        setIsImpersonating(false);
        setImpersonator(null);
      } finally {
        if (isMounted) setLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [refreshSubscription]);

  const login = async (email: string, password: string): Promise<User> => {
    const d = await authApi.login({ email, password });
    await tokenHelpers.setSession(d.token);
    setUser(d.user);
    if (!d.user?.isSuperAdmin) {
      refreshSubscription();
    }
    return d.user;
  };

  const signup = async (name: string, email: string, password: string): Promise<SignupResponse> => {
    const d = await authApi.signup({ name, email, password });
    if (d.token && d.user && !d.requiresVerification) {
      await tokenHelpers.setSession(d.token);
      setUser(d.user);
      refreshSubscription();
    }
    return d;
  };

  const verifySignupOtp = async (email: string, code: string): Promise<User> => {
    const d = await authApi.verifySignupOtp({ email, code });
    await tokenHelpers.setSession(d.token);
    setUser(d.user);
    if (!d.user?.isSuperAdmin) {
      refreshSubscription();
    }
    return d.user;
  };

  const logout = async (redirectTo = '/login'): Promise<void> => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors on logout
    } finally {
      await tokenHelpers.clearSession();
      setUser(null);
      setSubscription(null);
      setIsCoveredByAdmin(false);
      setCoveringAdminName(null);
      setIsImpersonating(false);
      setImpersonator(null);
      const target = typeof redirectTo === 'string' ? redirectTo : '/login';
      window.location.href = target;
    }
  };

  const exitImpersonation = async (): Promise<void> => {
    const res = await authApi.stopImpersonation();
    if (res.success && res.token) {
      await tokenHelpers.setSession(res.token);
      setUser(res.user);
      setIsImpersonating(false);
      setImpersonator(null);
      window.location.href = '/admin';
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      subscription,
      isCoveredByAdmin,
      coveringAdminName,
      ownedProjectsCount,
      isImpersonating,
      impersonator,
      loading,
      login,
      signup,
      verifySignupOtp,
      logout,
      exitImpersonation,
      setUser,
      setSubscription,
      refreshSubscription,
      refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}