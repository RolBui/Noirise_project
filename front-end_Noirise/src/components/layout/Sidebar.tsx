import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  LayoutDashboard,
  ReceiptText,
  Scale,
  Settings,
  Tag,
  Trash2,
  UsersRound,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useAuth } from "../../lib/auth";

const BRAND_ICON_LOGO_SRC = "/image/logo_icon1.png";
const BRAND_HORIZONTAL_LOGO_SRC = "/image/logo_ngang2.png";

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
  { name: "Tổng quan cost", path: "/admin/food-cost", icon: BarChart3 },
  { name: "Giá vốn món", path: "/admin/food-cost/recipes", icon: ReceiptText },
  { name: "Actual vs Theory", path: "/admin/food-cost/variance", icon: Scale },
  { name: "Hao hụt chi phí", path: "/admin/food-cost/waste", icon: Trash2 },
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
  if (routePath === "/admin/settings") {
    return pathname === "/admin/settings";
  }
  return pathname === routePath || pathname.startsWith(`${routePath}/`);
}

function RouteLink({
  isExpanded,
  onMobileClose,
  route,
}: {
  isExpanded: boolean;
  onMobileClose?: () => void;
  route: SidebarRoute;
}) {
  const pathname = usePathname();
  const isActive = isRouteActive(pathname, route.path);

  return (
    <Link
      href={route.path}
      onClick={onMobileClose}
      title={!isExpanded ? route.name : undefined}
      className={cn(
        "group relative flex h-10 w-full items-center overflow-hidden whitespace-nowrap rounded-lg transition-colors",
        isExpanded ? "px-3" : "justify-center",
        isActive
          ? "bg-sidebar-active-bg font-semibold text-sidebar-active-text"
          : "text-outline hover:bg-surface-container-low hover:text-on-surface",
      )}
    >
      <route.icon
        strokeWidth={isActive ? 2.5 : 2}
        className={cn(
          "h-5 w-5 shrink-0 transition-colors",
          isActive
            ? "text-sidebar-active-icon"
            : "text-outline group-hover:text-on-surface",
        )}
      />
      <span
        className={cn(
          "overflow-hidden text-sm transition-[opacity,margin,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
          isExpanded ? "ml-3 w-auto flex-1 opacity-100" : "ml-0 w-0 opacity-0",
        )}
      >
        {route.name}
      </span>
    </Link>
  );
}

function NavSection({
  isExpanded,
  label,
  onMobileClose,
  routes,
}: {
  isExpanded: boolean;
  label: string;
  onMobileClose?: () => void;
  routes: SidebarRoute[];
}) {
  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          "text-[11px] font-bold uppercase tracking-wider text-outline transition-[max-height,opacity,margin] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
          isExpanded
            ? "mb-2 mt-4 max-h-5 px-3 opacity-100"
            : "m-0 max-h-0 overflow-hidden opacity-0",
        )}
      >
        {label}
      </div>
      {routes.map((route) => (
        <RouteLink
          key={route.path}
          isExpanded={isExpanded}
          onMobileClose={onMobileClose}
          route={route}
        />
      ))}
    </div>
  );
}

export function Sidebar({
  isPinned,
  isMobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const { user } = useAuth();
  const [isHovered, setIsHovered] = useState(false);
  const isExpanded = isMobileOpen || isPinned || isHovered;
  const isBrandExpanded = isMobileOpen || isPinned;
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
    <>
      {isMobileOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={onMobileClose}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] md:hidden"
        />
      )}
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "fixed left-0 top-0 z-50 h-dvh w-[260px] bg-surface-container-lowest transition-[width,transform] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-[width,transform]",
          isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          isPinned ? "md:w-[260px]" : "md:w-[88px]",
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute bottom-0 right-0 top-0 z-10 w-px bg-outline-variant transition-opacity duration-150",
            !isPinned && isHovered ? "opacity-0" : "opacity-100",
          )}
        />
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-outline-variant bg-surface-container-lowest transition-[padding,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isBrandExpanded ? "w-[260px] px-6" : "w-[88px] justify-center px-0",
          )}
        >
          <Link
            href="/admin"
            onClick={onMobileClose}
            aria-label="Trang tổng quan"
            className={cn(
              "relative flex h-14 items-center overflow-hidden rounded-lg transition-[width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
              isBrandExpanded ? "w-[208px] gap-3" : "w-14 justify-center",
            )}
          >
            {isBrandExpanded ? (
              <span className="relative block h-16 w-[208px] shrink-0 overflow-hidden">
                <Image
                  src={BRAND_HORIZONTAL_LOGO_SRC}
                  alt="Logo nhà hàng"
                  width={312}
                  height={84}
                  priority
                  sizes="312px"
                  className="absolute left-[-55px] top-[-9px] h-[80px] w-[300px] max-w-none object-contain"
                />
              </span>
            ) : (
              <span className="relative block h-14 w-14 shrink-0">
                <Image
                  src={BRAND_ICON_LOGO_SRC}
                  alt="Logo"
                  fill
                  priority
                  sizes="56px"
                  className="object-contain"
                />
              </span>
            )}
          </Link>
        </div>

        <nav
          className={cn(
            "absolute bottom-0 left-0 top-16 flex flex-col overflow-x-hidden overflow-y-auto bg-surface-container-lowest pb-4 transition-[width,padding,box-shadow] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isExpanded
              ? "w-[260px] px-4 shadow-lg shadow-black/5"
              : "w-[88px] px-4",
            !isPinned && isHovered ? "border-r border-outline-variant" : "",
          )}
        >
          {visiblePrimaryRoutes.length > 0 ? (
            <NavSection
              isExpanded={isExpanded}
              label="Quản lý"
              onMobileClose={onMobileClose}
              routes={visiblePrimaryRoutes}
            />
          ) : null}

          {visibleFoodCostRoutes.length > 0 ? (
            <NavSection
              isExpanded={isExpanded}
              label="Định lượng & Food Cost"
              onMobileClose={onMobileClose}
              routes={visibleFoodCostRoutes}
            />
          ) : null}

          {visibleControlRoutes.length > 0 ? (
            <NavSection
              isExpanded={isExpanded}
              label="Quản trị"
              onMobileClose={onMobileClose}
              routes={visibleControlRoutes}
            />
          ) : null}
        </nav>
      </aside>
    </>
  );
}
