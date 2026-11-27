import { ManagerDashboardPage } from "../../src/screens/KitchenFlowScreens";
import { RequirePermission } from "../../src/lib/auth";

export default function AdminDashboardPage() {
  return (
    <RequirePermission permission="reports.view">
      <ManagerDashboardPage />
    </RequirePermission>
  );
}
