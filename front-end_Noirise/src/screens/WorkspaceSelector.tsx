"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChefHat,
  LayoutDashboard,
  LogOut,
  ShoppingCart,
  Smartphone,
  Warehouse,
} from "lucide-react";
import { ActionButton, PageShell, Panel, PanelHeader } from "@kitchenflow/ui";
import { useAuth } from "../lib/auth";
import { accessibleWorkspaces, type WorkspaceId } from "../lib/workspaces";

const workspaceIcons = {
  admin: LayoutDashboard,
  inventory: Warehouse,
  pos: ShoppingCart,
  kds: ChefHat,
  staff: Smartphone,
} satisfies Record<WorkspaceId, typeof LayoutDashboard>;

export function WorkspaceSelector() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const workspaces = accessibleWorkspaces(user);

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <main className="min-h-screen bg-surface-container-low px-4 py-6 text-on-surface sm:px-6 lg:px-8">
      <PageShell
        className="workspace-selector-shell"
        title="Chọn hệ thống làm việc"
        description={`Xin chào ${user?.fullName || "bạn"}. Chọn khu vực phù hợp với công việc hiện tại.`}
        actions={
          <ActionButton type="button" variant="secondary" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </ActionButton>
        }
      >
        <Panel>
          <PanelHeader
            icon={LayoutDashboard}
            title="Hệ thống được cấp quyền"
            subtitle="Chỉ những khu vực được phân quyền mới hiển thị và có thể truy cập."
          />

          {workspaces.length ? (
            <div className="grid gap-4 p-5 md:grid-cols-2">
              {workspaces.map((workspace) => {
                const Icon = workspaceIcons[workspace.id];
                return (
                  <Link
                    key={workspace.id}
                    href={workspace.path}
                    className="group rounded-lg border border-outline-variant bg-surface-container-lowest p-5 text-left transition hover:border-primary hover:bg-primary-fixed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary-fixed text-primary transition group-hover:bg-primary group-hover:text-on-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h2 className="text-lg font-bold text-on-surface">{workspace.name}</h2>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-outline">
                      {workspace.description}
                    </p>
                    <span className="mt-5 inline-flex items-center text-sm font-semibold text-primary">
                      Mở hệ thống <ArrowRight className="ml-1 h-4 w-4 transition group-hover:translate-x-1" />
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-5">
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
                <h2 className="text-lg font-bold">Tài khoản chưa được cấp hệ thống</h2>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Vui lòng liên hệ chủ nhà hàng hoặc quản trị viên để được cấp quyền truy cập.
                </p>
              </div>
            </div>
          )}
        </Panel>
      </PageShell>
    </main>
  );
}
