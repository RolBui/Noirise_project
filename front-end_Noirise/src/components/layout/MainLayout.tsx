"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type React from "react";
import type { ReactNode } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

export default function MainLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [isSidebarPinned, setIsSidebarPinned] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMobileSidebarOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileSidebarOpen]);

  return (
    <div className="flex h-dvh overflow-hidden bg-background font-sans text-on-surface">
      <Sidebar
        isPinned={isSidebarPinned}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
      />
      <div
        className="admin-main-shell flex min-h-0 min-w-0 flex-1 flex-col transition-[margin] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]"
        style={
          {
            "--admin-sidebar-w": isSidebarPinned ? "240px" : "84px",
          } as React.CSSProperties
        }
      >
        <Header
          isPinned={isSidebarPinned}
          onTogglePin={() => setIsSidebarPinned((current) => !current)}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
        />
        <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
