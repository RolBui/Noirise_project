import React, { useState } from "react";
import { AccountMenu } from "@kitchenflow/ui";
import {
  Search,
  FileText,
  AlignLeft,
  Sun,
  Moon,
  Bell,
  LayoutGrid,
} from "lucide-react";
import { type AuthUser } from "../../api";

interface PosTopbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onNotesClick: () => void;
  user: AuthUser;
  onLogout: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export const PosTopbar: React.FC<PosTopbarProps> = ({
  searchQuery,
  onSearchChange,
  onNotesClick,
  user,
  onLogout,
  isSidebarCollapsed = false,
  onToggleSidebar,
}) => {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  });

  const toggleDarkMode = () => {
    if (typeof document === "undefined") return;
    if (isDarkMode) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDarkMode(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
      setIsDarkMode(true);
    }
  };

  return (
    <header className="pos-topbar">
      {/* Topbar Left: Toggle Button + Search Bar */}
      <div className="pos-topbar-left">
        {onToggleSidebar && (
          <button
            type="button"
            className="pos-sidebar-toggle-btn"
            onClick={onToggleSidebar}
            title={isSidebarCollapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
            aria-label={isSidebarCollapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
          >
            <AlignLeft
              size={20}
              className={`pos-toggle-icon ${!isSidebarCollapsed ? "" : "collapsed"}`}
              strokeWidth={2}
            />
          </button>
        )}

        {/* Search Bar */}
        <div className="pos-search-box">
          <Search size={16} className="pos-search-icon" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm món, báo cáo, nhân sự..."
            aria-label="Tìm kiếm món ăn"
          />
        </div>
      </div>

      {/* Topbar Right Actions (Identical to Inventory Header) */}
      <div className="pos-topbar-actions">
        <button
          className="pos-action-notes"
          onClick={onNotesClick}
          type="button"
          title="Ghi chú đơn hàng"
        >
          <FileText size={15} />
          <span>Ghi chú đơn</span>
        </button>

        {/* Dark mode button */}
        {(user.role === "admin" || (user.workspaces?.length ?? 0) > 1) && (
          <button
            type="button"
            onClick={() => window.location.assign("/workspace")}
            className="pos-header-icon-btn"
            title="Đổi hệ thống"
            aria-label="Đổi hệ thống"
          >
            <LayoutGrid size={18} />
          </button>
        )}

        {/* Dark mode button */}
        <button
          type="button"
          onClick={toggleDarkMode}
          className="pos-header-icon-btn"
          title={isDarkMode ? "Chế độ sáng" : "Chế độ tối"}
          aria-label={isDarkMode ? "Chế độ sáng" : "Chế độ tối"}
        >
          {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* Notification Bell button */}
        <button
          type="button"
          className="pos-header-icon-btn"
          title="Thông báo hệ thống"
          aria-label="Thông báo hệ thống"
        >
          <Bell size={18} />
        </button>

        {/* Cashier account menu */}
        <div className="pos-topbar-account-wrap">
          <AccountMenu
            avatarText={user.fullName
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase()}
            email={user.email}
            name={user.fullName}
            onLogout={onLogout}
            roleLabel={user.roleLabel || "Thu ngân"}
          />
        </div>
      </div>
    </header>
  );
};
