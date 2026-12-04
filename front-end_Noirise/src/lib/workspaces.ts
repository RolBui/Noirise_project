import type { AuthUser } from "./api";

export type WorkspaceId = "admin" | "inventory" | "pos" | "kds" | "staff";

export interface WorkspaceDefinition {
  id: WorkspaceId;
  name: string;
  description: string;
  path: string;
}

export const WORKSPACES: readonly WorkspaceDefinition[] = [
  {
    id: "admin",
    name: "Quản trị",
    description: "Điều hành, báo cáo, thực đơn, food cost và nhân sự.",
    path: "/admin",
  },
  {
    id: "inventory",
    name: "Kho",
    description: "Tồn kho, nhập xuất, kiểm kê, mua hàng và nhà cung cấp.",
    path: "/inventory",
  },
  {
    id: "pos",
    name: "POS",
    description: "Bàn, gọi món, gửi bếp và thanh toán.",
    path: "/pos",
  },
  {
    id: "kds",
    name: "KDS",
    description: "Tiếp nhận, chế biến và hoàn tất phiếu bếp.",
    path: "/kds",
  },
  {
    id: "staff",
    name: "Phục vụ",
    description: "Mở bàn, gọi món tại bàn và báo thanh toán trên điện thoại / iPad.",
    path: "/staff",
  },
] as const;

const FALLBACK_PERMISSIONS: Record<WorkspaceId, string[]> = {
  admin: ["system.admin.access"],
  inventory: ["system.inventory.access"],
  pos: ["system.pos.access"],
  kds: ["system.kds.access"],
  staff: ["system.staff.access"],
};

export function accessibleWorkspaces(user: AuthUser | null | undefined) {
  if (!user) return [];
  if (user.role === "admin") return [...WORKSPACES];

  const allowed = new Set(
    user.workspaces?.length
      ? user.workspaces
      : WORKSPACES.filter((workspace) =>
          FALLBACK_PERMISSIONS[workspace.id].some((permission) =>
            user.permissions?.includes(permission),
          ),
        ).map((workspace) => workspace.id),
  );

  return WORKSPACES.filter((workspace) => allowed.has(workspace.id));
}

export function workspaceForPath(pathname: string): WorkspaceId | null {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (pathname === "/inventory" || pathname.startsWith("/inventory/")) return "inventory";
  if (pathname === "/pos" || pathname.startsWith("/pos/")) return "pos";
  if (pathname === "/staff" || pathname.startsWith("/staff/")) return "staff";
  if (
    pathname === "/kds" ||
    pathname.startsWith("/kds/") ||
    pathname === "/kitchen" ||
    pathname.startsWith("/kitchen/")
  ) {
    return "kds";
  }
  return null;
}

export function canAccessWorkspace(
  user: AuthUser | null | undefined,
  workspaceId: WorkspaceId,
) {
  return accessibleWorkspaces(user).some((workspace) => workspace.id === workspaceId);
}

export function postLoginDestination(user: AuthUser, requestedPath?: string | null) {
  const workspaces = accessibleWorkspaces(user);
  if (workspaces.length !== 1) return "/workspace";

  if (requestedPath && requestedPath.startsWith("/")) {
    const requestedWorkspace = workspaceForPath(requestedPath);
    if (!requestedWorkspace || requestedWorkspace === workspaces[0].id) {
      return requestedPath;
    }
  }

  return workspaces[0].path;
}
