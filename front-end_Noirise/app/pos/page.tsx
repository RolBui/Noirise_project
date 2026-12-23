"use client";

import dynamic from "next/dynamic";
import { RequireWorkspaceAccess } from "../../src/lib/auth";

const PosApp = dynamic(() => import("../../src/modules/pos/App"), { ssr: false });

export default function PosPage() {
  return (
    <RequireWorkspaceAccess workspace="pos">
      <PosApp />
    </RequireWorkspaceAccess>
  );
}
