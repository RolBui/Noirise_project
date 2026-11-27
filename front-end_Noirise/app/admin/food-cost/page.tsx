import { FoodCostPage } from "../../../src/screens/FoodCostPages";
import { RequirePermission } from "../../../src/lib/auth";

export default function FoodCostOverviewPage() {
  return (
    <RequirePermission permission="reports.view">
      <FoodCostPage initialSection="food-cost-dashboard" />
    </RequirePermission>
  );
}
