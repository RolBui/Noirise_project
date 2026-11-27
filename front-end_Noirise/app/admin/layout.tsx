"use client";

import type { ReactNode } from "react";
import MainLayout from "../../src/components/layout/MainLayout";
import { RequireAuthenticated } from "../../src/lib/auth";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuthenticated>
      <MainLayout>{children}</MainLayout>
    </RequireAuthenticated>
  );
}
