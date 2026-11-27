import { SettingsPage } from "../../../src/screens/KitchenFlowScreens";
import { RequirePermission } from "../../../src/lib/auth";

export default function AdminSettingsPage() {
  return (
    <RequirePermission permission="branch.view">
      <SettingsPage />
    </RequirePermission>
  );
}
