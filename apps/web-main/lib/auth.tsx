'use client';

import * as React from 'react';

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  avatar: string;
  credits: number;
  orgCredits: number | null;
  plan: string;
  isAdmin: boolean;
  adminRole: string | null;
  adminPermissions: string[];
  createdAt: string;
  orgId: string | null;
  orgRole: string | null;
  orgName: string | null;
  orgStatus: string | null;
  isManagedMember: boolean;
  referralEnabled: boolean;
};

export type Session = { user: SessionUser | null; clientIp?: string };

type AuthContextValue = {
  user: SessionUser | null;
  authed: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
};

const AuthContext = React.createContext<AuthContextValue>({
  user: null,
  authed: false,
  loading: false,
  refresh: async () => {},
});

/**
 * Session provider.
 *
 * The server component passes the already-resolved session so the first paint
 * matches the server-rendered markup (the original does the same through its
 * `initialAuthed` prop on AuthProvider). Subsequent client refreshes hit the
 * local `/api/auth/session` route.
 */
export function AuthProvider({
  initialUser = null,
  children,
}: {
  initialUser?: SessionUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = React.useState<SessionUser | null>(initialUser);
  const [loading, setLoading] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      const data: Session = await res.json();
      setUser(data.user ?? null);
    } catch {
      /* keep the previous value */
    } finally {
      setLoading(false);
    }
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({ user, authed: !!user, loading, refresh }),
    [user, loading, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return React.useContext(AuthContext);
}
