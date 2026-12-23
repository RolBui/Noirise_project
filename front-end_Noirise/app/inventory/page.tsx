"use client";

import dynamic from "next/dynamic";
import { RequireWorkspaceAccess } from "../../src/lib/auth";

const InventoryApp = dynamic(() => import("../../src/modules/inventory/App"), { ssr: false });

export default function InventoryPage() {
  return (
    <RequireWorkspaceAccess workspace="inventory">
      <InventoryApp />
    </RequireWorkspaceAccess>
  );
}
