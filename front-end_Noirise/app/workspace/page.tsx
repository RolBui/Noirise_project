"use client";

import { RequireAuthenticated } from "../../src/lib/auth";
import { WorkspaceSelector } from "../../src/screens/WorkspaceSelector";

export default function WorkspacePage() {
  return (
    <RequireAuthenticated>
      <WorkspaceSelector />
    </RequireAuthenticated>
  );
}
