import { MenuCatalogPage } from "../../../src/screens/RestaurantConfigScreens";
import { RequirePermission } from "../../../src/lib/auth";

export default function AdminMenuPage() {
  return (
    <RequirePermission permission="menu.view">
      <MenuCatalogPage />
    </RequirePermission>
  );
}
