import { FoodCostPage } from "../../../../src/screens/FoodCostPages";
import { RequirePermission } from "../../../../src/lib/auth";

export default function FoodCostVariancePage() {
  return (
    <RequirePermission permission="reports.view">
      <FoodCostPage initialSection="variance" />
    </RequirePermission>
  );
}
