"use client";

import dynamic from "next/dynamic";

const StaffApp = dynamic(() => import("@/src/modules/staff/App"), { ssr: false });

export default function StaffPage() {
  return <StaffApp />;
}
