import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  LayoutDashboard,
  ReceiptText,
  Scale,
  Settings,
  Tag,
  TrendingDown,
  UsersRound,
  UtensilsCrossed,
} from "lucide-react";
import { useAuth } from "../../lib/auth";
import { SidebarItem, SidebarSection, SidebarShell } from "./SidebarShell";

interface SidebarProps {
  isPinned: boolean;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
}

interface SidebarRoute {
  name: string;
  path: string;
  icon: typeof LayoutDashboard;
}

const primaryRoutes: SidebarRoute[] = [
  { name: "Tổng quan", path: "/admin", icon: LayoutDashboard },
  { name: "Thực đơn", path: "/admin/menu", icon: UtensilsCrossed },
  { name: "Khuyến mãi", path: "/admin/promotions", icon: Tag },
];

const foodCostRoutes: SidebarRoute[] = [
  { name: "Phân tích Food Cost", path: "/admin/food-cost", icon: BarChart3 },
  { name: "Công thức món", path: "/admin/food-cost/recipes", icon: ReceiptText },
  { name: "Đối soát nguyên liệu", path: "/admin/food-cost/variance", icon: Scale },
  { name: "Hao hụt chi phí", path: "/admin/food-cost/waste", icon: TrendingDown },
  { name: "Cảnh báo cost", path: "/admin/food-cost/alerts", icon: Bell },
];

const controlRoutes: SidebarRoute[] = [
  { name: "Nhân sự & quyền", path: "/admin/staff", icon: UsersRound },
  { name: "Cài đặt", path: "/admin/settings", icon: Settings },
];

function isRouteActive(pathname: string, routePath: string) {
  if (routePath === "/admin") {
    return pathname === "/admin";
  }
  if (routePath === "/admin/food-cost") {
    return pathname === "/admin/food-cost";
  }
  if (routePath === "/admin/food-cost/recipes") {
    return (
      pathname === "/admin/food-cost/recipes" ||
      pathname.startsWith("/admin/food-cost/recipes/")
    );
  }
  if (routePath === "/admin/settings") {
    return pathname === "/admin/settings";
  }
  return pathname === routePath || pathname.startsWith(`${routePath}/`);
}

export function Sidebar({
  isPinned,
  isMobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const canViewMenu =
    user?.role === "admin" || user?.permissions?.includes("menu.view");
  const canViewReports =
    user?.role === "admin" || user?.permissions?.includes("reports.view");
  const canManagePromotions =
    user?.role === "admin" || user?.permissions?.includes("promotion.manage");
  const canManageSettings =
    user?.role === "admin" || user?.permissions?.includes("branch.manage");
  const canViewStaff =
    user?.role === "admin" || user?.permissions?.includes("staff.view");

  const visiblePrimaryRoutes = primaryRoutes.filter(
    (route) =>
      (route.path !== "/admin/menu" || canViewMenu) &&
      (route.path !== "/admin/promotions" || canManagePromotions),
  );
  const visibleFoodCostRoutes = canViewReports ? foodCostRoutes : [];
  const visibleControlRoutes = controlRoutes.filter(
    (route) =>
      (route.path !== "/admin/staff" || canViewStaff) &&
      (route.path !== "/admin/settings" || canManageSettings),
  );

  return (
    <SidebarShell
      isPinned={isPinned}
      isMobileOpen={isMobileOpen}
      onMobileClose={onMobileClose}
      brandHref="/admin"
      brandAriaLabel="Trang tổng quan"
    >
      {({ isExpanded }) => (
        <>
          {visiblePrimaryRoutes.length > 0 ? (
            <SidebarSection isExpanded={isExpanded} label="Quản lý">
              {visiblePrimaryRoutes.map((route) => (
                <SidebarItem
                  key={route.path}
                  active={isRouteActive(pathname, route.path)}
                  href={route.path}
                  icon={route.icon}
                  isExpanded={isExpanded}
                  label={route.name}
                  onClick={onMobileClose}
                />
              ))}
            </SidebarSection>
          ) : null}

          {visibleFoodCostRoutes.length > 0 ? (
            <SidebarSection
              isExpanded={isExpanded}
              label="Định lượng & Food Cost"
              showDivider={visiblePrimaryRoutes.length > 0}
            >
              {visibleFoodCostRoutes.map((route) => (
                <SidebarItem
                  key={route.path}
                  active={isRouteActive(pathname, route.path)}
                  href={route.path}
                  icon={route.icon}
                  isExpanded={isExpanded}
                  label={route.name}
                  onClick={onMobileClose}
                />
              ))}
            </SidebarSection>
          ) : null}

          {visibleControlRoutes.length > 0 ? (
            <SidebarSection
              isExpanded={isExpanded}
              label="Quản trị"
              showDivider={
                visiblePrimaryRoutes.length > 0 ||
                visibleFoodCostRoutes.length > 0
              }
            >
              {visibleControlRoutes.map((route) => (
                <SidebarItem
                  key={route.path}
                  active={isRouteActive(pathname, route.path)}
                  href={route.path}
                  icon={route.icon}
                  isExpanded={isExpanded}
                  label={route.name}
                  onClick={onMobileClose}
                />
              ))}
            </SidebarSection>
          ) : null}
        </>
      )}
    </SidebarShell>
  );
}
