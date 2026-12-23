"use client";

import dynamic from "next/dynamic";
import { RequireWorkspaceAccess } from "../../src/lib/auth";

const StaffApp = dynamic(() => import("../../src/modules/staff/App"), { ssr: false });

export default function StaffPage() {
  return (
    <RequireWorkspaceAccess workspace="staff">
      <StaffApp />
    </RequireWorkspaceAccess>
  );
}
