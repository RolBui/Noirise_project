import React, { useState } from "react";
import {
  UtensilsCrossed,
  Armchair,
  Clock,
  Tag,
  Settings,
} from "lucide-react";

export type NavTab = "menus" | "tables" | "history" | "promotion" | "settings";

interface PosSidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  reservedTableCount?: number;
  promotionCount?: number;
  isCollapsed?: boolean;
}

export const PosSidebar: React.FC<PosSidebarProps> = ({
  activeTab,
  onSelectTab,
  reservedTableCount = 0,
  promotionCount = 0,
  isCollapsed = false,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const isExpanded = !isCollapsed || isHovered;
  const isBrandExpanded = !isCollapsed; // Matches Inventory: brand logo never expands on hover, only when pinned!

  return (
    <aside
      className={`pos-sidebar ${isCollapsed ? "is-collapsed" : ""} ${isExpanded ? "is-expanded" : ""}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Brand Header: 64px height synced with Inventory */}
      <div className={`pos-brand ${isBrandExpanded ? "is-expanded" : "is-collapsed"}`}>
        <button
          type="button"
          onClick={() => onSelectTab("menus")}
          className={`pos-brand-btn ${isBrandExpanded ? "is-expanded" : "is-collapsed"}`}
          title="Noirise POS"
        >
          <span
            className="pos-brand-image-full-crop"
            style={{
              width: isBrandExpanded ? "208px" : "0px",
              opacity: isBrandExpanded ? 1 : 0,
              pointerEvents: isBrandExpanded ? "auto" : "none",
              transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.25s ease",
            }}
          >
            <img
              className="pos-brand-image-full"
              src="/image/logo_ngang2.png"
              alt="Logo nhà hàng"
            />
          </span>
          <img
            className="pos-brand-image-icon"
            src="/image/logo_icon1.png"
            alt="Logo"
            style={{
              width: isBrandExpanded ? "0px" : "56px",
              opacity: isBrandExpanded ? 0 : 1,
              pointerEvents: isBrandExpanded ? "none" : "auto",
              transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease",
            }}
          />
        </button>
      </div>

      {/* Navigation List: Clean, unified structure identical to Inventory */}
      <nav className={`pos-nav-list ${isExpanded ? "is-expanded" : "is-collapsed"}`}>
        <button
          className={`pos-nav-item ${activeTab === "menus" ? "active" : ""}`}
          onClick={() => onSelectTab("menus")}
          type="button"
          title={!isExpanded ? "Thực đơn" : undefined}
        >
          <div className="pos-nav-item-left">
            <UtensilsCrossed size={21} strokeWidth={activeTab === "menus" ? 2.5 : 2} />
            <span
              className="pos-nav-label"
              style={{
                marginLeft: isExpanded ? "12px" : "0px",
                width: isExpanded ? "auto" : "0px",
                opacity: isExpanded ? 1 : 0,
                overflow: "hidden",
                whiteSpace: "nowrap",
                transition: "margin 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            >
              Thực đơn
            </span>
          </div>
        </button>

        <button
          className={`pos-nav-item ${activeTab === "tables" ? "active" : ""}`}
          onClick={() => onSelectTab("tables")}
          type="button"
          title={!isExpanded ? "Sơ đồ bàn" : undefined}
        >
          <div className="pos-nav-item-left">
            <Armchair size={21} strokeWidth={activeTab === "tables" ? 2.5 : 2} />
            <span
              className="pos-nav-label"
              style={{
                marginLeft: isExpanded ? "12px" : "0px",
                width: isExpanded ? "auto" : "0px",
                opacity: isExpanded ? 1 : 0,
                overflow: "hidden",
                whiteSpace: "nowrap",
                transition: "margin 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            >
              Sơ đồ bàn
            </span>
          </div>
          {isExpanded && reservedTableCount > 0 ? (
            <span className="pos-nav-chip" title={`${reservedTableCount} bàn đã đặt trước`}>
              {reservedTableCount}
            </span>
          ) : null}
        </button>

        <button
          className={`pos-nav-item ${activeTab === "history" ? "active" : ""}`}
          onClick={() => onSelectTab("history")}
          type="button"
          title={!isExpanded ? "Lịch sử đơn" : undefined}
        >
          <div className="pos-nav-item-left">
            <Clock size={21} strokeWidth={activeTab === "history" ? 2.5 : 2} />
            <span
              className="pos-nav-label"
              style={{
                marginLeft: isExpanded ? "12px" : "0px",
                width: isExpanded ? "auto" : "0px",
                opacity: isExpanded ? 1 : 0,
                overflow: "hidden",
                whiteSpace: "nowrap",
                transition: "margin 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            >
              Lịch sử đơn
            </span>
          </div>
        </button>

        <button
          className={`pos-nav-item ${activeTab === "promotion" ? "active" : ""}`}
          onClick={() => onSelectTab("promotion")}
          type="button"
          title={!isExpanded ? "Khuyến mãi" : undefined}
        >
          <div className="pos-nav-item-left">
            <Tag size={21} strokeWidth={activeTab === "promotion" ? 2.5 : 2} />
            <span
              className="pos-nav-label"
              style={{
                marginLeft: isExpanded ? "12px" : "0px",
                width: isExpanded ? "auto" : "0px",
                opacity: isExpanded ? 1 : 0,
                overflow: "hidden",
                whiteSpace: "nowrap",
                transition: "margin 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            >
              Khuyến mãi
            </span>
          </div>
          {isExpanded && promotionCount > 0 ? (
            <span className="pos-nav-chip" title={`${promotionCount} khuyến mãi đang hiệu lực`}>
              {promotionCount}
            </span>
          ) : null}
        </button>

        <button
          className={`pos-nav-item ${activeTab === "settings" ? "active" : ""}`}
          onClick={() => onSelectTab("settings")}
          type="button"
          title={!isExpanded ? "Cài đặt" : undefined}
        >
          <div className="pos-nav-item-left">
            <Settings size={21} strokeWidth={activeTab === "settings" ? 2.5 : 2} />
            <span
              className="pos-nav-label"
              style={{
                marginLeft: isExpanded ? "12px" : "0px",
                width: isExpanded ? "auto" : "0px",
                opacity: isExpanded ? 1 : 0,
                overflow: "hidden",
                whiteSpace: "nowrap",
                transition: "margin 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            >
              Cài đặt
            </span>
          </div>
        </button>
      </nav>
    </aside>
  );
};
