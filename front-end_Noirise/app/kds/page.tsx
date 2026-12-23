"use client";

import dynamic from "next/dynamic";
import { RequireWorkspaceAccess } from "../../src/lib/auth";

const KitchenApp = dynamic(() => import("../../src/modules/kitchen/App"), { ssr: false });

export default function KdsPage() {
  return (
    <RequireWorkspaceAccess workspace="kds">
      <KitchenApp />
    </RequireWorkspaceAccess>
  );
}
