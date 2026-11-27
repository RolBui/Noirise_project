"use client";

import dynamic from "next/dynamic";

const KitchenApp = dynamic(() => import("@/src/modules/kitchen/App"), { ssr: false });

export default function KitchenPage() {
  return <KitchenApp />;
}
