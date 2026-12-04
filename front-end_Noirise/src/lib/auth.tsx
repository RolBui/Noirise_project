"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, authApi, subscribeToUnauthorized, type AuthUser } from "./api";
import { canAccessWorkspace, type WorkspaceId } from "./workspaces";

interface AuthContextValue {
  user: AuthUser | null;
  isCheckingSession: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const response = await authApi.me();
      setUser(response.user);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        return;
      }
      setUser(null);
    }
  }, []);

  useEffect(() => subscribeToUnauthorized(() => setUser(null)), []);

  useEffect(() => {
    let isMounted = true;
    authApi
      .me()
      .then((response) => {
        if (isMounted) {
          setUser(response.user);
        }
      })
      .catch(() => {
        if (isMounted) {
          setUser(null);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsCheckingSession(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await authApi.login(email, password);
    setUser(response.user);
    return response.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isCheckingSession,
      login,
      logout,
      refreshSession,
    }),
    [user, isCheckingSession, login, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}

export function RequireAuthenticated({ children }: { children: ReactNode }) {
  const { user, isCheckingSession } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isCheckingSession && !user) {
      const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [isCheckingSession, pathname, router, user]);

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center font-sans text-on-surface">
        <div className="flex items-center gap-3 text-sm text-on-surface-variant">
          <div className="h-5 w-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          Đang kiểm tra phiên đăng nhập...
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return children;
}

export function RequirePermission({
  permission,
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const { user, isCheckingSession } = useAuth();
  const router = useRouter();
  const allowed = user?.role === "admin" || user?.permissions?.includes(permission) === true;

  useEffect(() => {
    if (!isCheckingSession && user && !allowed) {
      router.replace("/");
    }
  }, [allowed, isCheckingSession, router, user]);

  if (isCheckingSession || !user || !allowed) {
    return null;
  }

  return children;
}

export function RequireWorkspaceAccess({
  workspace,
  children,
}: {
  workspace: WorkspaceId;
  children: ReactNode;
}) {
  const { user, isCheckingSession } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const allowed = canAccessWorkspace(user, workspace);

  useEffect(() => {
    if (isCheckingSession) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
      return;
    }
    if (!allowed) {
      router.replace("/workspace");
    }
  }, [allowed, isCheckingSession, pathname, router, user]);

  if (isCheckingSession || !user || !allowed) return null;
  return children;
}
