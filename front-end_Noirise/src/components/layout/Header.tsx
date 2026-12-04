import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AccountMenu } from "@kitchenflow/ui";
import {
  AlignLeft,
  Building2,
  LayoutGrid,
  Menu,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { useAuth } from "../../lib/auth";
import { accessibleWorkspaces } from "../../lib/workspaces";

interface HeaderProps {
  isPinned: boolean;
  onTogglePin?: () => void;
  onOpenMobileMenu?: () => void;
}

export function Header({
  isPinned,
  onTogglePin,
  onOpenMobileMenu,
}: HeaderProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const initials = (user?.fullName || "KF")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((item) => item[0])
    .join("")
    .toUpperCase();
  const canSwitchWorkspace = accessibleWorkspaces(user).length > 1;
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");

  const toggleDarkMode = () => {
    if (isDarkMode) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDarkMode(false);
      return;
    }
    document.documentElement.classList.add("dark");
    localStorage.setItem("theme", "dark");
    setIsDarkMode(true);
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logout();
    setIsLoggingOut(false);
    router.replace("/login");
  };

  useEffect(() => {
    setIsDarkMode(document.documentElement.classList.contains("dark"));
  }, []);

  return (
    <header className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b border-outline-variant bg-surface-container-lowest/80 px-2 shadow-(--shadow-level-1) backdrop-blur-md sm:px-4 md:h-16 md:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-4">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-outline transition-colors hover:bg-surface-container-low md:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onTogglePin}
          className="mr-2 hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg text-on-surface transition-colors hover:bg-surface-container-low md:flex"
          title={isPinned ? "Collapse sidebar" : "Expand sidebar"}
        >
          <AlignLeft
            className={`h-5 w-5 transition-transform duration-300 ${
              isPinned ? "" : "scale-x-[-1]"
            }`}
            strokeWidth={2}
          />
        </button>

        {!isAdminArea ? (
          <div className="hidden min-w-[180px] items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 md:flex">
            <Building2 className="h-4 w-4 shrink-0 text-outline" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-on-surface">
              {user?.branch || "Noirise"}
            </span>
          </div>
        ) : null}

        <div className="hidden h-10 min-w-0 max-w-md flex-1 items-center gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 lg:flex">
          <Search className="h-4 w-4 shrink-0 text-outline" />
          <input
            type="search"
            placeholder="Tìm món, báo cáo, nhân sự..."
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline"
          />
        </div>
      </div>

      <div className="flex items-center gap-0.5 sm:gap-2">
        {canSwitchWorkspace ? (
          <button
            type="button"
            onClick={() => router.push("/workspace")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-outline transition-colors hover:bg-surface-container-low sm:h-10 sm:w-10"
            title="Đổi hệ thống"
            aria-label="Đổi hệ thống"
          >
            <LayoutGrid className="h-5 w-5" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={toggleDarkMode}
          className="flex h-9 w-9 items-center justify-center rounded-full text-outline transition-colors hover:bg-surface-container-low sm:h-10 sm:w-10"
          title={isDarkMode ? "Chế độ sáng" : "Chế độ tối"}
        >
          {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <div className="ml-1 sm:ml-2">
          <AccountMenu
            avatarText={initials}
            email={user?.email}
            isLoggingOut={isLoggingOut}
            name={user?.fullName || "Noirise"}
            onAccount={() => router.push("/admin/settings")}
            onLogout={() => void handleLogout()}
            onSettings={() => router.push("/admin/settings")}
            roleLabel={user?.roleLabel}
          />
        </div>
      </div>
    </header>
  );
}
