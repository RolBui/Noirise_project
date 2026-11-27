"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  ActionButton,
  DataTableFrame,
  EmptyState,
  Field,
  FormGrid,
  IconButton,
  ListToolbar,
  Modal,
  PageShell,
  Panel,
  PanelHeader,
  SelectInput,
  StatusBadge,
  TextInput,
} from "@kitchenflow/ui";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  DollarSign,
  FileWarning,
  Flame,
  HelpCircle,
  History,
  Lightbulb,
  Pencil,
  Percent,
  Plus,
  ReceiptText,
  Scale,
  Search,
  Sliders,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  activateRecipe,
  getFoodCostOverview,
  createRecipe,
  deleteRecipe,
  updateRecipe,
  listIngredients,
  listUnits,
  listMenuCategories,
  listMenuItems,
  listFoodCostAlerts,
  listFoodCostRecommendations,
  listFoodCostVariances,
  listRecipes,
  listWasteRecords,
  type FoodCostAlertDto,
  type FoodCostOverviewDto,
  type FoodCostRecommendationDto,
  type FoodCostVarianceDto,
  type IngredientDto,
  type MenuCategoryDto,
  type MenuItemDto,
  type RecipeDto,
  type UnitDto,
  type WasteRecordDto,
} from "../lib/api";
import { cn } from "../lib/utils";

type SectionId =
  | "food-cost-dashboard"
  | "recipe-costing"
  | "variance"
  | "waste-impact"
  | "cost-alerts";

const routeMap: Record<SectionId, string> = {
  "food-cost-dashboard": "/food-cost",
  "recipe-costing": "/food-cost/recipes",
  variance: "/food-cost/variance",
  "waste-impact": "/food-cost/waste",
  "cost-alerts": "/food-cost/alerts",
};

function normalizeSearchText(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

const screenConfig: Record<SectionId, { title: string }> = {
  "food-cost-dashboard": { title: "Tổng quan Food Cost & Tối ưu chi phí" },
  "recipe-costing": { title: "Giá vốn món & Định lượng (BOM)" },
  variance: { title: "So sánh Lý thuyết vs Thực tế (Actual vs Theory)" },
  "waste-impact": { title: "Hao hụt chi phí & Nhật ký rác" },
  "cost-alerts": { title: "Cảnh báo chi phí & Đề xuất hành động" },
};

/* ==========================================================================
   FORMATTERS
   ========================================================================== */
function formatVnd(value: number | null | undefined) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value ?? 0);
}

function formatNumber(value: number | null | undefined, digits = 1) {
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: digits,
  }).format(value ?? 0);
}

/* ==========================================================================
   MENU ENGINEERING (BCG MATRIX) CLASSIFICATION
   - Stars: Low Cost (<= 32%) & High Volume
   - Plowhorses: High Cost (> 32%) & High Volume -> TẬP TRUNG TỐI ƯU 10-20%
   - Puzzles: Low Cost (<= 32%) & Low Volume -> Cần Upsell
   - Dogs: High Cost (> 32%) & Low Volume -> Cân nhắc loại bỏ
   ========================================================================== */
type MenuQuadrant = "star" | "plowhorse" | "puzzle" | "dog";

interface MenuClassification {
  quadrant: MenuQuadrant;
  label: string;
  badgeTone: "success" | "warning" | "primary" | "danger";
  description: string;
  recommendation: string;
}

function classifyMenuItem(recipe: RecipeDto, salesEstimate = 20): MenuClassification {
  const isLowCost = recipe.food_cost_percent <= (recipe.target_food_cost_percent || 32);
  const isHighVolume = salesEstimate >= 20;

  if (isLowCost && isHighVolume) {
    return {
      quadrant: "star",
      label: "⭐ Ngôi sao (Star)",
      badgeTone: "success",
      description: "Lãi cao & Bán chạy",
      recommendation: "Giữ nguyên định lượng, ưu tiên hiển thị đầu menu.",
    };
  }
  if (!isLowCost && isHighVolume) {
    return {
      quadrant: "plowhorse",
      label: "🐎 Ngựa thồ (Plowhorse)",
      badgeTone: "warning",
      description: "Bán chạy nhưng Food Cost cao",
      recommendation: "Trọng tâm giảm 10-20% cost: Giảm 5-10g portion hoặc tăng giá 5-8%.",
    };
  }
  if (isLowCost && !isHighVolume) {
    return {
      quadrant: "puzzle",
      label: "🧩 Câu đố (Puzzle)",
      badgeTone: "primary",
      description: "Lãi rất tốt nhưng ít người gọi",
      recommendation: "Đào tạo nhân viên gợi ý (upsell) hoặc ghép vào combo.",
    };
  }
  return {
    quadrant: "dog",
    label: "🐶 Chó mực (Dog)",
    badgeTone: "danger",
    description: "Lãi thấp & Bán chậm",
    recommendation: "Cân nhắc bỏ món để giải phóng vốn tồn kho và tránh ôi thiu.",
  };
}

/* Dữ liệu chuẩn đồng bộ 100% với Backend API & Cơ sở dữ liệu kitchen_db */
const fallbackRecipes: RecipeDto[] = [
  {
    id: "7664c88e-2f9f-45ca-9862-58ea473c6fd7",
    menu_item_id: "e185e5f7-f00c-4d20-852a-257fcacaa785",
    dish: "Bò ribeye áp chảo",
    category: "Món bò",
    selling_price: 390000,
    recipe_cost: 122350,
    food_cost_percent: 31.4,
    target_food_cost_percent: 30.0,
    gross_margin: 267650,
    status: "over_target",
    ingredients: [
      {
        ingredient_id: "43cc81b7-6efb-4384-bd91-95b9ab1ff7fe",
        ingredient_name: "Thăn ngoại bò",
        quantity: 0.28,
        unit_symbol: "kg",
        unit_cost: 420000,
        line_cost: 117600,
      },
      {
        ingredient_id: "ed906a89-f89d-4a15-b63b-01e8e6c35ee4",
        ingredient_name: "Kem whipping",
        quantity: 0.05,
        unit_symbol: "kg",
        unit_cost: 95000,
        line_cost: 4750,
      },
    ],
  },
  {
    id: "26cf16d6-73d4-4c55-ad65-fad3b521eb81",
    menu_item_id: "46b83a4e-becf-42f9-a286-8dba3a532aac",
    dish: "Cá hồi sốt chanh dây",
    category: "Hải sản",
    selling_price: 285000,
    recipe_cost: 72000,
    food_cost_percent: 25.3,
    target_food_cost_percent: 32.0,
    gross_margin: 213000,
    status: "healthy",
    ingredients: [
      {
        ingredient_id: "051b6a84-4377-4a89-8c25-8cc99675882e",
        ingredient_name: "Cá hồi phi lê",
        quantity: 0.22,
        unit_symbol: "kg",
        unit_cost: 310000,
        line_cost: 68200,
      },
      {
        ingredient_id: "ed906a89-f89d-4a15-b63b-01e8e6c35ee4",
        ingredient_name: "Kem whipping",
        quantity: 0.04,
        unit_symbol: "kg",
        unit_cost: 95000,
        line_cost: 3800,
      },
    ],
  },
  {
    id: "f3f21515-a824-4da6-be2f-4956aae6ab2b",
    menu_item_id: "8863d5d7-8c94-47ae-9628-af7cd7ae6bd1",
    dish: "Mì Ý hải sản",
    category: "Món chính",
    selling_price: 245000,
    recipe_cost: 53480,
    food_cost_percent: 21.8,
    target_food_cost_percent: 30.0,
    gross_margin: 191520,
    status: "healthy",
    ingredients: [
      {
        ingredient_id: "2d20f64a-e463-452e-a5b0-48a08e81f364",
        ingredient_name: "Mì Ý khô",
        quantity: 0.16,
        unit_symbol: "kg",
        unit_cost: 78000,
        line_cost: 12480,
      },
      {
        ingredient_id: "051b6a84-4377-4a89-8c25-8cc99675882e",
        ingredient_name: "Cá hồi phi lê",
        quantity: 0.12,
        unit_symbol: "kg",
        unit_cost: 310000,
        line_cost: 37200,
      },
      {
        ingredient_id: "ed906a89-f89d-4a15-b63b-01e8e6c35ee4",
        ingredient_name: "Kem whipping",
        quantity: 0.04,
        unit_symbol: "kg",
        unit_cost: 95000,
        line_cost: 3800,
      },
    ],
  },
  {
    id: "f36b837d-ae51-41ba-8185-cd6159043f6d",
    menu_item_id: "cb9c7af3-c5e1-4ac0-81d9-dc920d027eb1",
    dish: "Salad Caesar gà",
    category: "Khai vị",
    selling_price: 155000,
    recipe_cost: 15090,
    food_cost_percent: 9.7,
    target_food_cost_percent: 28.0,
    gross_margin: 139910,
    status: "healthy",
    ingredients: [
      {
        ingredient_id: "1c800c33-c9e3-4750-8c6c-455fa5f7029c",
        ingredient_name: "Rau romaine",
        quantity: 0.18,
        unit_symbol: "kg",
        unit_cost: 68000,
        line_cost: 12240,
      },
      {
        ingredient_id: "ed906a89-f89d-4a15-b63b-01e8e6c35ee4",
        ingredient_name: "Kem whipping",
        quantity: 0.03,
        unit_symbol: "kg",
        unit_cost: 95000,
        line_cost: 2850,
      },
    ],
  },
  {
    id: "ba7e168a-9815-4a5d-a271-7798686b33ee",
    menu_item_id: "f71f2605-4e33-4a2f-be5b-8cd933e4726c",
    dish: "Mojito bạc hà",
    category: "Đồ uống",
    selling_price: 89000,
    recipe_cost: 2400,
    food_cost_percent: 2.7,
    target_food_cost_percent: 22.0,
    gross_margin: 86600,
    status: "healthy",
    ingredients: [
      {
        ingredient_id: "69604372-e63d-4bc2-a7cd-9e5f22226e59",
        ingredient_name: "Bạc hà",
        quantity: 0.02,
        unit_symbol: "kg",
        unit_cost: 120000,
        line_cost: 2400,
      },
    ],
  },
];

const fallbackVariances: FoodCostVarianceDto[] = [
  {
    ingredient: "Thăn ngoại bò",
    theoretical_usage: 20.0,
    actual_usage: 22.8,
    unit_symbol: "kg",
    variance_qty: 2.8,
    variance_percent: 14.0,
    variance_cost: 1176000,
    status: "critical",
  },
  {
    ingredient: "Cá hồi phi lê",
    theoretical_usage: 12.7,
    actual_usage: 13.5,
    unit_symbol: "kg",
    variance_qty: 0.8,
    variance_percent: 6.3,
    variance_cost: 248000,
    status: "warning",
  },
  {
    ingredient: "Rau romaine",
    theoretical_usage: 6.5,
    actual_usage: 7.3,
    unit_symbol: "kg",
    variance_qty: 0.8,
    variance_percent: 12.3,
    variance_cost: 54400,
    status: "warning",
  },
  {
    ingredient: "Kem whipping",
    theoretical_usage: 4.2,
    actual_usage: 4.4,
    unit_symbol: "kg",
    variance_qty: 0.2,
    variance_percent: 4.8,
    variance_cost: 19000,
    status: "healthy",
  },
];

const fallbackWaste: WasteRecordDto[] = [
  {
    id: "5c63844e-16da-4223-b6e6-d75c3562038e",
    ingredient_id: "43cc81b7-6efb-4384-bd91-95b9ab1ff7fe",
    ingredient_name: "Thăn ngoại bò",
    unit_symbol: "kg",
    quantity: 0.35,
    unit_cost: 420000,
    total_cost: 147000,
    reason: "Sai định lượng",
    station: "Grill",
    note: "Cắt portion quá chuẩn",
    created_at: new Date().toISOString(),
  },
  {
    id: "06d89b57-0728-4bff-877b-ed536b81ce4c",
    ingredient_id: "051b6a84-4377-4a89-8c25-8cc99675882e",
    ingredient_name: "Cá hồi phi lê",
    unit_symbol: "kg",
    quantity: 0.25,
    unit_cost: 310000,
    total_cost: 77500,
    reason: "Làm lại món",
    station: "Bếp nóng",
    note: "Khách đổi yêu cầu",
    created_at: new Date().toISOString(),
  },
  {
    id: "2ac8c6a3-57f7-4bbd-aec1-226093ca3a40",
    ingredient_id: "1c800c33-c9e3-4750-8c6c-455fa5f7029c",
    ingredient_name: "Rau romaine",
    unit_symbol: "kg",
    quantity: 0.8,
    unit_cost: 68000,
    total_cost: 54400,
    reason: "Sơ chế",
    station: "Bếp lạnh",
    note: "Loại bỏ lá dập",
    created_at: new Date().toISOString(),
  },
];

const fallbackAlerts: FoodCostAlertDto[] = [
  {
    id: "86691863-fdbc-46f9-a3f6-80ebd81ebe99",
    severity: "critical",
    title: "Bò ribeye vượt mục tiêu food cost",
    description: "Food cost hiện tại cao hơn mục tiêu do định lượng thực tế tăng.",
    cost_impact: 980000,
    action: "Kiểm tra định lượng",
    status: "open",
    created_at: new Date().toISOString(),
  },
  {
    id: "b1f5be72-4912-4812-950f-ffc30f5464e4",
    severity: "warning",
    title: "Cá hồi sắp dưới tồn tối thiểu",
    description: "Tồn hiện tại thấp hơn định mức an toàn cho cuối tuần.",
    cost_impact: 310000,
    action: "Tạo phiếu mua hàng",
    status: "open",
    created_at: new Date().toISOString(),
  },
  {
    id: "c0d286d5-333d-4617-a96a-0a1af5f88f16",
    severity: "warning",
    title: "Hao hụt rau romaine tăng",
    description: "Hao hụt sơ chế cao hơn baseline tuần trước.",
    cost_impact: 210000,
    action: "Xem phiếu waste",
    status: "open",
    created_at: new Date().toISOString(),
  },
];

const fallbackRecommendations: FoodCostRecommendationDto[] = [
  {
    id: "REC-01",
    title: "Kiểm tra định lượng Thăn ngoại bò",
    body: "Actual usage cao hơn lý thuyết 14,0%. Cần kiểm tra portioning, sơ chế và thao tác cân đĩa tại Bếp nướng.",
    saving: 1176000,
  },
  {
    id: "REC-02",
    title: "Tối ưu portion Bò ribeye áp chảo (-20g)",
    body: "Điều chỉnh phần thịt từ 280g xuống 260g (giảm 7%) giúp kéo food cost từ 31,4% về 29,2%, tăng lãi thêm 8.400đ/đĩa.",
    saving: 4200000,
  },
  {
    id: "REC-03",
    title: "Tái sử dụng Trim loss cá hồi cho sốt hải sản",
    body: "Tận dụng vụn cá hồi sơ chế thay vì ghi nhận waste giúp thu hồi 77.500đ chi phí trên mỗi mẻ phi lê.",
    saving: 1550000,
  },
];

/* ==========================================================================
   MAIN FOOD COST CONTROLLER
   ========================================================================== */
export function FoodCostPage({
  initialSection = "food-cost-dashboard",
}: {
  initialSection?: SectionId;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live state
  const [overview, setOverview] = useState<FoodCostOverviewDto | null>(null);
  const [recipes, setRecipes] = useState<RecipeDto[]>([]);
  const [variances, setVariances] = useState<FoodCostVarianceDto[]>([]);
  const [wasteRecords, setWasteRecords] = useState<WasteRecordDto[]>([]);
  const [alerts, setAlerts] = useState<FoodCostAlertDto[]>([]);
  const [recommendations, setRecommendations] = useState<FoodCostRecommendationDto[]>([]);
  const [ingredients, setIngredients] = useState<IngredientDto[]>([]);
  const [units, setUnits] = useState<UnitDto[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryDto[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemDto[]>([]);
  const [isRecipeEditorOpen, setIsRecipeEditorOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<RecipeDto | null>(null);

  // Modal detail & simulator
  const [selectedRecipeForModal, setSelectedRecipeForModal] = useState<RecipeDto | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const needsWasteRecords =
      initialSection === "food-cost-dashboard" || initialSection === "waste-impact";
    try {
      const [
        fetchedOverview,
        fetchedRecipes,
        fetchedVariances,
        fetchedWaste,
        fetchedAlerts,
        fetchedRecs,
      ] = await Promise.allSettled([
        getFoodCostOverview(),
        listRecipes(),
        listFoodCostVariances(),
        needsWasteRecords ? listWasteRecords() : Promise.resolve([] as WasteRecordDto[]),
        listFoodCostAlerts(),
        listFoodCostRecommendations(),
      ]);

      if (fetchedOverview.status === "fulfilled" && fetchedOverview.value) {
        setOverview(fetchedOverview.value);
      }
      setRecipes(fetchedRecipes.status === "fulfilled" ? fetchedRecipes.value : []);

      setVariances(fetchedVariances.status === "fulfilled" ? fetchedVariances.value : []);

      setWasteRecords(fetchedWaste.status === "fulfilled" ? fetchedWaste.value : []);

      setAlerts(fetchedAlerts.status === "fulfilled" ? fetchedAlerts.value : []);

      setRecommendations(fetchedRecs.status === "fulfilled" ? fetchedRecs.value : []);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể đồng bộ dữ liệu Food Cost với máy chủ.",
      );
      setRecipes([]);
      setVariances([]);
      setWasteRecords([]);
      setAlerts([]);
      setRecommendations([]);
    } finally {
      setIsLoading(false);
    }
  }, [initialSection]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSectionChange = (section: SectionId) => {
    const target = routeMap[section];
    if (target) {
      router.push(target);
    }
  };

  const handleOpenSimulator = (recipe: RecipeDto) => {
    setSelectedRecipeForModal(recipe);
  };

  const handleActivateRecipe = async (recipe: RecipeDto) => {
    try {
      await activateRecipe(recipe.id);
      toast.success(`Đã kích hoạt công thức "${recipe.dish}".`);
      await loadData();
    } catch (caughtError) {
      const msg = caughtError instanceof Error ? caughtError.message : "Không thể kích hoạt công thức.";
      setError(msg);
      toast.error(msg);
    }
  };

  const openRecipeEditor = async () => {
    try {
      const [ingredientRows, categoryRows, menuItemRows, unitRows] = await Promise.all([
        listIngredients(),
        listMenuCategories(false),
        listMenuItems(false),
        listUnits(),
      ]);
      setIngredients(ingredientRows);
      setMenuCategories(categoryRows);
      setMenuItems(menuItemRows);
      setUnits(unitRows);
      setEditingRecipe(null);
      setIsRecipeEditorOpen(true);
    } catch (caughtError) {
      const msg = caughtError instanceof Error ? caughtError.message : "Không thể tải nguyên liệu.";
      setError(msg);
      toast.error(msg);
    }
  };

  const handleEditRecipe = async (recipe: RecipeDto) => {
    try {
      const [ingredientRows, categoryRows, menuItemRows, unitRows] = await Promise.all([
        listIngredients(),
        listMenuCategories(false),
        listMenuItems(false),
        listUnits(),
      ]);
      setIngredients(ingredientRows);
      setMenuCategories(categoryRows);
      setMenuItems(menuItemRows);
      setUnits(unitRows);
      setEditingRecipe(recipe);
      setIsRecipeEditorOpen(true);
    } catch (caughtError) {
      const msg = caughtError instanceof Error ? caughtError.message : "Không thể tải dữ liệu để sửa công thức.";
      setError(msg);
      toast.error(msg);
    }
  };

  const handleDeleteRecipe = async (recipe: RecipeDto) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa công thức món "${recipe.dish}"?`)) {
      return;
    }
    try {
      await deleteRecipe(recipe.id);
      toast.success(`Đã xóa công thức "${recipe.dish}".`);
      await loadData();
    } catch (caughtError) {
      const msg = caughtError instanceof Error ? caughtError.message : "Không thể xóa công thức.";
      setError(msg);
      toast.error(msg);
    }
  };

  const content = {
    "food-cost-dashboard": (
      <FoodCostDashboard
        recipes={recipes}
        variances={variances}
        wasteRecords={wasteRecords}
        alerts={alerts}
        recommendations={recommendations}
        onSectionChange={handleSectionChange}
        onOpenSimulator={handleOpenSimulator}
        onActivate={handleActivateRecipe}
        onEdit={handleEditRecipe}
        onDelete={handleDeleteRecipe}
      />
    ),
    "recipe-costing": (
      <RecipeCostingScreen
        query={query}
        onQueryChange={setQuery}
        recipes={recipes}
        onOpenSimulator={handleOpenSimulator}
        onActivate={handleActivateRecipe}
        onEdit={handleEditRecipe}
        onDelete={handleDeleteRecipe}
      />
    ),
    variance: <VarianceScreen variances={variances} />,
    "waste-impact": <WasteImpactScreen wasteRecords={wasteRecords} />,
    "cost-alerts": (
      <AlertsScreen
        query={query}
        onQueryChange={setQuery}
        alerts={alerts}
        recommendations={recommendations}
        onSectionChange={handleSectionChange}
      />
    ),
  }[initialSection];

  const actions =
    initialSection === "recipe-costing" ? (
      <ActionButton variant="primary" onClick={() => void openRecipeEditor()}>
        <Plus className="h-4 w-4" />
        Tạo công thức
      </ActionButton>
    ) : null;

  return (
    <PageShell title={screenConfig[initialSection].title} actions={actions}>
      <div className="space-y-6">
        {content}

        {/* Recipe Detail & What-If Cost Simulator Modal */}
        {selectedRecipeForModal && (
          <RecipeSimulatorModal
            recipe={selectedRecipeForModal}
            onClose={() => setSelectedRecipeForModal(null)}
          />
        )}
        {isRecipeEditorOpen ? (
          <RecipeEditorModal
            recipe={editingRecipe}
            ingredients={ingredients}
            units={units}
            menuCategories={menuCategories}
            menuItems={menuItems}
            onClose={() => {
              setIsRecipeEditorOpen(false);
              setEditingRecipe(null);
            }}
            onSaved={() => {
              setIsRecipeEditorOpen(false);
              setEditingRecipe(null);
              void loadData();
            }}
          />
        ) : null}
      </div>
    </PageShell>
  );
}

type RecipeDraftLine = {
  ingredientId: string;
  ingredientSearch: string;
  recipeUnitId: string;
  quantity: string;
  wastePercent: string;
};

function RecipeEditorModal({
  recipe,
  ingredients,
  units,
  menuCategories,
  menuItems,
  onClose,
  onSaved,
}: {
  recipe?: RecipeDto | null;
  ingredients: IngredientDto[];
  units: UnitDto[];
  menuCategories: MenuCategoryDto[];
  menuItems: MenuItemDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [dishName, setDishName] = useState(recipe?.dish ?? "");
  const [selectedMenuItemId, setSelectedMenuItemId] = useState(recipe?.menu_item_id ?? "");
  const [isDishMenuOpen, setIsDishMenuOpen] = useState(false);
  const [openIngredientLineIndex, setOpenIngredientLineIndex] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState(() => {
    if (!recipe) return "";
    const matchedCategory = menuCategories.find(
      (cat) => cat.name.toLowerCase() === (recipe.category || "").toLowerCase(),
    );
    if (matchedCategory) return matchedCategory.id;
    const matchedItem = menuItems.find((item) => item.id === recipe.menu_item_id);
    return matchedItem?.category_id ?? "";
  });
  const [sellingPrice, setSellingPrice] = useState(recipe ? String(recipe.selling_price ?? 0) : "");
  const [targetCost, setTargetCost] = useState(recipe ? String(recipe.target_food_cost_percent ?? 30) : "30");
  const [yieldQuantity, setYieldQuantity] = useState(recipe ? String(recipe.yield_quantity ?? 1) : "1");
  const [yieldUnit, setYieldUnit] = useState(recipe?.yield_unit ?? "phần");
  const [lines, setLines] = useState<RecipeDraftLine[]>(() => {
    if (recipe?.ingredients?.length) {
      return recipe.ingredients.map((ing) => {
        const matchIngredient = ingredients.find((i) => i.id === ing.ingredient_id);
        const symbolMatchedUnit = units.find(
          (u) => u.symbol === ing.unit_symbol || u.symbol === ing.recipe_unit_symbol,
        );
        const resolvedUnitId =
          ing.recipe_unit_id ||
          symbolMatchedUnit?.id ||
          matchIngredient?.recipe_unit_id ||
          matchIngredient?.unit_id ||
          "";
        return {
          ingredientId: ing.ingredient_id,
          ingredientSearch: ing.ingredient_name,
          recipeUnitId: resolvedUnitId,
          quantity: String(ing.recipe_quantity ?? ing.quantity),
          wastePercent: String(ing.waste_percent ?? 0),
        };
      });
    }
    return [
      { ingredientId: "", ingredientSearch: "", recipeUnitId: "", quantity: "", wastePercent: "0" },
    ];
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMenuItem = menuItems.find((item) => item.id === selectedMenuItemId);
  const matchedMenuItems = useMemo(() => {
    const normalizedQuery = normalizeSearchText(dishName);
    if (!normalizedQuery) return menuItems;
    return menuItems.filter((item) => normalizeSearchText(item.name).includes(normalizedQuery));
  }, [dishName, menuItems]);

  const selectMenuItem = (item: MenuItemDto) => {
    setSelectedMenuItemId(item.id);
    setDishName(item.name);
    setSellingPrice(String(item.selling_price));
    setCategoryId(item.category_id ?? "");
    setIsDishMenuOpen(false);
  };

  const selectedIngredientFor = (line: RecipeDraftLine) =>
    ingredients.find((ingredient) => ingredient.id === line.ingredientId);

  const compatibleUnitsFor = (ingredient?: IngredientDto) => {
    if (!ingredient) return [];
    const baseUnit = units.find((unit) => unit.id === ingredient.unit_id);
    const isKitchenUnit = (unit: UnitDto) => unit.dimension !== "pack";
    const recipeUnit = units.find((unit) => unit.id === ingredient.recipe_unit_id);

    // Chef recipes are written in consumable measures. Supplier packaging
    // (carton, bottle, packet...) is only used in the receiving workflow.
    if (recipeUnit && isKitchenUnit(recipeUnit)) {
      if (["mass", "volume"].includes(recipeUnit.dimension)) {
        return units.filter(
          (unit) => isKitchenUnit(unit) && unit.dimension === recipeUnit.dimension,
        );
      }
      return [recipeUnit];
    }

    if (baseUnit && isKitchenUnit(baseUnit)) {
      if (["mass", "volume"].includes(baseUnit.dimension)) {
        return units.filter(
          (unit) => isKitchenUnit(unit) && unit.dimension === baseUnit.dimension,
        );
      }
      return [baseUnit];
    }

    // Fallback: If baseUnit is packaging (e.g. thùng, bao, can), allow the chef to choose any
    // consumable kitchen unit (mass, volume, count) so creating recipes is never blocked.
    return units.filter((unit) => isKitchenUnit(unit));
  };

  const recipeQuantityInBaseUnit = (line: RecipeDraftLine) => {
    const ingredient = selectedIngredientFor(line);
    if (!ingredient) return 0;
    const baseUnit = units.find((unit) => unit.id === ingredient.unit_id);
    const selectedUnit = units.find((unit) => unit.id === line.recipeUnitId);
    const entered = Number(line.quantity) || 0;
    if (!baseUnit || !selectedUnit || selectedUnit.id === baseUnit.id) return entered;
    if (
      selectedUnit.dimension === baseUnit.dimension
      && ["mass", "volume"].includes(selectedUnit.dimension)
      && baseUnit.ratio_to_dimension_base > 0
    ) {
      return entered * selectedUnit.ratio_to_dimension_base / baseUnit.ratio_to_dimension_base;
    }
    if (baseUnit.dimension === "pack" && selectedUnit.dimension !== "pack") {
      const packFactor = ingredient.pack_to_base_factor || 1;
      return packFactor > 0 ? entered / packFactor : entered;
    }
    return entered;
  };

  const selectIngredient = (index: number, ingredient: IngredientDto) => {
    const availableUnits = compatibleUnitsFor(ingredient);
    updateLine(index, {
      ingredientId: ingredient.id,
      ingredientSearch: ingredient.name,
      recipeUnitId: availableUnits[0]?.id ?? "",
    });
    setOpenIngredientLineIndex(null);
  };

  const estimatedBatchCost = lines.reduce((total, line) => {
    const ingredient = ingredients.find((item) => item.id === line.ingredientId);
    const unitCost = ingredient?.average_unit_cost || ingredient?.latest_unit_cost || 0;
    return total + unitCost * recipeQuantityInBaseUnit(line);
  }, 0);
  const estimatedPortionCost = estimatedBatchCost / Math.max(Number(yieldQuantity) || 1, 1);

  const updateLine = (index: number, update: Partial<RecipeDraftLine>) => {
    setLines((current) => current.map((line, lineIndex) => (
      lineIndex === index ? { ...line, ...update } : line
    )));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validLines = lines.filter((line) => line.ingredientId && Number(line.quantity) > 0);
    if (!dishName.trim() || !categoryId || Number(sellingPrice) < 0 || validLines.length === 0) {
      setError("Chọn nhóm món, nhập giá bán và thêm ít nhất một nguyên liệu hợp lệ.");
      return;
    }
    if (validLines.some((line) => !line.recipeUnitId)) {
      setError("Nguyên liệu cần có đơn vị bếp hợp lệ. Hãy chuẩn hóa đơn vị tồn về g, kg, ml, l hoặc cái trước khi lập công thức.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        menu_item_id: selectedMenuItemId || undefined,
        menu_item_name: dishName.trim(),
        category_id: categoryId,
        selling_price: Number(sellingPrice),
        target_food_cost_percent: Number(targetCost) || 30,
        yield_quantity: Number(yieldQuantity) || 1,
        yield_unit: yieldUnit.trim() || "phần",
        ingredients: validLines.map((line) => ({
          ingredient_id: line.ingredientId,
          recipe_unit_id: line.recipeUnitId || undefined,
          quantity: Number(line.quantity),
          waste_percent: Number(line.wastePercent) || 0,
        })),
      };
      if (recipe?.id) {
        await updateRecipe(recipe.id, payload);
        toast.success(`Đã cập nhật công thức "${dishName.trim()}".`);
      } else {
        await createRecipe(payload);
        toast.success(`Đã tạo công thức "${dishName.trim()}".`);
      }
      onSaved();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Không thể lưu công thức.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      title={recipe ? `Chỉnh sửa công thức: ${recipe.dish}` : "Tạo công thức định lượng"}
      description={
        recipe
          ? "Cập nhật định lượng và tỷ lệ hao hụt nguyên liệu cho món ăn."
          : "Lưu ở trạng thái nháp. Chỉ công thức đã kích hoạt mới được POS dùng để tính tiêu hao lý thuyết."
      }
      onClose={onClose}
      onSubmit={handleSubmit}
      closeDisabled={submitting}
      size="md"
      footer={(
        <>
          <ActionButton type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Hủy
          </ActionButton>
          <ActionButton type="submit" disabled={submitting || ingredients.length === 0}>
            {submitting ? "Đang lưu..." : (recipe ? "Lưu thay đổi" : "Lưu nháp công thức")}
          </ActionButton>
        </>
      )}
    >
      <FormGrid>
        <Field label="Tên món">
          <div className="relative">
            <TextInput
              value={dishName}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={isDishMenuOpen}
              aria-controls="recipe-menu-item-options"
              onFocus={() => setIsDishMenuOpen(true)}
              onBlur={() => window.setTimeout(() => setIsDishMenuOpen(false), 150)}
              onChange={(event) => {
                setDishName(event.target.value);
                setSelectedMenuItemId("");
                setIsDishMenuOpen(true);
              }}
              placeholder="Tìm hoặc chọn món trong thực đơn"
            />
            {isDishMenuOpen ? (
              <div
                id="recipe-menu-item-options"
                role="listbox"
                className="kf-dropdown-scroll absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest py-1 shadow-lg"
              >
                {matchedMenuItems.length ? matchedMenuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={item.id === selectedMenuItemId}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface-container-low"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectMenuItem(item)}
                  >
                    <span className="min-w-0 truncate font-medium text-on-surface">{item.name}</span>
                    <span className="shrink-0 text-xs text-outline">{item.category || "Chưa phân nhóm"} · {formatVnd(item.selling_price)}</span>
                  </button>
                )) : (
                  <p className="px-3 py-2 text-sm text-outline">Không tìm thấy món phù hợp trong thực đơn.</p>
                )}
              </div>
            ) : null}
          </div>
        </Field>
        <Field label="Nhóm món">
          <SelectInput
            value={categoryId}
            disabled={Boolean(selectedMenuItem?.category_id)}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Chọn nhóm món</option>
            {menuCategories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </SelectInput>
          {selectedMenuItem?.category_id ? (
            <p className="mt-1 text-xs text-outline">Tự động lấy từ danh mục của món trong thực đơn.</p>
          ) : null}
        </Field>
        <Field label="Giá bán">
          <TextInput type="number" min="0" value={sellingPrice} onChange={(event) => setSellingPrice(event.target.value)} placeholder="0" />
        </Field>
        <Field label="Mục tiêu Food Cost (%)">
          <TextInput type="number" min="0" max="100" value={targetCost} onChange={(event) => setTargetCost(event.target.value)} />
        </Field>
        <Field label="Số phần thành phẩm">
          <TextInput type="number" min="1" step="1" value={yieldQuantity} onChange={(event) => setYieldQuantity(event.target.value)} />
        </Field>
        <Field label="Đơn vị thành phẩm">
          <TextInput value={yieldUnit} onChange={(event) => setYieldUnit(event.target.value)} placeholder="phần" />
        </Field>
      </FormGrid>

      <section className="mt-5 rounded-lg border border-outline-variant">
        <div className="flex items-center justify-between border-b border-outline-variant px-4 py-3">
          <h3 className="text-sm font-bold text-on-surface">Nguyên liệu theo công thức</h3>
          <ActionButton
            type="button"
            variant="secondary"
            className="text-xs"
            onClick={() => setLines((current) => [...current, { ingredientId: "", ingredientSearch: "", recipeUnitId: "", quantity: "", wastePercent: "0" }])}
          >
            <Plus className="h-3.5 w-3.5" /> Thêm nguyên liệu
          </ActionButton>
        </div>
        <div className="space-y-3 p-4">
          {lines.map((line, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_116px_132px_36px] sm:items-end">
              <Field label={index === 0 ? "Nguyên liệu" : ""}>
                <div className="relative">
                  <TextInput
                    value={line.ingredientSearch}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={openIngredientLineIndex === index}
                    onFocus={() => setOpenIngredientLineIndex(index)}
                    onBlur={() => window.setTimeout(() => setOpenIngredientLineIndex(null), 150)}
                    onChange={(event) => {
                      updateLine(index, { ingredientSearch: event.target.value, ingredientId: "", recipeUnitId: "" });
                      setOpenIngredientLineIndex(index);
                    }}
                    placeholder="Tìm và chọn nguyên liệu"
                  />
                  {openIngredientLineIndex === index ? (() => {
                    const query = normalizeSearchText(line.ingredientSearch);
                    const matchingIngredients = ingredients.filter((ingredient) =>
                      normalizeSearchText(ingredient.name).includes(query),
                    );

                    return (
                      <div role="listbox" className="kf-dropdown-scroll absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest py-1 shadow-lg">
                        {matchingIngredients.length ? matchingIngredients.map((ingredient) => (
                          <button key={ingredient.id} type="button" role="option" className="flex w-full items-center px-3 py-2 text-left text-sm hover:bg-surface-container-low" onMouseDown={(event) => event.preventDefault()} onClick={() => selectIngredient(index, ingredient)}>
                            <span className="min-w-0 truncate font-medium text-on-surface">{ingredient.name}</span>
                          </button>
                        )) : <p className="px-3 py-2 text-sm text-outline">Không tìm thấy nguyên liệu phù hợp.</p>}
                      </div>
                    );
                  })() : null}
                </div>
              </Field>
              <Field label={index === 0 ? "Lượng dùng" : ""}>
                <TextInput type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} placeholder="0" />
              </Field>
              <Field label={index === 0 ? "Đơn vị" : ""}>
                <SelectInput
                  aria-label={`Đơn vị nguyên liệu dòng ${index + 1}`}
                  className="w-full"
                  value={line.recipeUnitId}
                  disabled={!line.ingredientId}
                  onChange={(event) => updateLine(index, { recipeUnitId: event.target.value })}
                >
                  <option value="">Chọn đơn vị</option>
                  {compatibleUnitsFor(selectedIngredientFor(line)).map((unit) => <option key={unit.id} value={unit.id}>{unit.symbol}</option>)}
                </SelectInput>
              </Field>
              <Field label={index === 0 ? "Hao hụt sơ chế (%)" : ""}>
                <TextInput type="number" min="0" max="99.99" step="0.01" value={line.wastePercent} onChange={(event) => updateLine(index, { wastePercent: event.target.value })} />
              </Field>
              <ActionButton type="button" variant="ghost" className="px-2" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))} aria-label="Xóa dòng nguyên liệu">
                <X className="h-4 w-4" />
              </ActionButton>
            </div>
          ))}
        </div>
      </section>
      <div className="mt-4 grid gap-3 rounded-lg bg-surface-container-low p-4 text-sm sm:grid-cols-2">
        <span>Cost công thức: <strong>{formatVnd(estimatedBatchCost)}</strong></span>
        <span>Ước tính cost/{yieldUnit || "phần"}: <strong>{formatVnd(estimatedPortionCost)}</strong></span>
      </div>
      {error ? <p className="mt-3 text-sm font-medium text-error" role="alert">{error}</p> : null}
    </Modal>
  );
}

/* ==========================================================================
   1. DASHBOARD OVERVIEW SCREEN
   ========================================================================== */
function FoodCostDashboard({
  recipes,
  variances,
  wasteRecords,
  alerts,
  recommendations,
  onSectionChange,
  onOpenSimulator,
  onActivate,
  onEdit,
  onDelete,
}: {
  recipes: RecipeDto[];
  variances: FoodCostVarianceDto[];
  wasteRecords: WasteRecordDto[];
  alerts: FoodCostAlertDto[];
  recommendations: FoodCostRecommendationDto[];
  onSectionChange: (section: SectionId) => void;
  onOpenSimulator: (recipe: RecipeDto) => void;
  onActivate?: (recipe: RecipeDto) => void;
  onEdit?: (recipe: RecipeDto) => void;
  onDelete?: (recipe: RecipeDto) => void;
}) {
  const totalWaste = useMemo(
    () => wasteRecords.reduce((sum, record) => sum + (record.total_cost || 0), 0),
    [wasteRecords],
  );

  const totalVarianceCost = useMemo(
    () => variances.reduce((sum, v) => sum + (v.variance_cost || 0), 0),
    [variances],
  );

  const averageFoodCost = useMemo(() => {
    if (!recipes.length) return 0;
    return (
      recipes.reduce((sum, recipe) => sum + recipe.food_cost_percent, 0) /
      recipes.length
    );
  }, [recipes]);

  const highCostRecipes = useMemo(
    () =>
      recipes.filter(
        (recipe) =>
          recipe.food_cost_percent > (recipe.target_food_cost_percent || 32),
      ),
    [recipes],
  );

  const bestMarginRecipe = useMemo(() => {
    return recipes.reduce(
      (best, r) => {
        const margin = r.selling_price - r.recipe_cost;
        return margin > best.margin ? { dish: r.dish, margin } : best;
      },
      { dish: "Chưa có", margin: 0 },
    );
  }, [recipes]);

  // Menu Engineering buckets
  const menuBuckets = useMemo(() => {
    const stars: RecipeDto[] = [];
    const plowhorses: RecipeDto[] = [];
    const puzzles: RecipeDto[] = [];
    const dogs: RecipeDto[] = [];

    recipes.forEach((r, idx) => {
      // Mock sales estimate from index for realistic distribution
      const sales = idx === 0 ? 35 : idx === 1 ? 25 : idx === 3 ? 86 : 12;
      const c = classifyMenuItem(r, sales);
      if (c.quadrant === "star") stars.push(r);
      else if (c.quadrant === "plowhorse") plowhorses.push(r);
      else if (c.quadrant === "puzzle") puzzles.push(r);
      else dogs.push(r);
    });

    return { stars, plowhorses, puzzles, dogs };
  }, [recipes]);

  return (
    <>
      {/* 4 Metric KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={Calculator}
          label="Food cost trung bình"
          value={`${formatNumber(averageFoodCost)}%`}
          helper={`${highCostRecipes.length} món vượt trần mục tiêu`}
          tone={averageFoodCost > 32 ? "warning" : "good"}
        />
        <MetricCard
          icon={DollarSign}
          label="Món lãi gộp cao nhất"
          value={bestMarginRecipe.dish}
          helper={`Lãi gộp ${formatVnd(bestMarginRecipe.margin)}/đĩa`}
          tone="good"
        />
        <MetricCard
          icon={Scale}
          label="Thất thoát Actual vs Theory"
          value={formatVnd(totalVarianceCost)}
          helper={`${variances.length} nguyên liệu lệch bốc tay`}
          tone="danger"
        />
        <MetricCard
          icon={Trash2}
          label="Hao hụt rác & hỏng (Waste)"
          value={formatVnd(totalWaste)}
          helper={`${wasteRecords.length} phiếu hao hụt đã ghi nhận`}
          tone={totalWaste > 1000000 ? "danger" : "warning"}
        />
      </section>

      {/* Ma trận Menu Engineering (BCG Matrix) */}
      <Panel>
        <PanelHeader
          icon={Target}
          title="Ma trận Menu Engineering (Chiến lược tối ưu 10% - 20% Food Cost)"
          action={
            <ActionButton onClick={() => onSectionChange("recipe-costing")}>
              Xem tất cả giá vốn
              <ChevronRight className="h-4 w-4" />
            </ActionButton>
          }
        />
        <div className="p-5">
          <p className="mb-4 text-xs font-medium text-outline">
            Phân tích 4 nhóm món ăn thực tế. Bấm vào bất kỳ món nào để mở <strong>Bộ mô phỏng What-If</strong> và xem phương án cắt giảm chi phí ngay lập tức:
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Nhóm 1: Ngựa thồ (Plowhorse) - ĐỐI TƯỢNG QUAN TRỌNG NHẤT */}
            <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white font-bold text-xs">
                    🐎
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-amber-950">
                      Ngựa thồ (Plowhorses) — CẦN TỐI ƯU GẤP
                    </h3>
                    <p className="text-[11px] font-semibold text-amber-800">
                      Bán rất chạy nhưng Food Cost cao (&gt;32%)
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                  {menuBuckets.plowhorses.length} món
                </span>
              </div>
              <p className="mt-2.5 text-xs text-amber-900/90 leading-relaxed">
                <strong>Giải pháp thực tế:</strong> Giảm nhẹ 5-10g nguyên liệu đắt nhất, thay thế đệm phụ hoặc tăng giá bán 5-8%. Đây là nguồn giúp nhà hàng <strong>giảm ngay 10-15% tổng chi phí</strong>.
              </p>
              <div className="mt-3 divide-y divide-amber-200/60 rounded-lg border border-amber-200 bg-white">
                {menuBuckets.plowhorses.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => onOpenSimulator(r)}
                    className="flex cursor-pointer items-center justify-between p-3 hover:bg-amber-50/80 transition-colors"
                  >
                    <div>
                      <span className="text-xs font-bold text-on-surface hover:text-primary">
                        {r.dish}
                      </span>
                      <p className="text-[11px] font-medium text-outline">
                        Giá bán: {formatVnd(r.selling_price)} • Vốn: {formatVnd(r.recipe_cost)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-block rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                        Cost: {formatNumber(r.food_cost_percent)}%
                      </span>
                      <p className="mt-0.5 text-[10px] font-semibold text-primary underline">
                        Mô phỏng tối ưu →
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Nhóm 2: Ngôi sao (Stars) */}
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs">
                    ⭐
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      Ngôi sao (Stars) — GIỮ CHẤT LƯỢNG
                    </h3>
                    <p className="text-[11px] font-semibold text-emerald-800">
                      Lãi gộp cao &amp; Bán chạy (Cost ≤ 32%)
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-200/80 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                  {menuBuckets.stars.length} món
                </span>
              </div>
              <p className="mt-2.5 text-xs text-emerald-900/90 leading-relaxed">
                <strong>Giải pháp thực tế:</strong> Tuyệt đối không cắt bớt định lượng làm giảm chất lượng. Đặt món ở vị trí đẹp nhất trên Menu và đào tạo nhân viên ưu tiên giới thiệu.
              </p>
              <div className="mt-3 divide-y divide-emerald-200/60 rounded-lg border border-emerald-200 bg-white">
                {menuBuckets.stars.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => onOpenSimulator(r)}
                    className="flex cursor-pointer items-center justify-between p-3 hover:bg-emerald-50/80 transition-colors"
                  >
                    <div>
                      <span className="text-xs font-bold text-on-surface hover:text-primary">
                        {r.dish}
                      </span>
                      <p className="text-[11px] font-medium text-outline">
                        Lãi gộp: {formatVnd(r.selling_price - r.recipe_cost)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-block rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                        Cost: {formatNumber(r.food_cost_percent)}%
                      </span>
                      <p className="mt-0.5 text-[10px] font-semibold text-outline">
                        Chi tiết định lượng →
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Nhóm 3: Câu đố (Puzzles) */}
            <div className="rounded-xl border border-sky-300 bg-sky-50/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white font-bold text-xs">
                    🧩
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-sky-950">
                      Câu đố (Puzzles) — KÍCH CẦU UP-SELL
                    </h3>
                    <p className="text-[11px] font-semibold text-sky-800">
                      Lãi rất tốt nhưng ít khách gọi
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-sky-200/80 px-2.5 py-0.5 text-xs font-bold text-sky-900">
                  {menuBuckets.puzzles.length} món
                </span>
              </div>
              <p className="mt-2 text-xs text-sky-900/90 leading-relaxed">
                <strong>Giải pháp:</strong> Ghép vào Combo món chính hoặc khuyến khích nhân viên thu ngân/phục vụ tư vấn món khi khách gọi.
              </p>
              <div className="mt-3 divide-y divide-sky-200/60 rounded-lg border border-sky-200 bg-white">
                {menuBuckets.puzzles.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => onOpenSimulator(r)}
                    className="flex cursor-pointer items-center justify-between p-3 hover:bg-sky-50/80 transition-colors"
                  >
                    <div>
                      <span className="text-xs font-bold text-on-surface">{r.dish}</span>
                      <p className="text-[11px] font-medium text-outline">{r.category}</p>
                    </div>
                    <span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700">
                      Cost: {formatNumber(r.food_cost_percent)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Nhóm 4: Chó mực (Dogs) */}
            <div className="rounded-xl border border-rose-300 bg-rose-50/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white font-bold text-xs">
                    🐶
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-rose-950">
                      Chó mực (Dogs) — LOẠI BỎ THỰC ĐƠN
                    </h3>
                    <p className="text-[11px] font-semibold text-rose-800">
                      Lãi thấp &amp; Bán chậm
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-rose-200/80 px-2.5 py-0.5 text-xs font-bold text-rose-900">
                  {menuBuckets.dogs.length} món
                </span>
              </div>
              <p className="mt-2 text-xs text-rose-900/90 leading-relaxed">
                <strong>Giải pháp:</strong> Xóa khỏi thực đơn để không phải trữ nguyên liệu lẻ tẻ, tránh nguy cơ hết hạn và tồn đọng vốn.
              </p>
              <div className="mt-3 divide-y divide-rose-200/60 rounded-lg border border-rose-200 bg-white">
                {menuBuckets.dogs.length === 0 ? (
                  <p className="p-3 text-xs font-medium text-outline text-center">
                    Tuyệt vời! Hiện không có món nào thuộc nhóm Dog.
                  </p>
                ) : (
                  menuBuckets.dogs.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => onOpenSimulator(r)}
                      className="flex cursor-pointer items-center justify-between p-3 hover:bg-rose-50/80 transition-colors"
                    >
                      <span className="text-xs font-bold text-on-surface">{r.dish}</span>
                      <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                        {formatNumber(r.food_cost_percent)}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Grid: Việc cần xử lý & Bảng giá vốn thu gọn */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1.25fr]">
        <Panel>
          <PanelHeader icon={ClipboardList} title="Đề xuất hành động F&B ưu tiên" />
          <div className="divide-y divide-outline-variant">
            {recommendations.slice(0, 3).map((rec) => (
              <ActionItem
                key={rec.id}
                tone="danger"
                title={rec.title}
                body={rec.body}
                cta={`Tiết kiệm ${formatVnd(rec.saving)}`}
                onClick={() => onSectionChange("recipe-costing")}
              />
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            icon={UtensilsCrossed}
            title="Món cần xem lại cost & mô phỏng"
            action={
              <ActionButton onClick={() => onSectionChange("recipe-costing")}>
                Xem toàn bộ ({recipes.length})
                <ChevronRight className="h-4 w-4" />
              </ActionButton>
            }
          />
          <RecipeCostTable
            compact
            recipes={recipes.slice(0, 4)}
            onSelectRecipe={onOpenSimulator}
            onActivate={onActivate}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </Panel>
      </div>

      {/* Actual vs Theory thu gọn */}
      <Panel>
        <PanelHeader
          icon={Scale}
          title="Đối soát Actual vs Theory theo ca (Thất thoát nguyên liệu Key)"
          action={
            <ActionButton onClick={() => onSectionChange("variance")}>
              Xem chi tiết AvT
              <ChevronRight className="h-4 w-4" />
            </ActionButton>
          }
        />
        <div className="p-5">
          <p className="mb-3 text-xs text-outline font-medium">
            Phát hiện chênh lệch giữa lượng nguyên liệu lý thuyết trừ từ POS và lượng tồn kho thực tế kiểm đếm:
          </p>
          <DataTableFrame>
            <table className="w-full min-w-[700px] text-left">
              <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-5 py-3">Nguyên liệu</th>
                  <th className="px-5 py-3">Lý thuyết (POS)</th>
                  <th className="px-5 py-3">Thực tế (Kho)</th>
                  <th className="px-5 py-3">Lệch hao hụt</th>
                  <th className="px-5 py-3">Chi phí thất thoát</th>
                  <th className="px-5 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {variances.map((v) => (
                  <tr key={v.ingredient} className="hover:bg-surface-container-low/70">
                    <td className="px-5 py-3.5 font-bold text-on-surface">{v.ingredient}</td>
                    <td className="px-5 py-3.5">
                      {formatNumber(v.theoretical_usage)} {v.unit_symbol}
                    </td>
                    <td className="px-5 py-3.5">
                      {formatNumber(v.actual_usage)} {v.unit_symbol}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={cn(
                        "font-bold",
                        v.variance_qty > 0 ? "text-red-600" : "text-emerald-600",
                      )}>
                        {v.variance_qty > 0 ? `+${formatNumber(v.variance_qty)}` : formatNumber(v.variance_qty)} {v.unit_symbol} ({formatNumber(v.variance_percent)}%)
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-red-600">
                      {formatVnd(v.variance_cost)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        tone={
                          v.status === "critical"
                            ? "danger"
                            : v.status === "warning"
                              ? "warning"
                              : "success"
                        }
                      >
                        {v.status === "critical"
                          ? "Nghiêm trọng"
                          : v.status === "warning"
                            ? "Cảnh báo"
                            : "Bình thường"}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTableFrame>
        </div>
      </Panel>
    </>
  );
}

/* ==========================================================================
   2. RECIPE COSTING SCREEN & BOM BREAKDOWN
   ========================================================================== */
function RecipeCostingScreen({
  query,
  onQueryChange,
  recipes,
  onOpenSimulator,
  onActivate,
  onEdit,
  onDelete,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  recipes: RecipeDto[];
  onOpenSimulator: (recipe: RecipeDto) => void;
  onActivate: (recipe: RecipeDto) => void;
  onEdit?: (recipe: RecipeDto) => void;
  onDelete?: (recipe: RecipeDto) => void;
}) {
  const normalizedQuery = query.trim().toLowerCase();
  const visibleRecipes = recipes.filter((recipe) =>
    [recipe.dish, recipe.category]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery),
  );

  return (
    <div className="space-y-6">
      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={onQueryChange}
            placeholder="Tìm món, nhóm..."
          />
        </div>
        <RecipeCostTable
          recipes={visibleRecipes}
          onSelectRecipe={onOpenSimulator}
          onActivate={onActivate}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </Panel>
    </div>
  );
}

function RecipeCostTable({
  compact = false,
  recipes: rows,
  onSelectRecipe,
  onActivate,
  onEdit,
  onDelete,
}: {
  compact?: boolean;
  recipes: RecipeDto[];
  onSelectRecipe: (recipe: RecipeDto) => void;
  onActivate?: (recipe: RecipeDto) => void;
  onEdit?: (recipe: RecipeDto) => void;
  onDelete?: (recipe: RecipeDto) => void;
}) {
  return (
    <DataTableFrame className="mx-5 mb-5 mt-4">
      <table className="w-full min-w-[980px] text-left">
        <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
          <tr>
            <th className="px-5 py-4">Tên món</th>
            <th className="px-5 py-4">Nhóm món</th>
            <th className="px-5 py-4">Giá bán</th>
            <th className="px-5 py-4">Giá vốn (BOM)</th>
            <th className="px-5 py-4">Lãi gộp/đĩa</th>
            <th className="px-5 py-4">Food cost</th>
            <th className="px-5 py-4">Phân loại Menu</th>
            <th className="px-5 py-4 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
          {rows.map((recipe) => {
            const grossProfit = recipe.selling_price - recipe.recipe_cost;
            const classification = classifyMenuItem(recipe);
            const isHighCost =
              recipe.food_cost_percent > (recipe.target_food_cost_percent || 32);

            return (
              <tr key={recipe.id} className="hover:bg-surface-container-low/70 transition-colors">
                <td className="px-5 py-4">
                  <p className="font-bold text-on-surface">{recipe.dish}</p>
                  <p className="text-[11px] font-normal text-outline">
                    CT v{recipe.version ?? 1} · {recipe.yield_quantity ?? 1} {recipe.yield_unit ?? "phần"} · {recipe.ingredients?.length || 0} nguyên liệu
                  </p>
                </td>
                <td className="px-5 py-4 text-on-surface-variant">{recipe.category}</td>
                <td className="px-5 py-4 font-bold text-on-surface">
                  {formatVnd(recipe.selling_price)}
                </td>
                <td className="px-5 py-4 font-semibold text-outline">
                  {formatVnd(recipe.recipe_cost)}
                </td>
                <td className="px-5 py-4 font-bold text-emerald-600">
                  {formatVnd(grossProfit)}
                </td>
                <td className="px-5 py-4">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold",
                      isHighCost
                        ? "bg-red-100 text-red-700"
                        : "bg-emerald-100 text-emerald-700",
                    )}
                  >
                    {formatNumber(recipe.food_cost_percent)}%
                  </span>
                  <p className="text-[10px] text-outline mt-0.5">
                    Mục tiêu: {recipe.target_food_cost_percent}%
                  </p>
                </td>
                <td className="px-5 py-4">
                  <StatusBadge tone={classification.badgeTone}>
                    {classification.label}
                  </StatusBadge>
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {recipe.recipe_status === "draft" && onActivate ? (
                      <IconButton
                        label={`Kích hoạt công thức ${recipe.dish}`}
                        variant="ghost"
                        className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                        onClick={() => onActivate(recipe)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </IconButton>
                    ) : null}
                    <IconButton
                      label={`Mô phỏng What-If chi phí ${recipe.dish}`}
                      variant="ghost"
                      className="text-primary hover:bg-surface-container-low"
                      onClick={() => onSelectRecipe(recipe)}
                    >
                      <Sliders className="h-4 w-4" />
                    </IconButton>
                    {onEdit ? (
                      <IconButton
                        label={`Sửa công thức ${recipe.dish}`}
                        variant="ghost"
                        onClick={() => onEdit(recipe)}
                      >
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                    ) : null}
                    {onDelete ? (
                      <IconButton
                        label={`Xóa công thức ${recipe.dish}`}
                        variant="ghost"
                        tone="danger"
                        onClick={() => onDelete(recipe)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td
                className="px-5 py-8 text-center text-sm font-semibold text-outline"
                colSpan={8}
              >
                Không có món nào khớp từ khóa tìm kiếm.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </DataTableFrame>
  );
}

/* ==========================================================================
   3. ACTUAL VS THEORETICAL (AvT) SCREEN
   ========================================================================== */
function VarianceScreen({
  variances,
}: {
  variances: FoodCostVarianceDto[];
}) {
  const totalVarianceCost = variances.reduce(
    (sum, v) => sum + (v.variance_cost || 0),
    0,
  );
  const criticalCount = variances.filter((v) => v.status === "critical").length;

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          icon={Scale}
          label="Tổng tiền thất thoát AvT"
          value={formatVnd(totalVarianceCost)}
          helper={`${variances.length} nguyên liệu có chênh lệch`}
          tone="danger"
        />
        <MetricCard
          icon={AlertTriangle}
          label="Mục nghiêm trọng (&gt;10%)"
          value={`${criticalCount} nguyên liệu`}
          helper="Cần rà soát quy trình cân portion"
          tone="warning"
        />
        <MetricCard
          icon={Calculator}
          label="Tác động lên Food Cost"
          value="+1,8%"
          helper="Chi phí ẩn chưa tính vào giá vốn"
          tone="info"
        />
      </section>

      <Panel>
        <PanelHeader
          title="Bảng đối soát Actual vs Theory theo ngày/ca"
          icon={Scale}
        />
        <div className="p-5 pb-0">
          <div className="rounded-lg bg-amber-50/70 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-bold">Cách vận hành đối soát chuẩn F&B:</p>
              <p className="mt-0.5 text-amber-900 leading-relaxed">
                • <strong>Tiêu hao lý thuyết:</strong> Tự động tính từ số lượng món bán ra trên POS nhân với định lượng công thức.<br />
                • <strong>Tiêu hao thực tế:</strong> Tồn đầu ca + Nhập trong ca - Tồn cuối ca kiểm đếm.<br />
                • Nếu chênh lệch &gt; 5%, Quản lý ca và Bếp trưởng cùng ký biên bản xác minh nguyên nhân (bốc tay, cháy hỏng hay thất thoát).
              </p>
            </div>
          </div>
        </div>

        <DataTableFrame className="mx-5 mb-5 mt-4">
          <table className="w-full min-w-[880px] text-left">
            <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-4">Nguyên liệu</th>
                <th className="px-5 py-4">Lý thuyết (POS)</th>
                <th className="px-5 py-4">Thực tế (Kho)</th>
                <th className="px-5 py-4">Chênh lệch số lượng</th>
                <th className="px-5 py-4">Tỷ lệ lệch (%)</th>
                <th className="px-5 py-4">Giá trị thất thoát</th>
                <th className="px-5 py-4">Đánh giá &amp; Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {variances.map((row) => {
                const isCritical = row.status === "critical";
                const isWarning = row.status === "warning";

                return (
                  <tr key={row.ingredient} className="hover:bg-surface-container-low/70 transition-colors">
                    <td className="px-5 py-4 font-bold text-on-surface">{row.ingredient}</td>
                    <td className="px-5 py-4">
                      {formatNumber(row.theoretical_usage)} {row.unit_symbol}
                    </td>
                    <td className="px-5 py-4">
                      {formatNumber(row.actual_usage)} {row.unit_symbol}
                    </td>
                    <td className="px-5 py-4 font-bold text-red-600">
                      +{formatNumber(row.variance_qty)} {row.unit_symbol}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={cn(
                          "rounded px-2 py-0.5 text-xs font-bold",
                          isCritical
                            ? "bg-red-100 text-red-700"
                            : isWarning
                              ? "bg-amber-100 text-amber-700"
                              : "bg-emerald-100 text-emerald-700",
                        )}
                      >
                        +{formatNumber(row.variance_percent)}%
                      </span>
                    </td>
                    <td className="px-5 py-4 font-bold text-red-600">
                      {formatVnd(row.variance_cost)}
                    </td>
                    <td className="px-5 py-4 text-xs font-medium text-outline">
                      {isCritical
                        ? "Bắt buộc cân điện tử tại trạm bếp"
                        : isWarning
                          ? "Kiểm tra tỷ lệ hao hụt sơ chế"
                          : "Đạt chuẩn dung sai cho phép"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTableFrame>
      </Panel>
    </>
  );
}

/* ==========================================================================
   4. WASTE IMPACT SCREEN
   ========================================================================== */
function WasteImpactScreen({
  wasteRecords,
}: {
  wasteRecords: WasteRecordDto[];
}) {
  const totalWaste = wasteRecords.reduce((sum, r) => sum + (r.total_cost || 0), 0);

  // Waste reasons summary
  const reasonSummary = useMemo(() => {
    const summary: Record<string, number> = {};
    wasteRecords.forEach((r) => {
      summary[r.reason] = (summary[r.reason] || 0) + (r.total_cost || 0);
    });
    return Object.entries(summary).sort((a, b) => b[1] - a[1]);
  }, [wasteRecords]);

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          icon={Trash2}
          label="Tổng tiền hao hụt rác"
          value={formatVnd(totalWaste)}
          helper={`${wasteRecords.length} phiếu đã ghi nhận`}
          tone="danger"
        />
        <MetricCard
          icon={FileWarning}
          label="Nguyên nhân hao phí lớn nhất"
          value={reasonSummary[0]?.[0] || "Chưa có"}
          helper={formatVnd(reasonSummary[0]?.[1] || 0)}
          tone="warning"
        />
        <MetricCard
          icon={TrendingDown}
          label="Tác động lên doanh thu"
          value="0,9%"
          helper="Chi phí đổ thùng rác tuần này"
          tone="info"
        />
      </section>

      <Panel>
        <PanelHeader
          title="Nhật ký hao hụt & Phiếu rác (Waste Log)"
          icon={FileWarning}
        />
        <DataTableFrame className="mx-5 mb-5 mt-4">
          <table className="w-full min-w-[820px] text-left">
            <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-4">Mã phiếu / Nguyên liệu</th>
                <th className="px-5 py-4">Khu vực / Trạm</th>
                <th className="px-5 py-4">Lý do hao hụt</th>
                <th className="px-5 py-4">Số lượng</th>
                <th className="px-5 py-4">Giá trị mất đi</th>
                <th className="px-5 py-4">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {wasteRecords.map((record) => (
                <tr key={record.id} className="hover:bg-surface-container-low/70 transition-colors">
                  <td className="px-5 py-4">
                    <p className="font-bold text-on-surface">{record.ingredient_name}</p>
                    <p className="text-xs font-semibold text-outline">{record.id}</p>
                  </td>
                  <td className="px-5 py-4 text-on-surface-variant">
                    {record.station || "Bếp trung tâm"}
                  </td>
                  <td className="px-5 py-4">
                    <span className="inline-block rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                      {record.reason}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    {formatNumber(record.quantity)} {record.unit_symbol}
                  </td>
                  <td className="px-5 py-4 font-bold text-red-600">
                    {formatVnd(record.total_cost)}
                  </td>
                  <td className="px-5 py-4 text-xs font-medium text-outline">
                    {record.note || "—"}
                  </td>
                </tr>
              ))}
              {wasteRecords.length === 0 && (
                <tr>
                  <td
                    className="px-5 py-8 text-center text-sm font-semibold text-outline"
                    colSpan={6}
                  >
                    Chưa có phiếu hao hụt nào được ghi nhận.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </DataTableFrame>
      </Panel>
    </>
  );
}

/* ==========================================================================
   5. COST ALERTS & RECOMMENDATIONS SCREEN
   ========================================================================== */
function AlertsScreen({
  query,
  onQueryChange,
  alerts,
  recommendations,
  onSectionChange,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  alerts: FoodCostAlertDto[];
  recommendations: FoodCostRecommendationDto[];
  onSectionChange: (section: SectionId) => void;
}) {
  const normalizedQuery = query.trim().toLowerCase();
  const visibleAlerts = alerts.filter((alert) =>
    [alert.title, alert.description, alert.action]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery),
  );

  return (
    <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <Panel>
        <PanelHeader title="Cảnh báo chi phí theo thời gian thực" icon={Bell} />
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={onQueryChange}
            placeholder="Tìm cảnh báo..."
          />
        </div>
        <div className="divide-y divide-outline-variant">
          {visibleAlerts.map((alert) => (
            <div className="px-5 py-4" key={alert.id}>
              <AlertCard
                alert={alert}
                onAction={() => onSectionChange("recipe-costing")}
              />
            </div>
          ))}
          {visibleAlerts.length === 0 && (
            <p className="px-5 py-8 text-center text-sm font-semibold text-outline">
              Không có cảnh báo nào khớp từ khóa tìm kiếm.
            </p>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Khuyến nghị tối ưu 10-20% chi phí" icon={Lightbulb} />
        <div className="grid gap-3 p-5">
          {recommendations.map((rec) => (
            <RecommendationCard
              key={rec.id}
              title={rec.title}
              body={rec.body}
              saving={rec.saving}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
}

/* ==========================================================================
   WHAT-IF COST SIMULATOR MODAL (TỐI ƯU 10-20% FOOD COST)
   ========================================================================== */
function RecipeSimulatorModal({
  recipe,
  onClose,
}: {
  recipe: RecipeDto;
  onClose: () => void;
}) {
  // Simulator state: Portion reduction % on primary ingredient and Selling Price adjustment
  const [portionReductionPercent, setPortionReductionPercent] = useState<number>(10);
  const [priceAdjustmentPercent, setPriceAdjustmentPercent] = useState<number>(0);
  const [estimatedMonthlySold, setEstimatedMonthlySold] = useState<number>(500);

  // Identify highest cost ingredient
  const primaryIngredient = useMemo(() => {
    if (!recipe.ingredients?.length) return null;
    return [...recipe.ingredients].sort((a, b) => b.line_cost - a.line_cost)[0];
  }, [recipe]);

  // Calculations
  const currentCost = recipe.recipe_cost;
  const currentPrice = recipe.selling_price;
  const currentFoodCostPercent = recipe.food_cost_percent;
  const currentGrossProfit = currentPrice - currentCost;

  // Optimized values
  const primaryCostSavingPerDish = useMemo(() => {
    if (!primaryIngredient) return 0;
    return primaryIngredient.line_cost * (portionReductionPercent / 100);
  }, [primaryIngredient, portionReductionPercent]);

  const newRecipeCost = Math.max(0, currentCost - primaryCostSavingPerDish);
  const newSellingPrice = currentPrice * (1 + priceAdjustmentPercent / 100);
  const newFoodCostPercent = newSellingPrice > 0 ? (newRecipeCost / newSellingPrice) * 100 : 0;
  const newGrossProfit = newSellingPrice - newRecipeCost;

  // Cost reduction comparison
  const relativeCostReduction = currentFoodCostPercent > 0
    ? ((currentFoodCostPercent - newFoodCostPercent) / currentFoodCostPercent) * 100
    : 0;

  const monthlyProfitIncrease = (newGrossProfit - currentGrossProfit) * estimatedMonthlySold;

  return (
    <Modal
      open
      size="lg"
      title={`Mô phỏng tối ưu chi phí: ${recipe.dish}`}
      onClose={onClose}
    >
      <div className="space-y-6">
        {/* Banner tóm tắt kết quả mô phỏng */}
        <div className="rounded-xl border border-emerald-300 bg-linear-to-r from-emerald-50 to-teal-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-emerald-800">
                Hiệu quả tối ưu ước tính
              </span>
              <p className="mt-0.5 text-2xl font-bold text-emerald-950">
                Giảm {formatNumber(relativeCostReduction)}% tỷ lệ Food Cost
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-semibold text-emerald-800">
                Lợi nhuận tăng thêm / tháng
              </span>
              <p className="mt-0.5 text-xl font-bold text-emerald-700">
                +{formatVnd(monthlyProfitIncrease)}
              </p>
            </div>
          </div>
        </div>

        {/* Bảng phân rã định lượng BOM hiện tại */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-outline mb-2.5">
            Cấu trúc định lượng nguyên liệu (BOM)
          </h4>
          <div className="rounded-lg border border-outline-variant overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container-low border-b border-outline-variant font-bold text-outline">
                <tr>
                  <th className="px-3.5 py-2.5">Nguyên liệu</th>
                  <th className="px-3.5 py-2.5">Định lượng</th>
                  <th className="px-3.5 py-2.5">Đơn giá nhập</th>
                  <th className="px-3.5 py-2.5">Thành tiền</th>
                  <th className="px-3.5 py-2.5">Tỷ trọng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {recipe.ingredients?.map((ing) => {
                  const share = currentCost > 0 ? (ing.line_cost / currentCost) * 100 : 0;
                  const isPrimary = ing.ingredient_id === primaryIngredient?.ingredient_id;

                  return (
                    <tr
                      key={ing.ingredient_id}
                      className={cn(
                        "font-semibold",
                        isPrimary && "bg-amber-50/60 font-bold",
                      )}
                    >
                      <td className="px-3.5 py-2.5">
                        {ing.ingredient_name}
                        {isPrimary && (
                          <span className="ml-1.5 rounded bg-amber-200 px-1.5 py-0.2 text-[10px] text-amber-900">
                            Nguyên liệu chính
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {ing.quantity} {ing.unit_symbol}
                      </td>
                      <td className="px-3.5 py-2.5">{formatVnd(ing.unit_cost)}</td>
                      <td className="px-3.5 py-2.5 text-on-surface">
                        {formatVnd(ing.line_cost)}
                      </td>
                      <td className="px-3.5 py-2.5 text-outline">
                        {formatNumber(share)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Thanh điều khiển Mô phỏng What-If */}
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wide text-on-surface flex items-center gap-1.5">
            <Sliders className="h-4 w-4 text-primary" />
            Điều chỉnh tham số mô phỏng thực tế
          </h4>

          {/* Slider 1: Giảm định lượng nguyên liệu chính */}
          {primaryIngredient && (
            <div>
              <div className="flex justify-between text-xs font-bold text-on-surface mb-1.5">
                <span>
                  1. Cân đối định lượng {primaryIngredient.ingredient_name}:
                </span>
                <span className="text-primary font-bold">
                  Giảm {portionReductionPercent}% (bớt {formatNumber(primaryIngredient.quantity * (portionReductionPercent / 100), 3)} {primaryIngredient.unit_symbol})
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="25"
                step="5"
                value={portionReductionPercent}
                onChange={(e) => setPortionReductionPercent(Number(e.target.value))}
                className="w-full accent-primary h-2 bg-surface-container-low rounded-lg cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-outline">
                Ví dụ: Cắt steak từ 280g xuống 252g (giảm 10%), khách hầu như không nhận ra nhưng tiết kiệm ngay {formatVnd(primaryCostSavingPerDish)}/đĩa!
              </p>
            </div>
          )}

          {/* Slider 2: Điều chỉnh giá bán */}
          <div>
            <div className="flex justify-between text-xs font-bold text-on-surface mb-1.5">
              <span>2. Điều chỉnh giá bán đề xuất:</span>
              <span className="text-emerald-600 font-bold">
                {priceAdjustmentPercent > 0 ? `+${priceAdjustmentPercent}%` : "Giữ nguyên"} ({formatVnd(newSellingPrice)})
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="15"
              step="2.5"
              value={priceAdjustmentPercent}
              onChange={(e) => setPriceAdjustmentPercent(Number(e.target.value))}
              className="w-full accent-emerald-600 h-2 bg-surface-container-low rounded-lg cursor-pointer"
            />
          </div>

          {/* Ước tính số lượng đĩa bán / tháng */}
          <div>
            <label className="block text-xs font-bold text-on-surface mb-1">
              Ước tính sản lượng tiêu thụ / tháng (đĩa):
            </label>
            <input
              type="number"
              min="50"
              step="50"
              value={estimatedMonthlySold}
              onChange={(e) => setEstimatedMonthlySold(Math.max(1, Number(e.target.value)))}
              className="w-48 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface outline-none"
            />
          </div>
        </div>

        {/* Bảng so sánh Trước & Sau khi tối ưu */}
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg border border-outline-variant p-3.5 bg-surface-container-lowest text-xs">
            <span className="font-bold text-outline uppercase text-[10px]">Hiện tại</span>
            <div className="mt-2 space-y-1">
              <p className="flex justify-between">
                <span>Giá bán:</span> <strong>{formatVnd(currentPrice)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Giá vốn BOM:</span> <strong>{formatVnd(currentCost)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Lãi gộp:</span> <strong>{formatVnd(currentGrossProfit)}</strong>
              </p>
              <p className="flex justify-between text-red-600 font-bold">
                <span>% Food Cost:</span> <span>{formatNumber(currentFoodCostPercent)}%</span>
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-300 p-3.5 bg-emerald-50/60 text-xs">
            <span className="font-bold text-emerald-800 uppercase text-[10px]">Sau khi tối ưu</span>
            <div className="mt-2 space-y-1">
              <p className="flex justify-between">
                <span>Giá bán mới:</span> <strong>{formatVnd(newSellingPrice)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Giá vốn mới:</span> <strong>{formatVnd(newRecipeCost)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Lãi gộp mới:</span> <strong>{formatVnd(newGrossProfit)}</strong>
              </p>
              <p className="flex justify-between text-emerald-700 font-bold">
                <span>% Food Cost mới:</span> <span>{formatNumber(newFoodCostPercent)}%</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <ActionButton onClick={onClose}>Đóng</ActionButton>
          <ActionButton tone="primary" onClick={onClose}>
            Áp dụng công thức này vào thực đơn
          </ActionButton>
        </div>
      </div>
    </Modal>
  );
}

/* ==========================================================================
   UI HELPER COMPONENTS (Compliant with AGENTS.md & Inventory design tokens)
   ========================================================================== */
function ActionItem({
  body,
  cta,
  onClick,
  title,
  tone,
}: {
  body: string;
  cta: string;
  onClick: () => void;
  title: string;
  tone: "danger" | "warning";
}) {
  return (
    <article className="flex gap-3 px-5 py-4">
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
          tone === "danger"
            ? "bg-error-container text-error"
            : "bg-amber-50 text-amber-600",
        )}
      >
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-on-surface">{title}</h3>
        <p className="mt-1 text-xs font-semibold leading-5 text-outline">
          {body}
        </p>
      </div>
      <ActionButton className="self-center" onClick={onClick}>{cta}</ActionButton>
    </article>
  );
}

function AlertCard({
  alert,
  onAction,
}: {
  alert: FoodCostAlertDto;
  onAction: () => void;
}) {
  return (
    <article className="flex gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-4">
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
          alert.severity === "critical"
            ? "bg-error-container text-error"
            : alert.severity === "warning"
              ? "bg-amber-50 text-amber-600"
              : "bg-primary-fixed text-primary",
        )}
      >
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-on-surface">{alert.title}</h3>
        <p className="mt-1 text-xs font-semibold leading-5 text-outline">
          {alert.description}
        </p>
        <p className="mt-2 text-xs font-bold text-red-600">
          Tác động thất thoát: {formatVnd(alert.cost_impact)}
        </p>
      </div>
      <ActionButton className="shrink-0 self-center" onClick={onAction}>
        {alert.action || "Xử lý ngay"}
      </ActionButton>
    </article>
  );
}

function RecommendationCard({
  body,
  title,
  saving,
}: {
  body: string;
  title: string;
  saving: number;
}) {
  return (
    <article className="rounded-lg border border-outline-variant p-4 bg-surface-container-lowest">
      <h3 className="text-sm font-bold text-on-surface">{title}</h3>
      <p className="mt-1 text-xs font-semibold leading-5 text-outline">
        {body}
      </p>
      <p className="mt-2 text-xs font-bold text-emerald-600">
        Cơ hội cắt giảm: {formatVnd(saving)} / tháng
      </p>
    </article>
  );
}

function MetricCard({
  icon: Icon,
  label,
  tone = "good",
  value,
  helper,
}: {
  icon: LucideIcon;
  label: string;
  tone?: "good" | "warning" | "danger" | "info";
  value: string;
  helper: string;
}) {
  return (
    <article className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 shadow-(--shadow-level-1)">
      <div
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-lg",
          tone === "good" && "bg-emerald-50 text-emerald-600",
          tone === "warning" && "bg-amber-50 text-amber-600",
          tone === "danger" && "bg-error-container text-error",
          tone === "info" && "bg-primary-fixed text-primary",
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-4 text-xs font-bold text-outline">{label}</p>
      <p className="mt-2 text-xl font-bold leading-none text-on-surface">
        {value}
      </p>
      <span className="mt-3 inline-flex rounded-full bg-surface-container-low px-2.5 py-1 text-[11px] font-bold text-on-surface-variant">
        {helper}
      </span>
    </article>
  );
}
