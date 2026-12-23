import React from "react";
import {
  UtensilsCrossed,
  Armchair,
  Clock,
  Tag,
  Settings,
} from "lucide-react";
import {
  SidebarItem,
  SidebarSection,
  SidebarShell,
} from "../../../../components/layout/SidebarShell";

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
  return (
    <SidebarShell
      mode="grid"
      isPinned={!isCollapsed}
      onBrandClick={() => onSelectTab("menus")}
      brandAriaLabel="Noirise POS"
    >
      {({ isExpanded }) => (
        <SidebarSection isExpanded={isExpanded}>
          <SidebarItem
            active={activeTab === "menus"}
            icon={UtensilsCrossed}
            isExpanded={isExpanded}
            label="Thực đơn"
            onClick={() => onSelectTab("menus")}
          />
          <SidebarItem
            active={activeTab === "tables"}
            icon={Armchair}
            isExpanded={isExpanded}
            label="Sơ đồ bàn"
            onClick={() => onSelectTab("tables")}
            rightSlot={
              reservedTableCount > 0 ? (
                <span
                  className="ml-auto rounded-[6px] bg-surface-container px-2 py-0.5 text-[11px] font-bold text-on-surface"
                  title={`${reservedTableCount} bàn đã đặt trước`}
                >
                  {reservedTableCount}
                </span>
              ) : null
            }
          />
          <SidebarItem
            active={activeTab === "history"}
            icon={Clock}
            isExpanded={isExpanded}
            label="Lịch sử đơn"
            onClick={() => onSelectTab("history")}
          />
          <SidebarItem
            active={activeTab === "promotion"}
            icon={Tag}
            isExpanded={isExpanded}
            label="Khuyến mãi"
            onClick={() => onSelectTab("promotion")}
            rightSlot={
              promotionCount > 0 ? (
                <span
                  className="ml-auto rounded-[6px] bg-surface-container px-2 py-0.5 text-[11px] font-bold text-on-surface"
                  title={`${promotionCount} khuyến mãi đang hiệu lực`}
                >
                  {promotionCount}
                </span>
              ) : null
            }
          />
          <SidebarItem
            active={activeTab === "settings"}
            icon={Settings}
            isExpanded={isExpanded}
            label="Cài đặt"
            onClick={() => onSelectTab("settings")}
          />
        </SidebarSection>
      )}
    </SidebarShell>
  );
};
