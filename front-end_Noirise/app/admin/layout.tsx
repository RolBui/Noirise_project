"use client";

import type { ReactNode } from "react";
import MainLayout from "../../src/components/layout/MainLayout";
import { RequireWorkspaceAccess } from "../../src/lib/auth";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequireWorkspaceAccess workspace="admin">
      <MainLayout>{children}</MainLayout>
    </RequireWorkspaceAccess>
  );
}
