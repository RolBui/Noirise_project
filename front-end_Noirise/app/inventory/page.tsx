"use client";

import dynamic from "next/dynamic";

const InventoryApp = dynamic(() => import("@/src/modules/inventory/App"), { ssr: false });

export default function InventoryPage() {
  return <InventoryApp />;
}
