import { describe, expect, it } from "vitest";
import type { AuthUser } from "./api";
import {
  WORKSPACES,
  accessibleWorkspaces,
  canAccessWorkspace,
  postLoginDestination,
  workspaceForPath,
} from "./workspaces";

function makeUser(overrides: Partial<AuthUser>): AuthUser {
  return {
    id: "u-1",
    email: "staff@noirise.vn",
    full_name: "Test User",
    role: "cashier",
    account_type: "restaurant",
    branch_id: "b-1",
    permissions: [],
    workspaces: [],
    ...overrides,
  } as AuthUser;
}

describe("workspaces RBAC helpers", () => {
  it("grants admin access to all workspaces", () => {
    const admin = makeUser({ role: "admin" });
    expect(accessibleWorkspaces(admin)).toHaveLength(WORKSPACES.length);
    expect(canAccessWorkspace(admin, "admin")).toBe(true);
    expect(canAccessWorkspace(admin, "inventory")).toBe(true);
  });

  it("resolves accessible workspaces from fallback permissions when workspaces is empty", () => {
    const chef = makeUser({
      role: "kitchen_staff",
      permissions: ["system.kds.access"],
      workspaces: [],
    });
    expect(accessibleWorkspaces(chef).map((w) => w.id)).toEqual(["kds"]);
    expect(canAccessWorkspace(chef, "kds")).toBe(true);
    expect(canAccessWorkspace(chef, "admin")).toBe(false);
  });

  it("returns empty list for unauthenticated users", () => {
    expect(accessibleWorkspaces(null)).toEqual([]);
    expect(canAccessWorkspace(undefined, "pos")).toBe(false);
  });

  it("maps URL paths to workspace ids including /kitchen alias", () => {
    expect(workspaceForPath("/admin")).toBe("admin");
    expect(workspaceForPath("/admin/food-cost/recipes")).toBe("admin");
    expect(workspaceForPath("/inventory")).toBe("inventory");
    expect(workspaceForPath("/pos")).toBe("pos");
    expect(workspaceForPath("/staff")).toBe("staff");
    expect(workspaceForPath("/kds")).toBe("kds");
    expect(workspaceForPath("/kitchen")).toBe("kds");
    expect(workspaceForPath("/login")).toBeNull();
  });

  it("routes single-workspace users directly and blocks cross-workspace redirects", () => {
    const cashier = makeUser({
      role: "cashier",
      workspaces: ["pos"],
    });
    expect(postLoginDestination(cashier)).toBe("/pos");
    expect(postLoginDestination(cashier, "/pos/history")).toBe("/pos/history");
    expect(postLoginDestination(cashier, "/admin/settings")).toBe("/pos");
  });

  it("routes multi-workspace users to /workspace selector", () => {
    const manager = makeUser({
      role: "branch_manager",
      workspaces: ["admin", "pos"],
    });
    expect(postLoginDestination(manager, "/admin")).toBe("/workspace");
  });
});
