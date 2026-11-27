"use client";

import dynamic from "next/dynamic";

const PosApp = dynamic(() => import("@/src/modules/pos/App"), { ssr: false });

export default function PosPage() {
  return <PosApp />;
}
