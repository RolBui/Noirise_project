"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { RequireAuthenticated, useAuth } from "../src/lib/auth";
import { accessibleWorkspaces } from "../src/lib/workspaces";

function WorkspaceEntry() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!user) return;
    const workspaces = accessibleWorkspaces(user);
    router.replace(workspaces.length === 1 ? workspaces[0].path : "/workspace");
  }, [router, user]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-sm text-on-surface-variant">
      Đang mở hệ thống phù hợp...
    </div>
  );
}

export default function HomePage() {
  return (
    <RequireAuthenticated>
      <WorkspaceEntry />
    </RequireAuthenticated>
  );
}
