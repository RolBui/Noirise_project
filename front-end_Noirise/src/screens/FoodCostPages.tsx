"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
} from "@noirise/ui";
import {
  AlertTriangle,
  ArrowDownAZ,
  ArrowDownRight,
  ArrowUpAZ,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  DollarSign,
  Download,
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
  Settings,
  Sliders,
  Target,
  Trash2,
  TrendingUp,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  activateRecipe,
  getFoodCostOverview,
  getLatestMLRun,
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
  listMLAnomalies,
  listRecipes,
  listWasteRecords,
  updateFoodCostTarget,
  type FoodCostAlertDto,
  type FoodCostOverviewDto,
  type FoodCostRecommendationDto,
  type FoodCostVarianceDto,
  type IngredientDto,
  type MenuCategoryDto,
  type MenuItemDto,
  type MLAnomalyAlertDto,
  type MLRunDto,
  type RecipeDto,
  type UnitDto,
  type WasteRecordDto,
} from "../lib/api";
import { cn } from "../lib/utils";
import { useClientPagination } from "../lib/pagination";
import { Pagination } from "@/src/components/ui/app-pagination";
import {
  DateRangePicker,
  type DateRangeValue,
} from "@/src/components/ui/date-range-picker";
import {
  KPI_PALETTES,
  MetricSparklineCard,
} from "@/src/components/MetricSparklineCard";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";

type SectionId =
  | "food-cost-dashboard"
  | "recipe-costing"
  | "variance"
  | "waste-impact"
  | "cost-alerts";

const routeMap: Record<SectionId, string> = {
  "food-cost-dashboard": "/admin/food-cost",
  "recipe-costing": "/admin/food-cost/recipes",
  variance: "/admin/food-cost/variance",
  "waste-impact": "/admin/food-cost/waste",
  "cost-alerts": "/admin/food-cost/alerts",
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
  "food-cost-dashboard": { title: "Phân tích Food Cost & Chi phí" },
  "recipe-costing": { title: "Công thức định lượng món (BOM)" },
  variance: { title: "Đối soát tiêu hao nguyên liệu" },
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

const vietnamDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const vietnamDateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

function formatViYmd(value: string) {
  const [y, m, d] = value.split("-");
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}`;
}

function vietnamDateKey(value: string) {
  const parts = vietnamDateFormatter.formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function formatVietnamDateTime(value: string) {
  return vietnamDateTimeFormatter.format(new Date(value));
}

interface FoodCostStatus {
  label: string;
  tone: "success" | "danger";
  difference: number;
}

function getFoodCostStatus(recipe: RecipeDto): FoodCostStatus {
  const target = recipe.target_food_cost_percent ?? 30;
  const difference = recipe.food_cost_percent - target;
  return difference > 0
    ? { label: "Vượt mục tiêu", tone: "danger", difference }
    : { label: "Trong mục tiêu", tone: "success", difference: Math.abs(difference) };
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
  const [range, setRange] = useState<"7d" | "30d" | "1y">("7d");
  const [varianceDateRange, setVarianceDateRange] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live state
  const [overview, setOverview] = useState<FoodCostOverviewDto | null>(null);
  const [recipes, setRecipes] = useState<RecipeDto[]>([]);
  const [variances, setVariances] = useState<FoodCostVarianceDto[]>([]);
  const [wasteRecords, setWasteRecords] = useState<WasteRecordDto[]>([]);
  const [alerts, setAlerts] = useState<FoodCostAlertDto[]>([]);
  const [mlAnomalies, setMlAnomalies] = useState<MLAnomalyAlertDto[]>([]);
  const [latestMlRun, setLatestMlRun] = useState<MLRunDto | null>(null);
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
        fetchedMlAnomalies,
        fetchedMlRun,
      ] = await Promise.allSettled([
        getFoodCostOverview(),
        listRecipes(),
        listFoodCostVariances(
          initialSection === "variance"
            ? {
                dateFrom: varianceDateRange.from,
                dateTo: varianceDateRange.to ?? varianceDateRange.from,
              }
            : undefined,
        ),
        needsWasteRecords ? listWasteRecords() : Promise.resolve([] as WasteRecordDto[]),
        listFoodCostAlerts(),
        listFoodCostRecommendations(),
        listMLAnomalies(),
        getLatestMLRun(),
      ]);

      if (fetchedOverview.status === "fulfilled" && fetchedOverview.value) {
        setOverview(fetchedOverview.value);
      }
      setRecipes(fetchedRecipes.status === "fulfilled" ? fetchedRecipes.value : []);

      setVariances(fetchedVariances.status === "fulfilled" ? fetchedVariances.value : []);

      setWasteRecords(fetchedWaste.status === "fulfilled" ? fetchedWaste.value : []);

      setAlerts(fetchedAlerts.status === "fulfilled" ? fetchedAlerts.value : []);

      setRecommendations(fetchedRecs.status === "fulfilled" ? fetchedRecs.value : []);
      setMlAnomalies(fetchedMlAnomalies.status === "fulfilled" ? fetchedMlAnomalies.value : []);
      setLatestMlRun(fetchedMlRun.status === "fulfilled" ? fetchedMlRun.value : null);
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
  }, [initialSection, varianceDateRange.from, varianceDateRange.to]);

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

  const exportFoodCostReport = useCallback(() => {
    const header = ["Món ăn", "Nhóm món", "Giá bán (VND)", "Giá vốn BOM (VND)", "Food Cost (%)", "Mục tiêu (%)"];
    const rows = recipes.map((recipe) => [
      `"${recipe.dish.replace(/"/g, '""')}"`,
      `"${recipe.category.replace(/"/g, '""')}"`,
      recipe.selling_price,
      recipe.recipe_cost,
      recipe.food_cost_percent.toFixed(1),
      recipe.target_food_cost_percent.toFixed(1),
    ]);
    const csvContent =
      "\uFEFF" + [header.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bao-cao-food-cost-${range}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất báo cáo Food Cost.");
  }, [recipes, range]);

  const defaultTargetFoodCost = overview?.default_target_food_cost_percent ?? 30;

  const handleUpdateDefaultTarget = useCallback(
    async (targetPercent: number) => {
      try {
        await updateFoodCostTarget(targetPercent);
        await loadData();
        toast.success(
          `Đã cập nhật mục tiêu Food Cost chuẩn: ${formatNumber(targetPercent)}%.`,
        );
      } catch (caughtError) {
        const msg =
          caughtError instanceof Error
            ? caughtError.message
            : "Không thể cập nhật mục tiêu Food Cost.";
        toast.error(msg);
        throw caughtError;
      }
    },
    [loadData],
  );

  const recipeCostingElement = (
    <RecipeCostingScreen
      query={query}
      onQueryChange={setQuery}
      recipes={recipes}
      onOpenSimulator={handleOpenSimulator}
      onActivate={handleActivateRecipe}
      onEdit={handleEditRecipe}
      onDelete={handleDeleteRecipe}
    />
  );

  const mergedAlerts = useMemo<FoodCostAlertDto[]>(() => {
    const anomalyAlerts: FoodCostAlertDto[] = mlAnomalies.map((item) => ({
      id: `ml-${item.id}`,
      severity: item.severity === "critical" ? "critical" : "warning",
      title: `[Phát hiện bất thường] ${item.ingredient_name}`,
      description: `Lượng tiêu hao thực tế (${formatNumber(item.actual_usage, 2)}) lệch +${formatNumber(item.variance_qty, 2)} so với lý thuyết (${formatNumber(item.theoretical_usage, 2)}) · z-score ${formatNumber(item.z_score, 2)} (${item.detector}).`,
      cost_impact: item.variance_cost,
      action: "Đối soát nguyên liệu",
      status: item.is_resolved ? "resolved" : "open",
      created_at: item.created_at ?? item.detected_date ?? new Date().toISOString(),
    }));
    return [...anomalyAlerts, ...alerts];
  }, [alerts, mlAnomalies]);

  const mlStatusSummary = useMemo(() => {
    if (!latestMlRun) return null;
    const updatedAt = latestMlRun.finished_at ?? latestMlRun.started_at;
    const timeText = updatedAt ? formatVietnamDateTime(updatedAt) : "";
    const tierEntries = Object.entries(latestMlRun.tier_summary ?? {});
    const tierLabelMap: Record<string, string> = {
      tier_1_baseline: "Cơ bản",
      tier_2_seasonal: "Theo mùa",
      tier_3_lgbm: "LightGBM",
    };
    const tierText = tierEntries.length
      ? tierEntries
          .map(([key, count]) => `${tierLabelMap[key] ?? key}: ${count}`)
          .join(" · ")
      : "Chưa có dữ liệu dự báo";
    return `Dự báo cập nhật ${timeText} (${tierText})`;
  }, [latestMlRun]);

  const content = {
    "food-cost-dashboard": (
      <FoodCostDashboard
        recipes={recipes}
        variances={variances}
        wasteRecords={wasteRecords}
        alerts={mergedAlerts}
        recommendations={recommendations}
        range={range}
        defaultTargetFoodCost={defaultTargetFoodCost}
        onSaveDefaultTarget={handleUpdateDefaultTarget}
        onSectionChange={handleSectionChange}
        onOpenSimulator={handleOpenSimulator}
        onActivate={handleActivateRecipe}
        onEdit={handleEditRecipe}
        onDelete={handleDeleteRecipe}
      />
    ),
    "recipe-costing": recipeCostingElement,
    variance: (
      <VarianceScreen
        variances={variances}
        dateRange={varianceDateRange}
        onDateRangeChange={setVarianceDateRange}
      />
    ),
    "waste-impact": <WasteImpactScreen wasteRecords={wasteRecords} />,
    "cost-alerts": (
      <AlertsScreen
        query={query}
        onQueryChange={setQuery}
        alerts={mergedAlerts}
        recommendations={recommendations}
        onSectionChange={handleSectionChange}
      />
    ),
  }[initialSection];

  const actions =
    initialSection === "food-cost-dashboard" ? (
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-36">
          <SelectInput
            value={range}
            onChange={(event) => setRange(event.target.value as "7d" | "30d" | "1y")}
            aria-label="Khoảng thời gian phân tích"
          >
            <option value="7d">7 ngày qua</option>
            <option value="30d">30 ngày qua</option>
            <option value="1y">1 năm qua</option>
          </SelectInput>
        </div>
        <ActionButton variant="primary" onClick={exportFoodCostReport}>
          <Download className="h-4 w-4" />
          Xuất
        </ActionButton>
      </div>
    ) : initialSection === "recipe-costing" ? (
      <ActionButton variant="primary" onClick={() => void openRecipeEditor()}>
        <Plus className="h-4 w-4" />
        Tạo công thức
      </ActionButton>
    ) : null;

  const innerContent = (
    <div className="space-y-6">
      {initialSection === "food-cost-dashboard" && mlStatusSummary ? (
        <div className="flex items-center justify-end text-xs font-medium text-on-surface-variant">
          <span className="rounded-[6px] border border-outline-variant bg-surface-container-lowest px-2.5 py-1">
            {mlStatusSummary}
          </span>
        </div>
      ) : null}
      {content}

      {/* Recipe Detail & What-If Cost Simulator Modal */}
      {selectedRecipeForModal && (
        <RecipeSimulatorModal
          recipe={selectedRecipeForModal}
          onClose={() => setSelectedRecipeForModal(null)}
          onEditRecipe={(recipe) => {
            setSelectedRecipeForModal(null);
            void handleEditRecipe(recipe);
          }}
        />
      )}
      {isRecipeEditorOpen ? (
        <RecipeEditorModal
          recipe={editingRecipe}
          defaultTargetFoodCost={defaultTargetFoodCost}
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
  );

  if (initialSection === "cost-alerts") {
    return <div className="kf-page-shell">{innerContent}</div>;
  }

  return (
    <PageShell title={screenConfig[initialSection].title} actions={actions}>
      {innerContent}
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
  defaultTargetFoodCost = 30,
  ingredients,
  units,
  menuCategories,
  menuItems,
  onClose,
  onSaved,
}: {
  recipe?: RecipeDto | null;
  defaultTargetFoodCost?: number;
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
  const [targetCost, setTargetCost] = useState(
    recipe ? String(recipe.target_food_cost_percent ?? defaultTargetFoodCost) : String(defaultTargetFoodCost),
  );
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
    const wastePercent = Math.min(Math.max(Number(line.wastePercent) || 0, 0), 99.99);
    const requiredStockQuantity = recipeQuantityInBaseUnit(line) / (1 - wastePercent / 100);
    return total + unitCost * requiredStockQuantity;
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
        target_food_cost_percent: Number(targetCost) || defaultTargetFoodCost,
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
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-surface-container-low"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectMenuItem(item)}
                  >
                    <span className="min-w-0 truncate text-[13px] font-medium leading-5 text-on-surface">{item.name}</span>
                    <span className="shrink-0 text-[11px] leading-4 text-outline">{item.category || "Chưa phân nhóm"} · {formatVnd(item.selling_price)}</span>
                  </button>
                )) : (
                  <p className="px-3 py-1.5 text-[13px] leading-5 text-outline">Không tìm thấy món phù hợp trong thực đơn.</p>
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
                          <button key={ingredient.id} type="button" role="option" className="flex w-full items-center px-3 py-1.5 text-left hover:bg-surface-container-low" onMouseDown={(event) => event.preventDefault()} onClick={() => selectIngredient(index, ingredient)}>
                            <span className="min-w-0 truncate text-[13px] font-medium leading-5 text-on-surface">{ingredient.name}</span>
                          </button>
                        )) : <p className="px-3 py-1.5 text-[13px] leading-5 text-outline">Không tìm thấy nguyên liệu phù hợp.</p>}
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
const TARGET_GAUGE_MIN = 10;
const TARGET_GAUGE_MAX = 60;
const TARGET_GAUGE_TICKS = Array.from({ length: 25 }, (_, index) => index);

function FoodCostDashboard({
  recipes,
  variances,
  wasteRecords,
  alerts,
  recommendations,
  range,
  defaultTargetFoodCost = 30,
  onSaveDefaultTarget,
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
  range: "7d" | "30d" | "1y";
  defaultTargetFoodCost?: number;
  onSaveDefaultTarget: (targetPercent: number) => Promise<void>;
  onSectionChange: (section: SectionId) => void;
  onOpenSimulator: (recipe: RecipeDto) => void;
  onActivate?: (recipe: RecipeDto) => void;
  onEdit?: (recipe: RecipeDto) => void;
  onDelete?: (recipe: RecipeDto) => void;
}) {
  const [recipeFilter, setRecipeFilter] = useState<"all" | "over">("all");
  const [isTargetGaugeOpen, setIsTargetGaugeOpen] = useState(false);
  const [draftTarget, setDraftTarget] = useState<number | null>(null);
  const isSavingTargetRef = useRef(false);

  const liveTarget = draftTarget ?? defaultTargetFoodCost;
  const isTargetAdjusted =
    draftTarget !== null && Math.abs(draftTarget - defaultTargetFoodCost) >= 0.1;

  const commitTargetChange = useCallback(
    async (candidate?: number) => {
      const nextValue = Number((candidate ?? liveTarget).toFixed(1));
      if (
        isSavingTargetRef.current ||
        Math.abs(nextValue - defaultTargetFoodCost) < 0.1
      ) {
        return;
      }
      isSavingTargetRef.current = true;
      try {
        await onSaveDefaultTarget(nextValue);
        setDraftTarget(null);
      } finally {
        isSavingTargetRef.current = false;
      }
    },
    [defaultTargetFoodCost, liveTarget, onSaveDefaultTarget],
  );

  const handleToggleTargetGauge = () => {
    if (isTargetGaugeOpen) {
      setIsTargetGaugeOpen(false);
      void commitTargetChange();
      return;
    }
    setDraftTarget(defaultTargetFoodCost);
    setIsTargetGaugeOpen(true);
  };

  const effectiveTargetFor = useCallback(
    (recipe: RecipeDto) =>
      isTargetAdjusted || isTargetGaugeOpen
        ? liveTarget
        : (recipe.target_food_cost_percent ?? defaultTargetFoodCost),
    [defaultTargetFoodCost, isTargetAdjusted, isTargetGaugeOpen, liveTarget],
  );
  const filteredWasteRecords = useMemo(() => {
    const now = Date.now();
    const days = range === "7d" ? 7 : range === "30d" ? 30 : 365;
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    return wasteRecords.filter((record) => {
      const time = Date.parse(record.created_at);
      return Number.isNaN(time) ? true : time >= cutoff;
    });
  }, [wasteRecords, range]);

  const totalWaste = useMemo(
    () => filteredWasteRecords.reduce((sum, record) => sum + (record.total_cost || 0), 0),
    [filteredWasteRecords],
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
        (recipe) => recipe.food_cost_percent > effectiveTargetFor(recipe),
      ),
    [effectiveTargetFor, recipes],
  );

  const bestMarginRecipe = useMemo(() => {
    return recipes.reduce(
      (best, r) => {
        const margin = r.selling_price - r.recipe_cost;
        return margin > best.margin ? { dish: r.dish, margin } : best;
      },
      { dish: recipes.length ? "Chưa có" : "Chưa có công thức", margin: 0 },
    );
  }, [recipes]);

  const foodCostGroups = useMemo(() => ({
    overTarget: recipes.filter((recipe) => recipe.food_cost_percent > effectiveTargetFor(recipe)),
    withinTarget: recipes.filter((recipe) => recipe.food_cost_percent <= effectiveTargetFor(recipe)),
  }), [effectiveTargetFor, recipes]);

  const avgTargetFoodCost = useMemo(() => {
    if (isTargetAdjusted || isTargetGaugeOpen || !recipes.length) {
      return Number(liveTarget.toFixed(1));
    }
    return Number(
      (
        recipes.reduce((sum, r) => sum + (r.target_food_cost_percent ?? defaultTargetFoodCost), 0) /
        recipes.length
      ).toFixed(1),
    );
  }, [defaultTargetFoodCost, isTargetAdjusted, isTargetGaugeOpen, liveTarget, recipes]);

  const clampedGaugeTarget = Math.min(
    TARGET_GAUGE_MAX,
    Math.max(TARGET_GAUGE_MIN, liveTarget),
  );
  const gaugeProgressPercent =
    ((clampedGaugeTarget - TARGET_GAUGE_MIN) / (TARGET_GAUGE_MAX - TARGET_GAUGE_MIN)) *
    100;

  const chartData = useMemo(() => {
    const now = new Date();
    const targetFoodCost = avgTargetFoodCost;
    const baseFoodCost = Number(averageFoodCost.toFixed(1));

    if (range === "1y") {
      return Array.from({ length: 12 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const wasteCost = filteredWasteRecords
          .filter((record) => record.created_at.startsWith(key))
          .reduce((sum, record) => sum + (record.total_cost || 0), 0);
        return {
          label: `${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`,
          foodCost: baseFoodCost,
          targetCost: Number(targetFoodCost.toFixed(1)),
          wasteCost,
        };
      });
    }

    const totalDays = range === "7d" ? 7 : 30;
    return Array.from({ length: totalDays }, (_, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - (totalDays - 1 - index));
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const wasteCost = filteredWasteRecords
        .filter((record) => record.created_at.startsWith(key))
        .reduce((sum, record) => sum + (record.total_cost || 0), 0);
      return {
        label: `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`,
        foodCost: baseFoodCost,
        targetCost: Number(targetFoodCost.toFixed(1)),
        wasteCost,
      };
    });
  }, [averageFoodCost, avgTargetFoodCost, filteredWasteRecords, range]);

  const rangeLabel = range === "7d" ? "7 ngày qua" : range === "30d" ? "30 ngày qua" : "1 năm qua";
  const targetChartData = useMemo(() => {
    return [...recipes]
      .sort((a, b) => b.food_cost_percent - a.food_cost_percent)
      .slice(0, 6)
      .map((recipe) => {
        const target = effectiveTargetFor(recipe);
        return {
          id: recipe.id,
          name: recipe.dish.length > 14 ? `${recipe.dish.slice(0, 14)}…` : recipe.dish,
          fullName: recipe.dish,
          foodCost: Number(recipe.food_cost_percent.toFixed(1)),
          target: Number(target.toFixed(1)),
          recipeCost: recipe.recipe_cost,
          isOver: recipe.food_cost_percent > target,
          recipe,
        };
      });
  }, [effectiveTargetFor, recipes]);
  const dashboardTableRecipes = useMemo(() => {
    const source =
      recipeFilter === "over" ? foodCostGroups.overTarget : recipes;
    return [...source]
      .sort((a, b) => b.food_cost_percent - a.food_cost_percent)
      .slice(0, 4);
  }, [recipeFilter, foodCostGroups.overTarget, recipes]);
  void alerts;

  return (
    <>
      {/* 4 Metric KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          trend={recipes.length ? recipes.map((recipe) => recipe.food_cost_percent) : [0]}
          label="Food cost trung bình"
          value={`${formatNumber(averageFoodCost)}%`}
          helper={
            recipes.length
              ? `${highCostRecipes.length} món vượt mục tiêu (${formatNumber(avgTargetFoodCost)}%)`
              : `Mục tiêu chuẩn: ${formatNumber(avgTargetFoodCost)}%`
          }
          tone={highCostRecipes.length > 0 ? "warning" : "good"}
        />
        <MetricCard
          trend={recipes.length ? recipes.map((recipe) => recipe.selling_price - recipe.recipe_cost) : [0]}
          label="Món lãi gộp cao nhất"
          value={bestMarginRecipe.dish}
          helper={recipes.length ? `Lãi gộp ${formatVnd(bestMarginRecipe.margin)}/phần` : "Tạo công thức để theo dõi lãi gộp"}
          tone="good"
        />
        <MetricCard
          trend={variances.length ? variances.map((variance) => variance.variance_cost) : [0]}
          label="Thất thoát Actual vs Theory"
          value={formatVnd(totalVarianceCost)}
          helper={`${variances.length} nguyên liệu lệch bốc tay`}
          tone="danger"
        />
        <MetricCard
          trend={filteredWasteRecords.length ? filteredWasteRecords.map((record) => record.total_cost) : [0]}
          label="Hao hụt rác & hỏng"
          value={formatVnd(totalWaste)}
          helper={`${filteredWasteRecords.length} phiếu hao hụt (${rangeLabel})`}
          tone={totalWaste > 1000000 ? "danger" : "warning"}
        />
      </section>

      {/* Hàng 2 cột (7:5) — Biểu đồ xu hướng & Biểu đồ cột so sánh mục tiêu */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Panel className="xl:col-span-7">
          <PanelHeader
            icon={BarChart3}
            title={`Xu hướng Food Cost & Hao hụt (${rangeLabel})`}
            action={
              <div className="flex min-h-8 items-center justify-end gap-1.5">
                <span
                  className={cn(
                    "overflow-hidden whitespace-nowrap text-xs font-medium text-on-surface-variant transition-all duration-300 ease-out",
                    isTargetGaugeOpen ? "max-w-0 opacity-0" : "max-w-[140px] opacity-100",
                  )}
                >
                  Mục tiêu:{" "}
                  <strong className="font-bold text-on-surface">
                    {formatNumber(avgTargetFoodCost)}%
                  </strong>
                </span>

                <div
                  aria-hidden={!isTargetGaugeOpen}
                  className={cn(
                    "shrink-0 overflow-hidden transition-[width,opacity] duration-300 ease-out",
                    isTargetGaugeOpen
                      ? "w-[216px] opacity-100 sm:w-[244px]"
                      : "pointer-events-none w-0 opacity-0",
                  )}
                >
                  <div className="relative flex h-8 w-[216px] select-none items-center rounded-[6px] border border-outline-variant/80 bg-slate-100/90 px-2 sm:w-[244px]">
                    <div className="flex w-full items-center justify-between">
                      {TARGET_GAUGE_TICKS.map((tickIndex) => {
                        const isMajor = tickIndex % 6 === 0;
                        return (
                          <span
                            key={tickIndex}
                            className={cn(
                              "w-[2px] rounded-[1px] bg-slate-300",
                              isMajor ? "h-4" : "h-2.5",
                            )}
                          />
                        );
                      })}
                    </div>
                    <div
                      className="pointer-events-none absolute inset-y-0.5 left-0.5 flex items-center justify-end rounded-[5px] bg-gradient-to-r from-blue-500 to-blue-600 pr-1.5 shadow-xs"
                      style={{
                        width: `max(54px, calc(${gaugeProgressPercent}% - 4px))`,
                      }}
                    >
                      <span className="text-[11px] font-bold tabular-nums text-white">
                        {formatNumber(liveTarget)}%
                      </span>
                      <span className="ml-1.5 h-4 w-[2.5px] rounded-[1px] bg-white/95" />
                    </div>
                    <input
                      type="range"
                      min={TARGET_GAUGE_MIN}
                      max={TARGET_GAUGE_MAX}
                      step={0.5}
                      tabIndex={isTargetGaugeOpen ? 0 : -1}
                      value={clampedGaugeTarget}
                      onChange={(event) => setDraftTarget(Number(event.target.value))}
                      onMouseUp={() => void commitTargetChange()}
                      onTouchEnd={() => void commitTargetChange()}
                      onKeyUp={(event) => {
                        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                          void commitTargetChange();
                        }
                      }}
                      aria-label="Kéo để chỉnh mục tiêu Food Cost (%)"
                      className="absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleTargetGauge}
                  aria-expanded={isTargetGaugeOpen}
                  title={
                    isTargetGaugeOpen
                      ? "Đóng thanh điều chỉnh mục tiêu"
                      : "Chỉnh mục tiêu Food Cost (%)"
                  }
                  aria-label="Chỉnh mục tiêu Food Cost"
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] transition-colors",
                    isTargetGaugeOpen
                      ? "bg-blue-50 text-blue-600"
                      : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface",
                  )}
                >
                  <Settings
                    className={cn(
                      "h-4 w-4 transition-transform duration-300 ease-out",
                      isTargetGaugeOpen ? "rotate-180" : "rotate-0",
                    )}
                  />
                </button>
              </div>
            }
          />
          <div className="px-3 py-4">
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="foodCostGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#374151" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    unit="%"
                    tick={{ fontSize: 11, fill: "#374151" }}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickFormatter={(value: number) => `${Math.round(value / 1000)}k`}
                    tick={{ fontSize: 11, fill: "#374151" }}
                    axisLine={false}
                    tickLine={false}
                    width={26}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      borderRadius: "6px",
                      borderColor: "#e2e8f0",
                      fontSize: "12px",
                    }}
                    formatter={(value: unknown, name: unknown) => {
                      const numeric = Number(value ?? 0);
                      if (name === "foodCost") return [`${formatNumber(numeric)}%`, "Food Cost TB"];
                      if (name === "targetCost") return [`${formatNumber(numeric)}%`, "Mục tiêu"];
                      return [formatVnd(numeric), "Hao hụt"];
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="foodCost"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fill="url(#foodCostGradient)"
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="targetCost"
                    stroke="#16a34a"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                    isAnimationActive={false}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="wasteCost"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-outline-variant pt-3 text-xs font-medium text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                Food Cost TB ({formatNumber(averageFoodCost)}%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Mục tiêu ({formatNumber(avgTargetFoodCost)}%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Hao hụt ({formatVnd(totalWaste)})
              </span>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader
            icon={Target}
            title="Food Cost vs Mục tiêu"
            action={
              <div className="flex items-center gap-1.5">
                <span className="rounded-[6px] bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                  {foodCostGroups.overTarget.length} vượt
                </span>
                <span className="rounded-[6px] bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {foodCostGroups.withinTarget.length} đạt
                </span>
              </div>
            }
          />
          <div className="px-3 py-4">
            {targetChartData.length > 0 ? (
              <>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={targetChartData}
                      margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
                      barSize={20}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#374151" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        unit="%"
                        tick={{ fontSize: 11, fill: "#374151" }}
                        axisLine={false}
                        tickLine={false}
                        width={32}
                        domain={[0, (dataMax: number) => Math.max(45, Math.ceil(dataMax / 10) * 10)]}
                      />
                      <RechartsTooltip
                        shared={false}
                        cursor={false}
                        contentStyle={{
                          borderRadius: "6px",
                          borderColor: "#e2e8f0",
                          fontSize: "12px",
                        }}
                        formatter={(value: unknown, _name: unknown, props: { payload?: { target?: number; recipeCost?: number } }) => {
                          const numeric = Number(value ?? 0);
                          const target = props?.payload?.target ?? 30;
                          const cost = props?.payload?.recipeCost ?? 0;
                          return [
                            `${formatNumber(numeric)}% (Mục tiêu ${formatNumber(target)}% · Vốn ${formatVnd(cost)})`,
                            "Food Cost",
                          ];
                        }}
                        labelFormatter={(_label, payload) =>
                          (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName ?? ""
                        }
                      />
                      <ReferenceLine
                        y={avgTargetFoodCost}
                        stroke="#16a34a"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                      />
                      <Bar
                        dataKey="foodCost"
                        radius={0}
                        className="cursor-pointer"
                        onClick={(entry) => {
                          const targetRecipe = (entry as unknown as { recipe?: RecipeDto })?.recipe;
                          if (targetRecipe) onOpenSimulator(targetRecipe);
                        }}
                      >
                        {targetChartData.map((item) => (
                          <Cell
                            key={item.id}
                            fill={item.isOver ? "#ef4444" : "#16a34a"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3 text-xs font-medium text-on-surface-variant">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                      Vượt mục tiêu
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                      Trong mục tiêu
                    </span>
                  </div>
                  <span className="text-[11px] text-outline">Bấm cột để mô phỏng</span>
                </div>
              </>
            ) : (
              <div className="flex h-60 items-center justify-center">
                <EmptyState
                  icon={Target}
                  title="Chưa có dữ liệu công thức"
                  description="Tạo công thức món để so sánh Food Cost với mục tiêu."
                />
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* Đề xuất hành động F&B ưu tiên */}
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
          {recommendations.length === 0 ? (
            <div className="[&_.kf-empty-state]:min-h-0 [&_.kf-empty-state]:px-4 [&_.kf-empty-state]:py-5">
              <EmptyState
                icon={CheckCircle2}
                title="Chưa có đề xuất mới"
                description="Đề xuất sẽ xuất hiện khi có dữ liệu cost cần xử lý."
              />
            </div>
          ) : null}
        </div>
      </Panel>

      {/* Bảng giá vốn thu gọn (Full width + lọc nhanh vượt mục tiêu) */}
      <Panel>
        <PanelHeader
          icon={UtensilsCrossed}
          title="Món cần xem lại cost & mô phỏng"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-[6px] border border-outline-variant bg-surface-container-low p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRecipeFilter("all")}
                  className={cn(
                    "rounded-[4px] px-2.5 py-1 transition-colors",
                    recipeFilter === "all"
                      ? "bg-surface-container-lowest text-on-surface shadow-xs"
                      : "text-outline hover:text-on-surface",
                  )}
                >
                  Tất cả ({recipes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeFilter("over")}
                  className={cn(
                    "rounded-[4px] px-2.5 py-1 transition-colors",
                    recipeFilter === "over"
                      ? "bg-surface-container-lowest text-red-700 shadow-xs"
                      : "text-outline hover:text-on-surface",
                  )}
                >
                  Vượt mục tiêu ({foodCostGroups.overTarget.length})
                </button>
              </div>
              <ActionButton onClick={() => onSectionChange("recipe-costing")}>
                Xem toàn bộ ({recipes.length})
                <ChevronRight className="h-4 w-4" />
              </ActionButton>
            </div>
          }
        />
        <RecipeCostTable
          compact
          recipes={dashboardTableRecipes}
          onSelectRecipe={onOpenSimulator}
          onActivate={onActivate}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </Panel>

      {/* Đối soát tiêu hao nguyên liệu theo ca */}
      <Panel>
        <div className="kf-panel-header kf-panel-header--divider">
          <div className="kf-panel-header-copy">
            <div className="flex items-center gap-1.5">
              <h2 className="text-lg font-semibold text-on-surface">
                Đối soát tiêu hao nguyên liệu theo ca
              </h2>
              <div className="group relative flex items-center">
                <button
                  type="button"
                  aria-label="Thông tin đối soát tiêu hao nguyên liệu"
                  className="flex h-7 w-7 items-center justify-center rounded-[6px] text-primary transition-colors hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <Scale className="h-4 w-4" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none invisible absolute left-0 top-full z-30 mt-2 w-80 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3.5 text-left text-xs text-on-surface opacity-0 shadow-lg transition-all duration-150 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100"
                >
                  <p className="font-bold text-on-surface">Đối soát tiêu hao nguyên liệu</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-on-surface-variant">
                    Phát hiện chênh lệch giữa lượng nguyên liệu lý thuyết trừ từ POS và lượng tồn kho thực tế kiểm đếm.
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="kf-panel-header-action">
            <ActionButton onClick={() => onSectionChange("variance")}>
              Xem chi tiết
              <ChevronRight className="h-4 w-4" />
            </ActionButton>
          </div>
        </div>
        <div className="p-3">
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
                      {formatNumber(v.theoretical_usage, 3)} {v.unit_symbol}
                    </td>
                    <td className="px-5 py-3.5">
                      {formatNumber(v.actual_usage, 3)} {v.unit_symbol}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={cn(
                        "font-bold",
                        v.variance_qty > 0 ? "text-red-600" : "text-emerald-600",
                      )}>
                        {v.variance_qty > 0 ? `+${formatNumber(v.variance_qty, 3)}` : formatNumber(v.variance_qty, 3)} {v.unit_symbol} ({formatNumber(v.variance_percent)}%)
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
                {variances.length === 0 ? (
                  <tr>
                    <td className="px-5 py-7 text-center" colSpan={6}>
                      <div className="[&_.kf-empty-state]:min-h-0 [&_.kf-empty-state]:px-3 [&_.kf-empty-state]:py-1">
                        <EmptyState
                          icon={Scale}
                          title="Chưa có dữ liệu đối soát"
                          description="Cần có đơn hàng đã ghi nhận tiêu hao và kết quả kiểm kê kho trong cùng kỳ."
                        />
                      </div>
                    </td>
                  </tr>
                ) : null}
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
        resetKey={query}
        onSelectRecipe={onOpenSimulator}
        onActivate={onActivate}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </Panel>
  );
}

function RecipeCostTable({
  compact = false,
  recipes: rows,
  resetKey,
  onSelectRecipe,
  onActivate,
  onEdit,
  onDelete,
}: {
  compact?: boolean;
  recipes: RecipeDto[];
  resetKey?: string;
  onSelectRecipe: (recipe: RecipeDto) => void;
  onActivate?: (recipe: RecipeDto) => void;
  onEdit?: (recipe: RecipeDto) => void;
  onDelete?: (recipe: RecipeDto) => void;
}) {
  const {
    page,
    totalPages,
    pageItems,
    setPage,
  } = useClientPagination(rows);

  useEffect(() => {
    setPage(1);
  }, [resetKey, setPage]);

  return (
    <>
    <DataTableFrame className="mx-3 mb-3 mt-3">
      <table className="w-full min-w-[980px] text-left">
        <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
          <tr>
            <th className="px-5 py-4">Tên món</th>
            <th className="px-5 py-4">Nhóm món</th>
            <th className="px-5 py-4">Giá bán</th>
            <th className="px-5 py-4">Giá vốn (BOM)</th>
            <th className="px-5 py-4">Lãi gộp/đĩa</th>
            <th className="px-5 py-4">Food cost</th>
            <th className="px-5 py-4">Tình trạng Food Cost</th>
            <th className="px-5 py-4 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
          {pageItems.map((recipe) => {
            const grossProfit = recipe.selling_price - recipe.recipe_cost;
            const foodCostStatus = getFoodCostStatus(recipe);
            const isHighCost = foodCostStatus.tone === "danger";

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
                  <StatusBadge tone={foodCostStatus.tone}>
                    {foodCostStatus.label}
                  </StatusBadge>
                  <p className={cn("mt-1 text-[10px]", isHighCost ? "text-red-700" : "text-emerald-700")}>
                    {isHighCost ? "+" : "-"}{formatNumber(foodCostStatus.difference)} điểm %
                  </p>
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
    {!compact ? <Pagination page={page} totalPages={totalPages} onPageChange={setPage} /> : null}
    </>
  );
}

/* ==========================================================================
   3. ACTUAL VS THEORETICAL (AvT) SCREEN
   ========================================================================== */
function VarianceScreen({
  variances,
  dateRange,
  onDateRangeChange,
}: {
  variances: FoodCostVarianceDto[];
  dateRange: DateRangeValue;
  onDateRangeChange: (next: DateRangeValue) => void;
}) {
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"az" | "za">("az");
  const sortedVariances = useMemo(() => {
    const term = normalizeSearchText(search);
    const filtered = term
      ? variances.filter((v) => normalizeSearchText(v.ingredient).includes(term))
      : variances;
    const copy = [...filtered];
    return copy.sort((a, b) =>
      sortOrder === "za"
        ? b.ingredient.localeCompare(a.ingredient, "vi")
        : a.ingredient.localeCompare(b.ingredient, "vi"),
    );
  }, [variances, search, sortOrder]);

  const {
    page,
    totalPages,
    pageItems: paginatedVariances,
    setPage,
  } = useClientPagination(sortedVariances);

  const totalVarianceCost = variances.reduce(
    (sum, v) => sum + (v.variance_cost || 0),
    0,
  );
  const changedCount = variances.filter((v) => v.variance_qty !== 0).length;
  const criticalCount = variances.filter((v) => v.status === "critical").length;
  const flaggedCount = variances.filter((v) => v.status !== "healthy").length;
  const topUsed = useMemo(() => {
    if (!variances.length) return null;
    return [...variances].sort((a, b) => {
      const costDiff = (b.theoretical_cost ?? 0) - (a.theoretical_cost ?? 0);
      return costDiff !== 0 ? costDiff : b.actual_usage - a.actual_usage;
    })[0];
  }, [variances]);

  const rangeLabel = dateRange.from
    ? dateRange.to && dateRange.to !== dateRange.from
      ? `Kỳ đối soát: ${formatViYmd(dateRange.from)} – ${formatViYmd(dateRange.to)}`
      : `Ngày đối soát: ${formatViYmd(dateRange.from)}`
    : "Kỳ đối soát: 30 ngày gần nhất";

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          trend={variances.length ? variances.map((variance) => variance.actual_usage) : [0]}
          label="Nguyên liệu đã sử dụng"
          value={`${variances.length} nguyên liệu`}
          helper={`${changedCount} nguyên liệu có chênh lệch`}
          tone={changedCount > 0 ? "warning" : "good"}
        />
        <MetricCard
          trend={variances.length ? variances.map((variance) => variance.theoretical_cost ?? variance.actual_usage) : [0]}
          label="Tiêu hao nhiều nhất"
          value={topUsed ? topUsed.ingredient : "Chưa có"}
          helper={
            topUsed
              ? `${formatNumber(topUsed.actual_usage, 3)} ${topUsed.unit_symbol}${
                  topUsed.theoretical_cost ? ` · ${formatVnd(topUsed.theoretical_cost)}` : ""
                }`
              : "Chưa có dữ liệu tiêu hao"
          }
          tone="info"
        />
        <MetricCard
          trend={variances.length ? variances.map((variance) => variance.variance_cost) : [0]}
          label="Tổng tiền thất thoát"
          value={formatVnd(totalVarianceCost)}
          helper={`${flaggedCount} cần xử lý · ${criticalCount} nghiêm trọng (>10%)`}
          tone={criticalCount > 0 ? "danger" : flaggedCount > 0 ? "warning" : "good"}
        />
      </section>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold text-on-surface">
            Bảng đối soát tiêu hao theo ngày/ca
          </h2>
          <div className="group relative flex items-center">
            <button
              type="button"
              aria-label="Hướng dẫn cách vận hành đối soát chuẩn F&B"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-primary transition-colors hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <Scale className="h-4 w-4" />
            </button>
            <div
              role="tooltip"
              className="pointer-events-none invisible absolute left-0 top-full z-30 mt-2 w-80 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3.5 text-left text-xs text-on-surface opacity-0 shadow-lg transition-all duration-150 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100"
            >
              <p className="font-bold text-on-surface">Cách vận hành đối soát chuẩn F&amp;B</p>
              <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-on-surface-variant">
                <li>• <strong>Tiêu hao lý thuyết:</strong> Tự động tính từ số lượng món bán trên POS nhân với định lượng công thức.</li>
                <li>• <strong>Tiêu hao thực tế:</strong> Tồn đầu ca + Nhập trong ca − Tồn cuối ca kiểm đếm tại kho.</li>
                <li>• Nếu chênh lệch &gt; 5%, Quản lý ca và Bếp trưởng kiểm tra nguyên nhân (bốc tay, cháy hỏng hay thất thoát).</li>
              </ul>
            </div>
          </div>
        </div>
          <p className="text-xs font-medium text-outline">{rangeLabel}</p>
        </div>

        <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Tìm nguyên liệu..."
            actions={
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === "az" ? "za" : "az"))}
                  title={
                    sortOrder === "az"
                      ? "Đang sắp xếp A → Z (bấm để chuyển Z → A)"
                      : "Đang sắp xếp Z → A (bấm để chuyển A → Z)"
                  }
                  aria-label={
                    sortOrder === "az" ? "Sắp xếp từ A đến Z" : "Sắp xếp từ Z đến A"
                  }
                  className={cn(
                    "inline-flex h-8 w-8 min-h-0 shrink-0 items-center justify-center rounded-[6px] border-0 bg-transparent p-0 transition-colors hover:bg-surface-container-low",
                    sortOrder === "za"
                      ? "text-primary"
                      : "text-on-surface-variant hover:text-on-surface",
                  )}
                >
                  {sortOrder === "az" ? (
                    <ArrowDownAZ className="size-4 shrink-0" />
                  ) : (
                    <ArrowUpAZ className="size-4 shrink-0" />
                  )}
                </button>
                <DateRangePicker
                  value={dateRange}
                  onChange={onDateRangeChange}
                  variant="ghost"
                />
              </div>
            }
          />
        </div>

        <DataTableFrame className="mx-3 mb-3 mt-3">
          <table className="w-full min-w-[960px] text-left">
            <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-4">Nguyên liệu</th>
                <th className="px-5 py-4">Lý thuyết (POS)</th>
                <th className="px-5 py-4">Thực tế (Kho)</th>
                <th className="px-5 py-4">Chênh lệch số lượng</th>
                <th className="px-5 py-4">Tỷ lệ lệch (%)</th>
                <th className="px-5 py-4">Giá trị thất thoát</th>
                <th className="px-5 py-4">Cập nhật gần nhất</th>
                <th className="px-5 py-4">Đánh giá &amp; Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {paginatedVariances.map((row) => {
                const isCritical = row.status === "critical";
                const isWarning = row.status === "warning";

                return (
                  <tr key={row.ingredient} className="hover:bg-surface-container-low/70 transition-colors">
                    <td className="px-5 py-4 font-bold text-on-surface">{row.ingredient}</td>
                    <td className="px-5 py-4">
                      {formatNumber(row.theoretical_usage, 3)} {row.unit_symbol}
                    </td>
                    <td className="px-5 py-4">
                      {formatNumber(row.actual_usage, 3)} {row.unit_symbol}
                    </td>
                    <td className={cn("px-5 py-4 font-bold", row.variance_qty > 0 ? "text-red-600" : "text-emerald-600")}>
                      {row.variance_qty > 0 ? "+" : ""}{formatNumber(row.variance_qty, 3)} {row.unit_symbol}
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
                        {row.variance_percent > 0 ? "+" : ""}{formatNumber(row.variance_percent)}%
                      </span>
                    </td>
                    <td className={cn("px-5 py-4 font-bold", row.variance_qty > 0 ? "text-red-600" : "text-emerald-600")}>
                      {formatVnd(row.variance_cost)}
                    </td>
                    <td className="px-5 py-4 text-xs font-medium text-on-surface-variant whitespace-nowrap">
                      {row.last_recorded_at
                        ? vietnamDateTimeFormatter.format(new Date(row.last_recorded_at))
                        : "—"}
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
              {sortedVariances.length === 0 ? (
                <tr>
                  <td className="px-5 py-8 text-center" colSpan={8}>
                    <div className="[&_.kf-empty-state]:min-h-0 [&_.kf-empty-state]:px-3 [&_.kf-empty-state]:py-1">
                      <EmptyState
                        icon={Scale}
                        title={variances.length ? "Không tìm thấy nguyên liệu phù hợp" : "Chưa có dữ liệu đối soát"}
                        description={
                          variances.length
                            ? "Thử từ khóa khác hoặc xóa bộ lọc tìm kiếm."
                            : "Bảng sẽ có dữ liệu khi POS ghi nhận tiêu hao theo công thức và kho hoàn tất kiểm kê cùng kỳ."
                        }
                      />
                    </div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </DataTableFrame>
        {sortedVariances.length > 0 ? (
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        ) : null}
        </Panel>
      </div>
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
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [sortOrder, setSortOrder] = useState<"recent" | "az" | "za">("recent");
  const [recipeFilter, setRecipeFilter] = useState<"all" | "over">("all");
  const filteredWasteRecords = useMemo(() => {
    const term = normalizeSearchText(search);
    const filtered = wasteRecords.filter((record) => {
      const date = vietnamDateKey(record.created_at);
      const matchesSearch =
        !term ||
        normalizeSearchText(
          [
            record.ingredient_name,
            record.reason,
            record.station || "",
            record.note || "",
            record.id,
          ].join(" "),
        ).includes(term);
      const afterFrom = !dateRange.from || date >= dateRange.from;
      const beforeTo =
        !(dateRange.to ?? dateRange.from) ||
        date <= (dateRange.to ?? dateRange.from)!;
      return matchesSearch && afterFrom && beforeTo;
    });
    if (sortOrder === "az") {
      return [...filtered].sort((a, b) =>
        a.ingredient_name.localeCompare(b.ingredient_name, "vi"),
      );
    }
    if (sortOrder === "za") {
      return [...filtered].sort((a, b) =>
        b.ingredient_name.localeCompare(a.ingredient_name, "vi"),
      );
    }
    return filtered;
  }, [wasteRecords, search, dateRange, sortOrder]);
  const {
    page,
    totalPages,
    pageItems: paginatedWasteRecords,
    setPage,
  } = useClientPagination(filteredWasteRecords);
  // Waste reasons summary
  const reasonSummary = useMemo(() => {
    const summary: Record<string, number> = {};
    filteredWasteRecords.forEach((r) => {
      summary[r.reason] = (summary[r.reason] || 0) + (r.total_cost || 0);
    });
    return Object.entries(summary).sort((a, b) => b[1] - a[1]);
  }, [filteredWasteRecords]);
  const filteredTotalWaste = filteredWasteRecords.reduce(
    (sum, record) => sum + (record.total_cost || 0),
    0,
  );
  const wasteRangeLabel = dateRange.from
    ? dateRange.to && dateRange.to !== dateRange.from
      ? `Kỳ lọc: ${formatViYmd(dateRange.from)} – ${formatViYmd(dateRange.to)}`
      : `Ngày lọc: ${formatViYmd(dateRange.from)}`
    : "Kỳ lọc: Tất cả thời gian";

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          trend={filteredWasteRecords.length ? filteredWasteRecords.map((record) => record.total_cost) : [0]}
          label="Tổng tiền hao hụt rác"
          value={formatVnd(filteredTotalWaste)}
          helper={`${filteredWasteRecords.length} phiếu trong kết quả lọc`}
          tone={filteredTotalWaste > 0 ? "danger" : "good"}
        />
        <MetricCard
          trend={reasonSummary.length ? reasonSummary.map(([, value]) => value) : [0]}
          label="Nguyên nhân hao phí lớn nhất"
          value={reasonSummary[0]?.[0] || "Chưa có"}
          helper={formatVnd(reasonSummary[0]?.[1] || 0)}
          tone={reasonSummary.length > 0 ? "warning" : "good"}
        />
        <MetricCard
          trend={filteredWasteRecords.length ? filteredWasteRecords.map((record) => record.quantity) : [0]}
          label="Phiếu đã ghi nhận"
          value={`${filteredWasteRecords.length} phiếu`}
          helper="Trong kết quả lọc hiện tại"
          tone="info"
        />
      </section>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-on-surface">
              Nhật ký hao hụt &amp; Phiếu rác
            </h2>
            <div className="group relative flex items-center">
              <button
                type="button"
                aria-label="Hướng dẫn theo dõi hao hụt & phiếu rác"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-primary transition-colors hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <FileWarning className="h-4 w-4" />
              </button>
              <div
                role="tooltip"
                className="pointer-events-none invisible absolute left-0 top-full z-30 mt-2 w-80 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3.5 text-left text-xs text-on-surface opacity-0 shadow-lg transition-all duration-150 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100"
              >
                <p className="font-bold text-on-surface">Ghi nhận hao hụt &amp; hủy rác</p>
                <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-on-surface-variant">
                  <li>• Tổng hợp toàn bộ phiếu xuất hủy, hỏng hóc, rơi vãi phát sinh từ module Kho.</li>
                  <li>• Dữ liệu này được cộng vào chênh lệch thực tế trên bảng Đối soát nguyên liệu.</li>
                </ul>
              </div>
            </div>
          </div>
          <p className="text-xs font-medium text-outline">{wasteRangeLabel}</p>
        </div>

        <Panel>
          <div className="border-b border-outline-variant">
            <ListToolbar
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Tìm nguyên liệu, lý do, khu vực hoặc mã phiếu..."
              actions={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSortOrder((prev) =>
                        prev === "recent" ? "az" : prev === "az" ? "za" : "recent",
                      )
                    }
                    title={
                      sortOrder === "recent"
                        ? "Mới nhất (bấm để sắp xếp A → Z)"
                        : sortOrder === "az"
                          ? "Đang sắp xếp A → Z (bấm để chuyển Z → A)"
                          : "Đang sắp xếp Z → A (bấm để về mặc định)"
                    }
                    aria-label="Sắp xếp danh sách hao hụt"
                    className={cn(
                      "inline-flex h-8 w-8 min-h-0 shrink-0 items-center justify-center rounded-[6px] border-0 bg-transparent p-0 transition-colors hover:bg-surface-container-low",
                      sortOrder !== "recent"
                        ? "text-primary"
                        : "text-on-surface-variant hover:text-on-surface",
                    )}
                  >
                    {sortOrder === "za" ? (
                      <ArrowUpAZ className="size-4 shrink-0" />
                    ) : (
                      <ArrowDownAZ className="size-4 shrink-0" />
                    )}
                  </button>
                  <DateRangePicker
                    value={dateRange}
                    onChange={(next) => {
                      setDateRange(next);
                      setPage(1);
                    }}
                    variant="ghost"
                  />
                </div>
              }
            />
          </div>
          <DataTableFrame className="mx-3 mb-3 mt-3">
          <table className="w-full min-w-[900px] text-left">
            <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-4">Mã phiếu / Nguyên liệu</th>
                <th className="px-5 py-4">Khu vực / Trạm</th>
                <th className="px-5 py-4">Lý do hao hụt</th>
                <th className="px-5 py-4">Số lượng</th>
                <th className="px-5 py-4">Giá trị mất đi</th>
                <th className="px-5 py-4">Ghi chú</th>
                <th className="px-5 py-4">Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {paginatedWasteRecords.map((record) => (
                <tr key={record.id} className="hover:bg-surface-container-low/70 transition-colors">
                  <td className="px-5 py-4">
                    <p className="font-bold text-on-surface">{record.ingredient_name}</p>
                    <p className="text-xs font-semibold text-outline">Phiếu #{record.id.slice(0, 8)}</p>
                  </td>
                  <td className="px-5 py-4 text-on-surface-variant">
                    {record.station || "Bếp trung tâm"}
                  </td>
                  <td className="px-5 py-4">
                    <span className="inline-block rounded-[6px] bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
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
                  <td className="px-5 py-4 whitespace-nowrap text-xs text-on-surface-variant">
                    {formatVietnamDateTime(record.created_at)}
                  </td>
                </tr>
              ))}
              {filteredWasteRecords.length === 0 && (
                <tr>
                  <td
                    className="px-5 py-8 text-center text-sm font-semibold text-outline"
                    colSpan={7}
                  >
                    {wasteRecords.length === 0
                      ? "Chưa có phiếu hao hụt nào. Tạo phiếu hao hụt từ chức năng quản lý kho để theo dõi tại đây."
                      : "Không tìm thấy phiếu phù hợp với bộ lọc hiện tại."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </DataTableFrame>
        {filteredWasteRecords.length > 0 ? (
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        ) : null}
        </Panel>
      </div>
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
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [sortOrder, setSortOrder] = useState<"recent" | "az" | "za">("recent");
  const normalizedQuery = normalizeSearchText(query);
  const visibleAlerts = useMemo(() => {
    const filtered = alerts.filter((alert) => {
      const matchesQuery = normalizeSearchText(
        [alert.title, alert.description, alert.action].join(" "),
      ).includes(normalizedQuery);
      if (!matchesQuery) return false;
      if (!dateRange.from && !dateRange.to) return true;
      const date = vietnamDateKey(alert.created_at);
      const afterFrom = !dateRange.from || date >= dateRange.from;
      const beforeTo =
        !(dateRange.to ?? dateRange.from) ||
        date <= (dateRange.to ?? dateRange.from)!;
      return afterFrom && beforeTo;
    });
    if (sortOrder === "az") {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title, "vi"));
    }
    if (sortOrder === "za") {
      return [...filtered].sort((a, b) => b.title.localeCompare(a.title, "vi"));
    }
    return filtered;
  }, [alerts, normalizedQuery, dateRange, sortOrder]);
  const {
    page,
    totalPages,
    pageItems: paginatedAlerts,
    setPage,
  } = useClientPagination(visibleAlerts);

  useEffect(() => {
    setPage(1);
  }, [query, dateRange.from, dateRange.to, setPage]);

  const alertRangeLabel = dateRange.from
    ? dateRange.to && dateRange.to !== dateRange.from
      ? `${visibleAlerts.length} cảnh báo · ${formatViYmd(dateRange.from)} – ${formatViYmd(dateRange.to)}`
      : `${visibleAlerts.length} cảnh báo · Ngày ${formatViYmd(dateRange.from)}`
    : `${visibleAlerts.length} cảnh báo`;

  return (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h1 className="text-lg font-semibold text-on-surface">
              Cảnh báo chi phí theo thời gian thực
            </h1>
            <div className="group relative flex items-center">
              <button
                type="button"
                aria-label="Hướng dẫn cảnh báo chi phí"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-primary transition-colors hover:bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <Bell className="h-4 w-4" />
              </button>
              <div
                role="tooltip"
                className="pointer-events-none invisible absolute left-0 top-full z-30 mt-2 w-80 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3.5 text-left text-xs text-on-surface opacity-0 shadow-lg transition-all duration-150 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100"
              >
                <p className="font-bold text-on-surface">Cơ chế phát sinh cảnh báo chi phí</p>
                <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-on-surface-variant">
                  <li>• Tự động ghi nhận khi đơn POS bán món chưa gắn công thức BOM hoặc chưa kích hoạt.</li>
                  <li>• Bấm nút hành động bên phải mỗi thẻ để chuyển nhanh tới trang xử lý tương ứng.</li>
                </ul>
              </div>
            </div>
          </div>
          <p className="text-xs font-medium text-outline">{alertRangeLabel}</p>
        </div>

        <Panel>
          <div className="border-b border-outline-variant">
            <ListToolbar
              value={query}
              onChange={onQueryChange}
              placeholder="Tìm cảnh báo..."
              actions={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSortOrder((prev) =>
                        prev === "recent" ? "az" : prev === "az" ? "za" : "recent",
                      )
                    }
                    title={
                      sortOrder === "recent"
                        ? "Mới nhất (bấm để sắp xếp A → Z)"
                        : sortOrder === "az"
                          ? "Đang sắp xếp A → Z (bấm để chuyển Z → A)"
                          : "Đang sắp xếp Z → A (bấm để về mặc định)"
                    }
                    aria-label="Sắp xếp danh sách cảnh báo"
                    className={cn(
                      "inline-flex h-8 w-8 min-h-0 shrink-0 items-center justify-center rounded-[6px] border-0 bg-transparent p-0 transition-colors hover:bg-surface-container-low",
                      sortOrder !== "recent"
                        ? "text-primary"
                        : "text-on-surface-variant hover:text-on-surface",
                    )}
                  >
                    {sortOrder === "za" ? (
                      <ArrowUpAZ className="size-4 shrink-0" />
                    ) : (
                      <ArrowDownAZ className="size-4 shrink-0" />
                    )}
                  </button>
                  <DateRangePicker
                    value={dateRange}
                    onChange={setDateRange}
                    variant="ghost"
                  />
                </div>
              }
            />
          </div>
          <DataTableFrame className="mx-3 mb-3 mt-3">
            <table className="w-full min-w-[860px] text-left">
              <thead className="border-b border-outline-variant text-[11px] font-bold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-5 py-4">Cảnh báo</th>
                  <th className="px-5 py-4">Mức độ</th>
                  <th className="px-5 py-4">Tác động thất thoát</th>
                  <th className="px-5 py-4">Thời gian</th>
                  <th className="px-5 py-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {paginatedAlerts.map((alert) => (
                  <tr
                    key={alert.id}
                    className="transition-colors hover:bg-surface-container-low/70"
                  >
                    <td className="max-w-md px-5 py-4">
                      <p className="font-bold text-on-surface">{alert.title}</p>
                      <p
                        className="mt-0.5 line-clamp-2 text-xs font-medium text-outline"
                        title={alert.description}
                      >
                        {alert.description}
                      </p>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <StatusBadge
                        tone={
                          alert.severity === "critical"
                            ? "danger"
                            : alert.severity === "warning"
                              ? "warning"
                              : "primary"
                        }
                      >
                        {alert.severity === "critical"
                          ? "Nghiêm trọng"
                          : alert.severity === "warning"
                            ? "Cần chú ý"
                            : "Thông tin"}
                      </StatusBadge>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap font-bold text-red-600">
                      {formatVnd(alert.cost_impact)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-xs text-on-surface-variant">
                      {formatVietnamDateTime(alert.created_at)}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <ActionButton onClick={() => onSectionChange("recipe-costing")}>
                        {alert.action || "Xử lý ngay"}
                      </ActionButton>
                    </td>
                  </tr>
                ))}
                {visibleAlerts.length === 0 ? (
                  <tr>
                    <td className="px-5 py-8 text-center" colSpan={5}>
                      <div className="[&_.kf-empty-state]:min-h-0 [&_.kf-empty-state]:px-3 [&_.kf-empty-state]:py-1">
                        <EmptyState
                          icon={
                            visibleAlerts.length === 0 && alerts.length === 0
                              ? CheckCircle2
                              : Search
                          }
                          title={
                            alerts.length === 0
                              ? "Hiện chưa có cảnh báo cost"
                              : "Không tìm thấy cảnh báo phù hợp"
                          }
                          description={
                            alerts.length === 0
                              ? "Cảnh báo sẽ xuất hiện khi hệ thống có dữ liệu cost cần kiểm tra."
                              : "Thử từ khóa khác hoặc xóa nội dung tìm kiếm."
                          }
                        />
                      </div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </DataTableFrame>
        {visibleAlerts.length > 0 ? (
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        ) : null}
        </Panel>
      </div>

      {recommendations.length > 0 ? (
        <Panel>
          <PanelHeader title="Khuyến nghị tối ưu chi phí" icon={Lightbulb} />
          <div className="grid gap-3 p-4 sm:grid-cols-2">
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
      ) : null}
    </div>
  );
}

/* ==========================================================================
   WHAT-IF COST SIMULATOR MODAL (TỐI ƯU 10-20% FOOD COST)
   ========================================================================== */
function RecipeSimulatorModal({
  recipe,
  onClose,
  onEditRecipe,
}: {
  recipe: RecipeDto;
  onClose: () => void;
  onEditRecipe?: (recipe: RecipeDto) => void;
}) {
  const targetFoodCostPercent = recipe.target_food_cost_percent || 30;
  const currentCost = recipe.recipe_cost;
  const currentPrice = recipe.selling_price;
  const currentFoodCostPercent = recipe.food_cost_percent;
  const currentGrossProfit = currentPrice - currentCost;

  const recommendedSellingPrice = useMemo(() => {
    if (targetFoodCostPercent <= 0 || currentCost <= 0) return currentPrice;
    return Math.ceil(currentCost / (targetFoodCostPercent / 100) / 1000) * 1000;
  }, [currentCost, currentPrice, targetFoodCostPercent]);

  const [costReductionPercent, setCostReductionPercent] = useState<number>(0);
  const [simulatedSellingPrice, setSimulatedSellingPrice] = useState<number>(currentPrice);
  const [estimatedMonthlySold, setEstimatedMonthlySold] = useState<number>(500);

  // Identify highest cost ingredient
  const primaryIngredient = useMemo(() => {
    if (!recipe.ingredients?.length) return null;
    return [...recipe.ingredients].sort((a, b) => b.line_cost - a.line_cost)[0];
  }, [recipe]);

  // Optimized values
  const primaryCostSavingPerDish = useMemo(() => {
    if (!primaryIngredient) return 0;
    return primaryIngredient.line_cost * (costReductionPercent / 100);
  }, [primaryIngredient, costReductionPercent]);

  const newRecipeCost = Math.max(0, currentCost - primaryCostSavingPerDish);
  const newSellingPrice = Math.max(0, simulatedSellingPrice);
  const newFoodCostPercent = newSellingPrice > 0 ? (newRecipeCost / newSellingPrice) * 100 : 0;
  const newGrossProfit = newSellingPrice - newRecipeCost;
  const pointDifference = newFoodCostPercent - currentFoodCostPercent;
  const isWithinTarget = newFoodCostPercent <= targetFoodCostPercent;

  const monthlyProfitIncrease = (newGrossProfit - currentGrossProfit) * estimatedMonthlySold;

  return (
    <Modal
      open
      size="lg"
      title={`Mô phỏng tối ưu chi phí: ${recipe.dish}`}
      onClose={onClose}
    >
      <div className="space-y-5">
        {/* Banner tóm tắt kết quả mô phỏng */}
        <div
          className={cn(
            "rounded-[6px] border p-4",
            isWithinTarget
              ? "border-emerald-300 bg-emerald-50/70"
              : "border-amber-300 bg-amber-50/70",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-xs font-semibold",
                    isWithinTarget ? "text-emerald-800" : "text-amber-900",
                  )}
                >
                  Kết quả mô phỏng Food Cost
                </span>
                <StatusBadge tone={isWithinTarget ? "success" : "warning"}>
                  {isWithinTarget
                    ? `Đạt mục tiêu ≤ ${formatNumber(targetFoodCostPercent)}%`
                    : `Vẫn vượt mục tiêu ${formatNumber(targetFoodCostPercent)}%`}
                </StatusBadge>
              </div>
              <p
                className={cn(
                  "mt-1 text-2xl font-bold",
                  isWithinTarget ? "text-emerald-950" : "text-amber-950",
                )}
              >
                {formatNumber(currentFoodCostPercent)}% → {formatNumber(newFoodCostPercent)}%
                <span className="ml-2 text-sm font-semibold">
                  ({pointDifference <= 0 ? `${formatNumber(pointDifference)}` : `+${formatNumber(pointDifference)}`} điểm %)
                </span>
              </p>
            </div>
            <div className="text-right">
              <span
                className={cn(
                  "text-xs font-semibold",
                  isWithinTarget ? "text-emerald-800" : "text-amber-900",
                )}
              >
                Lãi gộp thay đổi / tháng
              </span>
              <p
                className={cn(
                  "mt-1 text-xl font-bold",
                  monthlyProfitIncrease >= 0 ? "text-emerald-700" : "text-red-600",
                )}
              >
                {monthlyProfitIncrease >= 0 ? "+" : ""}
                {formatVnd(monthlyProfitIncrease)}
              </p>
            </div>
          </div>
        </div>

        {/* Bảng phân rã định lượng BOM hiện tại */}
        <div>
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-outline">
            Cấu trúc định lượng nguyên liệu (BOM)
          </h4>
          <div className="overflow-hidden rounded-[6px] border border-outline-variant">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline-variant bg-surface-container-low font-bold text-outline">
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
                  const isPrimary = ing.ingredient_id === primaryIngredient?.ingredient_id;
                  const simulatedLineCost =
                    isPrimary && costReductionPercent > 0
                      ? ing.line_cost * (1 - costReductionPercent / 100)
                      : ing.line_cost;
                  const share = newRecipeCost > 0 ? (simulatedLineCost / newRecipeCost) * 100 : 0;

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
                          <span className="ml-1.5 rounded-[6px] bg-amber-200 px-1.5 py-0.5 text-[10px] text-amber-900">
                            Nguyên liệu chính
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {ing.quantity} {ing.unit_symbol}
                      </td>
                      <td className="px-3.5 py-2.5">{formatVnd(ing.unit_cost)}</td>
                      <td className="px-3.5 py-2.5 text-on-surface">
                        {isPrimary && costReductionPercent > 0 ? (
                          <span>
                            <span className="mr-1.5 text-outline line-through">
                              {formatVnd(ing.line_cost)}
                            </span>
                            <span className="text-emerald-700">
                              {formatVnd(simulatedLineCost)}
                            </span>
                          </span>
                        ) : (
                          formatVnd(ing.line_cost)
                        )}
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
        <div className="space-y-4 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-4">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-on-surface">
            <Sliders className="h-4 w-4 text-primary" />
            Điều chỉnh tham số mô phỏng thực tế
          </h4>

          {/* 1. Định giá bán theo Food Cost mục tiêu (Dopson & Hayes) */}
          <div className="space-y-2 rounded-[6px] border border-outline-variant bg-surface-container-low/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-on-surface">
                1. Giá bán mô phỏng (Mục tiêu {formatNumber(targetFoodCostPercent)}% → Giá gợi ý: {formatVnd(recommendedSellingPrice)})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSimulatedSellingPrice(currentPrice)}
                  className="rounded-[6px] border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container-low"
                >
                  Giá hiện tại ({formatVnd(currentPrice)})
                </button>
                <button
                  type="button"
                  onClick={() => setSimulatedSellingPrice(recommendedSellingPrice)}
                  className="rounded-[6px] border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Đặt giá mục tiêu ({formatVnd(recommendedSellingPrice)})
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="number"
                min={1000}
                step={1000}
                value={simulatedSellingPrice}
                onChange={(e) => setSimulatedSellingPrice(Math.max(0, Number(e.target.value)))}
                className="w-48 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface outline-none focus:border-primary"
              />
              <span className="text-[11px] text-outline">
                Công thức chuẩn: Giá bán đề xuất = Giá vốn BOM / {formatNumber(targetFoodCostPercent)}%.
              </span>
            </div>
          </div>

          {/* 2. Tối ưu chi phí nhập / định lượng nguyên liệu chính */}
          {primaryIngredient && (
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-bold text-on-surface">
                <span>
                  2. Tối ưu chi phí nhập / định lượng {primaryIngredient.ingredient_name}:
                </span>
                <span className="font-bold text-primary">
                  Giảm {costReductionPercent}% (tiết kiệm {formatVnd(primaryCostSavingPerDish)}/đĩa)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="20"
                step="2"
                value={costReductionPercent}
                onChange={(e) => setCostReductionPercent(Number(e.target.value))}
                className="h-2 w-full cursor-pointer rounded-[6px] bg-surface-container-low accent-primary"
              />
              <p className="mt-1 text-[11px] text-outline">
                Mô phỏng giảm giá nhập từ nhà cung cấp hoặc cân đối lại định lượng {primaryIngredient.ingredient_name} mà vẫn giữ chất lượng món.
              </p>
            </div>
          )}

          {/* 3. Ước tính số lượng đĩa bán / tháng */}
          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface">
              3. Ước tính sản lượng tiêu thụ / tháng (đĩa):
            </label>
            <input
              type="number"
              min="50"
              step="50"
              value={estimatedMonthlySold}
              onChange={(e) => setEstimatedMonthlySold(Math.max(1, Number(e.target.value)))}
              className="w-48 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Bảng so sánh Trước & Sau khi tối ưu */}
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3.5 text-xs">
            <span className="text-[10px] font-bold uppercase text-outline">Hiện tại</span>
            <div className="mt-2 space-y-1">
              <p className="flex justify-between">
                <span>Giá bán:</span> <strong>{formatVnd(currentPrice)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Giá vốn BOM:</span> <strong>{formatVnd(currentCost)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Lãi gộp / đĩa:</span> <strong>{formatVnd(currentGrossProfit)}</strong>
              </p>
              <p className="flex justify-between font-bold text-red-600">
                <span>% Food Cost:</span> <span>{formatNumber(currentFoodCostPercent)}%</span>
              </p>
            </div>
          </div>

          <div
            className={cn(
              "rounded-[6px] border p-3.5 text-xs",
              isWithinTarget
                ? "border-emerald-300 bg-emerald-50/60"
                : "border-amber-300 bg-amber-50/60",
            )}
          >
            <span
              className={cn(
                "text-[10px] font-bold uppercase",
                isWithinTarget ? "text-emerald-800" : "text-amber-900",
              )}
            >
              Sau khi mô phỏng
            </span>
            <div className="mt-2 space-y-1">
              <p className="flex justify-between">
                <span>Giá bán mới:</span> <strong>{formatVnd(newSellingPrice)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Giá vốn mới:</span> <strong>{formatVnd(newRecipeCost)}</strong>
              </p>
              <p className="flex justify-between">
                <span>Lãi gộp / đĩa:</span> <strong>{formatVnd(newGrossProfit)}</strong>
              </p>
              <p
                className={cn(
                  "flex justify-between font-bold",
                  isWithinTarget ? "text-emerald-700" : "text-amber-800",
                )}
              >
                <span>% Food Cost mới:</span> <span>{formatNumber(newFoodCostPercent)}%</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <ActionButton onClick={onClose}>Đóng</ActionButton>
          {onEditRecipe ? (
            <ActionButton variant="primary" onClick={() => onEditRecipe(recipe)}>
              Chỉnh sửa công thức
            </ActionButton>
          ) : null}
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
    <article className="rounded-[6px] border border-outline-variant p-4 bg-surface-container-lowest">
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

type MetricTone = "good" | "warning" | "danger" | "info";

const metricToneStyles: Record<MetricTone, { fill: string; line: string }> = {
  good: { fill: "rgba(16, 185, 129, 0.16)", line: "#10b981" },
  warning: { fill: "rgba(245, 158, 11, 0.16)", line: "#f59e0b" },
  danger: { fill: "rgba(239, 68, 68, 0.14)", line: "#ef4444" },
  info: { fill: "rgba(88, 101, 232, 0.16)", line: "#5865e8" },
};

function MetricSparkline({
  label,
  tone,
  values,
}: {
  label: string;
  tone: MetricTone;
  values: number[];
}) {
  const width = 100;
  const height = 40;
  const padding = 3;
  const safeValues = values.length >= 2 ? values : [...values, ...values];
  const minValue = Math.min(...safeValues);
  const maxValue = Math.max(...safeValues);
  const range = maxValue - minValue || 1;
  const step = (width - padding * 2) / Math.max(safeValues.length - 1, 1);
  const points = safeValues.map((value, index) => ({
    x: padding + index * step,
    y: maxValue === minValue
      ? Math.round(height * 0.54)
      : height - padding - ((value - minValue) / range) * (height - padding * 2),
  }));
  const linePath = points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const controlX = previous.x + (point.x - previous.x) / 2;
    return `${path} C ${controlX} ${previous.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`;
  }, "");
  const areaPath = `${linePath} L ${width - padding} ${height - padding} L ${padding} ${height - padding} Z`;
  const toneStyle = metricToneStyles[tone];

  return (
    <svg
      aria-label={label}
      className="h-[40px] w-[100px] shrink-0 overflow-visible"
      role="img"
      viewBox={`0 0 ${width} ${height}`}
    >
      <path d={areaPath} fill={toneStyle.fill} />
      <path
        d={linePath}
        fill="none"
        stroke={toneStyle.line}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function MetricCard({
  label,
  tone = "good",
  value,
  helper,
  trend,
}: {
  icon?: LucideIcon;
  label: string;
  tone?: MetricTone;
  value: string;
  helper: string;
  trend?: number[];
}) {
  const palette =
    tone === "danger"
      ? KPI_PALETTES.danger
      : tone === "warning"
        ? KPI_PALETTES.warning
        : tone === "info"
          ? KPI_PALETTES.info
          : KPI_PALETTES.success;

  return (
    <MetricSparklineCard
      label={label}
      value={value}
      trend={tone === "danger" ? "Cảnh báo" : tone === "warning" ? "Theo dõi" : "Ổn định"}
      isUp={tone !== "danger"}
      subtext={helper}
      sparkline={trend}
      palette={palette}
    />
  );
}
