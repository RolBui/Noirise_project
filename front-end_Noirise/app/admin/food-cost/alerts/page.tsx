import { FoodCostPage } from "../../../../src/screens/FoodCostPages";
import { RequirePermission } from "../../../../src/lib/auth";

export default function FoodCostAlertsPage() {
  return (
    <RequirePermission permission="reports.view">
      <FoodCostPage initialSection="cost-alerts" />
    </RequirePermission>
  );
}
