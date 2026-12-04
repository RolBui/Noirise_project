import { PromotionManagementPage } from "../../../src/screens/PromotionManagementPage";
import { RequirePermission } from "../../../src/lib/auth";

export default function PromotionsPage() {
  return <RequirePermission permission="promotion.manage"><PromotionManagementPage /></RequirePermission>;
}
