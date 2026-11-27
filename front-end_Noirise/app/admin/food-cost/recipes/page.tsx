import { FoodCostPage } from "../../../../src/screens/FoodCostPages";
import { RequirePermission } from "../../../../src/lib/auth";

export default function FoodCostRecipesPage() {
  return (
    <RequirePermission permission="reports.view">
      <FoodCostPage initialSection="recipe-costing" />
    </RequirePermission>
  );
}
