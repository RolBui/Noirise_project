import { useEffect, useMemo, useState, type ButtonHTMLAttributes } from "react";
import {
  ActionButton,
  DataTableFrame,
  Field,
  FormGrid,
  IconButton,
  ListToolbar,
  MetricCard,
  Modal,
  PageShell,
  Panel as Card,
  PanelHeader as CardHeader,
  SelectInput,
  SideDrawer,
  TextInput,
} from "@noirise/ui";
import { useCallback } from "react";
import Link from "next/link";
import {
  KPI_PALETTES,
  MetricSparklineCard,
} from "../components/MetricSparklineCard";
import {
  DateRangePicker,
  type DateRangeValue,
} from "../components/ui/date-range-picker";
import { Pagination } from "../components/ui/app-pagination";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  Check,
  ChefHat,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Download,
  FileBarChart,
  Filter,
  Flame,
  Lightbulb,
  LockKeyhole,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Scale,
  Settings,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  createSupplier,
  createSupplierAccount,
  createAdminStaff,
  deleteAdminStaff,
  getAdminBranchSettings,
  getAdminDashboard,
  getFoodCostOverview,
  getRecipe,
  getAdminStaffPermissions,
  listAdminStaff,
  listAdminStaffRoles,
  listFoodCostAlerts,
  listFoodCostRecommendations,
  listFoodCostVariances,
  listIngredients,
  listInventoryMovements,
  listMLAnomalies,
  listRecipes,
  listSupplierAccounts,
  listSuppliers,
  listWasteRecords,
  updateSupplierAccount,
  updateAdminStaff,
  resetAdminStaffPassword,
  updateAdminStaffPermissions,
  updateAdminBranchSettings,
  type AdminBranchSettingsDto,
  type AdminDashboardDto,
  type AdminStaffDto,
  type AdminStaffPermissionsDto,
  type AdminStaffRoleDto,
  type FoodCostAlertDto,
  type FoodCostOverviewDto,
  type FoodCostRecommendationDto,
  type FoodCostVarianceDto,
  type IngredientDto,
  type InventoryMovementDto,
  type MLAnomalyAlertDto,
  type RecipeDto,
  type SupplierAccountDto,
  type SupplierDto,
  type WasteRecordDto,
} from "../lib/api";
import {
  kitchenTasks,
  menuDishes,
  stations,
  statusMeta,
  type FoodCostAlert,
  type Ingredient,
  type InventoryTransaction,
  type KitchenTask,
  type OperationalStatus,
  type Recipe,
  type WasteRecord,
} from "../lib/kitchenflow-data";
import { cn } from "../lib/utils";
import { useAuth } from "../lib/auth";
import { useClientPagination } from "../lib/pagination";

const chartColors = ["#5865e8", "#10b981", "#f59e0b", "#ef4444", "#0891b2"];

function useApiData<T>(loader: () => Promise<T>, initialValue: T) {
  const [data, setData] = useState(initialValue);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      setData(await loader());
    } finally {
      setIsLoading(false);
    }
  }, [loader]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, isLoading, reload };
}

function mapIngredient(row: IngredientDto): Ingredient {
  const status: OperationalStatus =
    row.status === "out"
      ? "critical"
      : row.status === "low_stock"
        ? "low"
        : row.status === "overstock"
          ? "warning"
          : "normal";
  return {
    id: row.id,
    name: row.name,
    code: row.sku,
    category: row.category,
    currentStock: row.current_stock,
    availableStock: row.available_stock,
    unit: row.unit_symbol,
    minimumStock: row.minimum_stock,
    averageUnitCost: row.latest_unit_cost,
    lastPurchaseCost: row.latest_unit_cost,
    inventoryValue: row.current_stock * row.latest_unit_cost,
    supplier: row.supplier_name || "Chưa gán NCC",
    nearestExpiry: "—",
    status,
    sevenDayChange: 0,
    thirtyDayChange: 0,
  };
}

function mapRecipe(row: RecipeDto): Recipe {
  return {
    id: row.id,
    dish: row.dish,
    category: row.category,
    sellingPrice: row.selling_price,
    recipeCost: row.recipe_cost,
    targetFoodCost: row.target_food_cost_percent,
    foodCostPercent: row.food_cost_percent,
    grossMargin:
      row.selling_price > 0 ? (row.gross_margin / row.selling_price) * 100 : 0,
    status: row.status === "over_target" ? "high_cost" : "healthy",
    ingredients: row.ingredients.map((ingredient) => ({
      name: ingredient.ingredient_name,
      quantity: ingredient.quantity,
      unit: ingredient.unit_symbol,
      unitCost: ingredient.unit_cost,
      totalCost: ingredient.line_cost,
    })),
  };
}

function movementLabel(movementType: string) {
  return (
    {
      purchase: "Nhập hàng",
      receipt: "Nhập hàng",
      usage: "Xuất dùng",
      sale_consumption: "Nấu món",
      waste: "Hao hụt",
      adjustment: "Điều chỉnh",
      purchase_return: "Trả hàng",
    }[movementType] || movementType
  );
}

function mapInventoryMovement(row: InventoryMovementDto): InventoryTransaction {
  const outgoing = [
    "usage",
    "sale_consumption",
    "waste",
    "purchase_return",
    "issue",
  ].includes(row.movement_type);
  return {
    id: row.id,
    dateTime: new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(row.created_at)),
    ingredient: row.ingredient_name,
    type: movementLabel(row.movement_type) as InventoryTransaction["type"],
    quantity: `${outgoing ? "-" : "+"}${formatNumber(row.quantity)}${row.unit_symbol}`,
    before: "—",
    after: "—",
    unitCost: row.unit_cost,
    costImpact: outgoing ? -row.total_cost : row.total_cost,
    reference: row.reference_code || "—",
    staff: "Hệ thống",
    reason: row.reason || row.note || "—",
  };
}

function mapWasteRecord(row: WasteRecordDto): WasteRecord {
  return {
    id: row.id,
    date: new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(row.created_at)),
    item: row.ingredient_name,
    quantity: `${formatNumber(row.quantity)}${row.unit_symbol}`,
    cost: row.total_cost,
    reason: row.reason,
    order: "—",
    station: row.station || "Chưa xác định",
    staff: "Hệ thống",
    status: "waste",
  };
}

function mapFoodCostAlert(row: FoodCostAlertDto): FoodCostAlert {
  return {
    id: row.id,
    severity: row.severity,
    title: row.title,
    description: row.description,
    target: row.title,
    costImpact: row.cost_impact,
    createdAt: new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(row.created_at)),
    action: row.action,
    icon:
      row.severity === "critical"
        ? AlertTriangle
        : row.cost_impact > 0
          ? TrendingUp
          : Bell,
  };
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value: number, digits = 1) {
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: digits,
  }).format(value);
}

function priorityLabel(priority: string) {
  const labels: Record<string, string> = {
    normal: "Thường",
    rush: "Gấp",
    vip: "VIP",
  };
  return labels[priority] ?? priority;
}

function KpiCard({
  helper,
  icon: Icon,
  label,
  trend,
  value,
}: {
  helper: string;
  icon?: typeof CircleDollarSign;
  label: string;
  trend: string;
  value: string;
}) {
  const isWarning = trend === "warning";
  const isDownGood = trend === "down";
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-on-surface-variant">
            {label}
          </p>
          <p className="mt-2 text-xl font-extrabold text-on-surface">{value}</p>
        </div>
        {Icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-fixed text-on-primary-fixed">
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          "mt-3 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold",
          isWarning
            ? "bg-amber-50 text-amber-700"
            : isDownGood
              ? "bg-emerald-50 text-emerald-700"
              : "bg-blue-50 text-blue-700",
        )}
      >
        {isWarning ? (
          <AlertTriangle className="h-3.5 w-3.5" />
        ) : isDownGood ? (
          <TrendingDown className="h-3.5 w-3.5" />
        ) : (
          <TrendingUp className="h-3.5 w-3.5" />
        )}
        {helper}
      </div>
    </Card>
  );
}

function StatusBadge({ status }: { status: OperationalStatus | string }) {
  const meta = statusMeta[status as OperationalStatus];
  if (!meta) {
    return <span className="badge badge-secondary">{status}</span>;
  }
  return (
    <span
      className="inline-flex w-fit items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold"
      style={{
        background: meta.background,
        color: meta.color,
        boxShadow: `inset 0 0 0 1px ${meta.color}24`,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: meta.color }}
      />
      {meta.label}
    </span>
  );
}

function SearchFilterBar({
  children,
  onSearchChange,
  placeholder = "Tìm kiếm...",
  searchValue,
}: {
  children?: React.ReactNode;
  onSearchChange?: (value: string) => void;
  placeholder?: string;
  searchValue?: string;
}) {
  return (
    <ListToolbar
      value={searchValue ?? ""}
      onChange={(value) => onSearchChange?.(value)}
      placeholder={placeholder}
      actions={children}
    />
  );
}

function FilterButton({ label }: { label: string }) {
  return (
    <button className="flex h-9 items-center gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-low">
      <Filter className="h-4 w-4" />
      {label}
    </button>
  );
}


function SimpleTable({
  children,
  headers,
}: {
  children: React.ReactNode;
  headers: string[];
}) {
  return (
    <DataTableFrame className="mx-3 mb-3">
      <table className="w-full min-w-[760px] text-left text-[13px]">
        <thead className="sticky top-0 bg-surface-container-low text-[11px] font-extrabold uppercase tracking-wider text-outline">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-5 py-3">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant">{children}</tbody>
      </table>
    </DataTableFrame>
  );
}

function ProgressBar({ value }: { value: number }) {
  const color =
    value >= 80
      ? "bg-red-500"
      : value >= 65
        ? "bg-amber-500"
        : "bg-emerald-500";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
      <div
        className={cn("h-full rounded-full", color)}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

function ChartCard({
  children,
  subtitle,
  title,
}: {
  children: React.ReactNode;
  subtitle?: string;
  title: string;
}) {
  return (
    <Card>
      <CardHeader divider={false} title={title} subtitle={subtitle} />
      <div className="h-72 px-3 py-4">{children}</div>
    </Card>
  );
}

export function ManagerDashboardPage() {
  const [dashboard, setDashboard] = useState<AdminDashboardDto | null>(null);
  const [mlAnomalies, setMlAnomalies] = useState<MLAnomalyAlertDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardRange, setDashboardRange] = useState<"7d" | "30d" | "1y">("7d");
  const [recentOrderQuery, setRecentOrderQuery] = useState("");
  const [recentOrderDates, setRecentOrderDates] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [recentOrderPage, setRecentOrderPage] = useState(1);
  const [viewingOrder, setViewingOrder] = useState<
    AdminDashboardDto["recent_orders"][number] | null
  >(null);

  const dashboardRangeLabel = {
    "7d": "7 ngày qua",
    "30d": "30 ngày qua",
    "1y": "1 năm qua",
  }[dashboardRange];

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    try {
      const [dashboardData, anomalyRows] = await Promise.all([
        getAdminDashboard(dashboardRange),
        listMLAnomalies().catch(() => [] as MLAnomalyAlertDto[]),
      ]);
      setDashboard(dashboardData);
      setMlAnomalies(anomalyRows);
    } finally {
      setIsLoading(false);
    }
  }, [dashboardRange]);

  useEffect(() => {
    void loadDashboard();
    const timer = window.setInterval(() => void loadDashboard(), 30_000);
    return () => window.clearInterval(timer);
  }, [loadDashboard]);

  const orderValueSeries = useMemo(() => {
    const raw = (dashboard?.order_trend ?? []).map((item) => item.order_value);
    if (raw.length >= 2) return raw;
    if (raw.length === 1) return [0, raw[0]];
    return [0, 0];
  }, [dashboard]);

  const orderCountSeries = useMemo(() => {
    const raw = (dashboard?.order_trend ?? []).map((item) => item.order_count);
    if (raw.length >= 2) return raw;
    if (raw.length === 1) return [0, raw[0]];
    return [0, 0];
  }, [dashboard]);

  const guestCountSeries = useMemo(() => {
    const raw = (dashboard?.order_trend ?? []).map(
      (item) => item.guest_count ?? 0,
    );
    if (raw.length >= 2) return raw;
    if (raw.length === 1) return [0, raw[0]];
    return [0, 0];
  }, [dashboard]);

  const totalOrderValue = (dashboard?.order_trend ?? []).reduce(
    (sum, item) => sum + item.order_value,
    0,
  );
  const totalOrderCount = (dashboard?.order_trend ?? []).reduce(
    (sum, item) => sum + item.order_count,
    0,
  );
  const totalGuestCount = (dashboard?.order_trend ?? []).reduce(
    (sum, item) => sum + (item.guest_count ?? 0),
    0,
  );

  const sparklineCards = dashboard
    ? [
        {
          label: "Giá trị đơn hôm nay",
          value: formatVnd(dashboard.kpis.order_value_today),
          trend: formatVnd(totalOrderValue),
          isUp: dashboard.kpis.order_value_today >= 0,
          subtext: dashboardRangeLabel,
          sparkline: orderValueSeries,
          palette: { stroke: "#5865e8", fill: "rgba(88, 101, 232, 0.14)" },
        },
        {
          label: "Đơn hôm nay",
          value: `${formatNumber(dashboard.kpis.order_count_today, 0)} đơn`,
          trend: `${formatNumber(totalOrderCount, 0)} đơn`,
          isUp: dashboard.kpis.order_count_today >= 0,
          subtext: dashboardRangeLabel,
          sparkline: orderCountSeries,
          palette: { stroke: "#10b981", fill: "rgba(16, 185, 129, 0.14)" },
        },
        {
          label: "Tổng lượng khách",
          value: `${formatNumber(dashboard.kpis.guest_count_today ?? 0, 0)} khách`,
          trend: `${formatNumber(totalGuestCount, 0)} khách`,
          isUp: (dashboard.kpis.guest_count_today ?? 0) >= 0,
          subtext: dashboardRangeLabel,
          sparkline: guestCountSeries,
          palette: { stroke: "#f59e0b", fill: "rgba(245, 158, 11, 0.14)" },
        },
        {
          label: "Hao hụt hôm nay",
          value: formatVnd(dashboard.kpis.waste_cost_today),
          trend:
            dashboard.kpis.waste_cost_today > 0 ? "Có phát sinh" : "0 phiếu",
          isUp: dashboard.kpis.waste_cost_today === 0,
          subtext: "Từ phiếu hao hụt",
          sparkline: [
            dashboard.kpis.waste_cost_today,
            dashboard.kpis.waste_cost_today,
          ],
          palette: { stroke: "#ef4444", fill: "rgba(239, 68, 68, 0.14)" },
        },
      ]
    : [];

  const sanitizedAlerts = useMemo(() => {
    const uuidRegex =
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
    const ruleAlerts = (dashboard?.alerts ?? []).map((alert) => {
      const hasRawUuid = uuidRegex.test(alert.description);
      const cleanDescription = hasRawUuid
        ? "Một số món trong đơn chưa có công thức định lượng để tính Food Cost."
        : alert.description;
      const targetHref = alert.action.toLowerCase().includes("công thức")
        ? "/admin/food-cost/recipes"
        : alert.action.toLowerCase().includes("tồn kho")
          ? "/inventory"
          : "/admin/food-cost";
      return {
        ...alert,
        description: cleanDescription,
        targetHref,
      };
    });
    const anomalyItems = mlAnomalies.map((item) => ({
      id: `ml-${item.id}`,
      severity: item.severity === "critical" ? "critical" : "warning",
      title: `Hao hụt bất thường: ${item.ingredient_name}`,
      description: `Lệch +${item.variance_qty.toFixed(2)} so với định mức lý thuyết (z-score ${item.z_score.toFixed(2)}).`,
      cost_impact: item.variance_cost,
      action: "Xem cảnh báo",
      status: "open",
      created_at: item.created_at ?? item.detected_date ?? "",
      targetHref: "/admin/food-cost/alerts",
    }));
    return [...anomalyItems, ...ruleAlerts];
  }, [dashboard, mlAnomalies]);

  const visibleAlerts = useMemo(() => sanitizedAlerts.slice(0, 3), [sanitizedAlerts]);

  const criticalAlertCount = sanitizedAlerts.filter(
    (item) => item.severity === "critical",
  ).length;
  const warningAlertCount = sanitizedAlerts.filter(
    (item) => item.severity !== "critical",
  ).length;

  const orderTrend = (dashboard?.order_trend ?? []).map((item) => {
    const date = new Date(`${item.date}T00:00:00`);
    const weekdayLabels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
    return {
      day: Number.isNaN(date.getTime()) ? item.date : weekdayLabels[date.getDay()],
      orderValue: Math.round((item.order_value / 1_000_000) * 10) / 10,
      rawValue: item.order_value,
      orders: item.order_count,
    };
  });
  const chartTickInterval = dashboardRange === "7d" ? 0 : dashboardRange === "30d" ? 4 : 29;

  const filteredRecentOrders = useMemo(() => {
    const needle = recentOrderQuery.trim().toLocaleLowerCase("vi-VN");
    return (dashboard?.recent_orders ?? []).filter((order) => {
      const code = (order.order_code || order.ticket_no || "").toLocaleLowerCase("vi-VN");
      const table = (order.table_name || "").toLocaleLowerCase("vi-VN");
      const summary = (order.items_summary || "").toLocaleLowerCase("vi-VN");
      const matchesQuery =
        !needle ||
        code.includes(needle) ||
        table.includes(needle) ||
        summary.includes(needle);
      let matchesDate = true;
      if (recentOrderDates.from || recentOrderDates.to) {
        const openedMs = new Date(order.opened_at).getTime();
        if (Number.isFinite(openedMs)) {
          if (recentOrderDates.from) {
            const fromMs = new Date(`${recentOrderDates.from}T00:00:00`).getTime();
            if (openedMs < fromMs) matchesDate = false;
          }
          if (matchesDate && recentOrderDates.to) {
            const toMs = new Date(`${recentOrderDates.to}T23:59:59.999`).getTime();
            if (openedMs > toMs) matchesDate = false;
          }
        }
      }
      return matchesQuery && matchesDate;
    });
  }, [dashboard?.recent_orders, recentOrderDates.from, recentOrderDates.to, recentOrderQuery]);

  const recentOrderPageSize = 6;
  const recentOrderTotalPages = Math.max(
    1,
    Math.ceil(filteredRecentOrders.length / recentOrderPageSize),
  );
  const safeRecentOrderPage = Math.min(recentOrderPage, recentOrderTotalPages);
  const pagedRecentOrders = filteredRecentOrders.slice(
    (safeRecentOrderPage - 1) * recentOrderPageSize,
    safeRecentOrderPage * recentOrderPageSize,
  );

  useEffect(() => {
    setRecentOrderPage(1);
  }, [recentOrderQuery, recentOrderDates.from, recentOrderDates.to]);

  const exportDashboardCsv = () => {
    if (!dashboard) return;

    const rows = [
      ["Báo cáo vận hành Noirise", ""],
      ["Chi nhánh", dashboard.branch.name],
      ["Khoảng thời gian", dashboardRangeLabel],
      ["Xuất lúc", new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date())],
      [],
      ["Chỉ số hôm nay", "Giá trị"],
      ["Giá trị đơn hôm nay", formatVnd(dashboard.kpis.order_value_today)],
      ["Số đơn hôm nay", formatNumber(dashboard.kpis.order_count_today, 0)],
      ["Chi phí thực phẩm", `${formatNumber(dashboard.kpis.average_food_cost_percent)}%`],
      ["Hao hụt hôm nay", formatVnd(dashboard.kpis.waste_cost_today)],
      [],
      ["Ngày", "Giá trị đơn", "Số đơn"],
      ...dashboard.order_trend.map((item) => [
        item.date,
        formatVnd(item.order_value),
        formatNumber(item.order_count, 0),
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `tong-quan-van-hanh-${dashboardRange}-${dashboard.generated_at.slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageShell
      title="Vận hành nhà hàng theo thời gian thực"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <SelectInput
              aria-label="Khoảng thời gian thống kê"
              value={dashboardRange}
              onChange={(event) => setDashboardRange(event.target.value as "7d" | "30d" | "1y")}
            >
              <option value="7d">7 ngày qua</option>
              <option value="30d">30 ngày qua</option>
              <option value="1y">1 năm qua</option>
            </SelectInput>
          </div>
          <ActionButton variant="primary" onClick={exportDashboardCsv}>
            <Download className="h-4 w-4" />
            Xuất
          </ActionButton>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {sparklineCards.map((card) => (
          <MetricSparklineCard key={card.label} {...card} />
        ))}
      </div>

      {!dashboard && isLoading && (
        <Card className="flex min-h-40 items-center justify-center text-sm font-bold text-on-surface-variant">
          Đang đồng bộ dữ liệu quản trị...
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        <Card className="flex flex-col xl:col-span-7">
          <CardHeader
            divider={false}
            icon={FileBarChart}
            title="Giá trị đơn và số đơn"
          />
          <div className="flex min-h-[320px] flex-1 flex-col px-3 py-4">
            <div className="min-h-[288px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%" minHeight={288}>
              <AreaChart data={orderTrend}>
                <defs>
                  <linearGradient id="adminOrderValue" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#5865e8" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#5865e8" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="adminOrderCount" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <XAxis
                  axisLine={false}
                  dataKey="day"
                  interval={chartTickInterval}
                  tickLine={false}
                  tick={{ fill: "#767682", fontSize: 12, fontWeight: 700 }}
                />
                <YAxis
                  yAxisId="value"
                  axisLine={false}
                  tickFormatter={(value) =>
                    `${Number(value) === 0 ? "0" : formatNumber(Number(value))}tr`
                  }
                  tickLine={false}
                  tick={{ fill: "#767682", fontSize: 12, fontWeight: 700 }}
                  width={46}
                />
                <YAxis
                  yAxisId="count"
                  orientation="right"
                  allowDecimals={false}
                  hide
                />
                <RechartsTooltip
                  formatter={(value, name, item) => {
                    if (name === "Giá trị đơn") {
                      const raw = (item?.payload as { rawValue?: number } | undefined)?.rawValue;
                      return [
                        raw !== undefined
                          ? formatVnd(raw)
                          : `${formatNumber(Number(value))} triệu`,
                        name,
                      ];
                    }
                    return [`${formatNumber(Number(value), 0)} đơn`, name];
                  }}
                />
                <Area
                  yAxisId="value"
                  type="monotone"
                  dataKey="orderValue"
                  stroke="#5865e8"
                  strokeWidth={3}
                  fill="url(#adminOrderValue)"
                  name="Giá trị đơn"
                />
                <Area
                  yAxisId="count"
                  type="monotone"
                  dataKey="orders"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#adminOrderCount)"
                  name="Số đơn"
                />
              </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="grid gap-3 border-t border-outline-variant px-5 py-4 text-xs font-bold text-outline sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-[6px] bg-surface-container-low px-3 py-2">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "#5865e8" }}
                />
                <span className="truncate">Giá trị đơn {dashboardRangeLabel.toLowerCase()}</span>
              </span>
              <span className="font-semibold text-on-surface">
                {formatVnd(totalOrderValue)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[6px] bg-surface-container-low px-3 py-2">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "#10b981" }}
                />
                <span className="truncate">Số đơn {dashboardRangeLabel.toLowerCase()}</span>
              </span>
              <span className="font-semibold text-on-surface">
                {`${formatNumber(totalOrderCount, 0)} đơn`}
              </span>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col xl:col-span-5">
          <CardHeader
            icon={Bell}
            title="Cảnh báo vận hành"
          />
          <div className="grid grid-cols-3 gap-2 border-b border-outline-variant px-4 py-3">
            <div className="flex items-center justify-between rounded-[6px] bg-surface-container-low px-2.5 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <i className="size-2 rounded-full bg-red-500" />
                Nghiêm trọng
              </span>
              <strong className="text-xs font-bold text-on-surface">
                {criticalAlertCount}
              </strong>
            </div>
            <div className="flex items-center justify-between rounded-[6px] bg-surface-container-low px-2.5 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <i className="size-2 rounded-full bg-amber-500" />
                Cảnh báo
              </span>
              <strong className="text-xs font-bold text-on-surface">
                {warningAlertCount}
              </strong>
            </div>
            <div className="flex items-center justify-between rounded-[6px] bg-surface-container-low px-2.5 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <i className="size-2 rounded-full bg-emerald-500" />
                Sắp hết kho
              </span>
              <strong className="text-xs font-bold text-on-surface">
                {dashboard?.kpis.low_stock_count ?? 0}
              </strong>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2.5 p-4">
            {visibleAlerts.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-[6px] border border-dashed border-outline-variant py-8 text-center">
                <PackageCheck className="mb-2 h-7 w-7 text-emerald-600" />
                <p className="text-sm font-semibold text-on-surface">
                  Vận hành ổn định
                </p>
                <p className="mt-0.5 text-xs text-outline">
                  Chưa có cảnh báo cần xử lý lúc này.
                </p>
              </div>
            ) : (
              visibleAlerts.map((alert) => {
                const isCritical = alert.severity === "critical";
                return (
                  <div
                    key={alert.id}
                    className="flex items-start justify-between gap-3 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3 transition-colors hover:bg-surface-container-low/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold",
                            isCritical
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-700",
                          )}
                        >
                          {isCritical ? "Nghiêm trọng" : "Cần kiểm tra"}
                        </span>
                        {alert.cost_impact > 0 && (
                          <span className="text-[11px] font-semibold text-outline">
                            {formatVnd(alert.cost_impact)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[13px] font-semibold text-on-surface">
                        {alert.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-on-surface-variant">
                        {alert.description}
                      </p>
                    </div>
                    <Link
                      href={alert.targetHref}
                      className="shrink-0 rounded-[6px] border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
                    >
                      {alert.action}
                    </Link>
                  </div>
                );
              })
            )}
          </div>
          {sanitizedAlerts.length > 0 && (
            <div className="flex items-center justify-between border-t border-outline-variant px-5 py-4 text-xs font-semibold">
              <span className="text-on-surface-variant">
                Hiển thị {visibleAlerts.length}/{sanitizedAlerts.length} cảnh báo
              </span>
              <Link
                href="/admin/food-cost/alerts"
                className="text-primary transition-colors hover:underline"
              >
                Xem tất cả cảnh báo
              </Link>
            </div>
          )}
        </Card>
      </div>

      <div className="space-y-2.5">
        <h2 className="text-base font-bold text-on-surface">Đơn gần đây</h2>
        <Card>
          <div className="border-b border-outline-variant">
            <ListToolbar
              value={recentOrderQuery}
              onChange={setRecentOrderQuery}
              placeholder="Tìm theo mã đơn (#1028), bàn hoặc món ăn..."
              actions={
                <DateRangePicker
                  value={recentOrderDates}
                  onChange={setRecentOrderDates}
                />
              }
            />
          </div>
          <div className="px-3 pb-5 pt-3">
            <div className="overflow-hidden rounded-[6px] border border-outline-variant">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-[13px]">
                <thead className="bg-surface-container-low text-xs uppercase tracking-wide text-outline">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Mã đơn</th>
                    <th className="px-4 py-3 font-semibold">Bàn / Hình thức</th>
                    <th className="px-4 py-3 font-semibold">Thời gian</th>
                    <th className="px-4 py-3 font-semibold">Chi tiết món ăn</th>
                    <th className="px-4 py-3 font-semibold">Thanh toán</th>
                    <th className="px-4 py-3 text-right font-semibold">Tổng tiền</th>
                    <th className="px-4 py-3 text-right font-semibold">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {pagedRecentOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-sm font-medium text-on-surface-variant"
                      >
                        Chưa có đơn phù hợp.
                      </td>
                    </tr>
                  ) : (
                    pagedRecentOrders.map((order) => {
                      const paymentLabel =
                        order.payment_method === "cash"
                          ? "Tiền mặt"
                          : order.payment_method === "qr"
                            ? "QR chuyển khoản"
                            : order.payment_method === "card"
                              ? "Thẻ / POS"
                              : "—";
                      const isCompleted =
                        order.status === "completed" ||
                        (!order.status && order.print_status === "printed");
                      const isCancelled = order.status === "cancelled";

                      return (
                        <tr
                          key={order.id}
                          onClick={() => setViewingOrder(order)}
                          className="cursor-pointer transition-colors hover:bg-surface-container-low/60"
                        >
                          <td className="px-4 py-3 font-bold text-on-surface">
                            {order.order_code || order.ticket_no}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-on-surface">
                              {order.table_name}
                            </div>
                            {order.cashier_name && (
                              <div className="text-xs text-outline">
                                TN: {order.cashier_name}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-outline">
                            {new Intl.DateTimeFormat("vi-VN", {
                              hour: "2-digit",
                              minute: "2-digit",
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                            }).format(new Date(order.opened_at))}
                          </td>
                          <td className="px-4 py-3 text-on-surface-variant">
                            {order.items_summary || `${order.item_count} món`}
                          </td>
                          <td className="px-4 py-3 text-on-surface-variant">
                            {paymentLabel}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-on-surface">
                            {formatVnd(order.order_value)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-[6px] px-2 py-0.5 text-xs font-semibold",
                                isCancelled
                                  ? "bg-red-50 text-red-700"
                                  : isCompleted
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-700",
                              )}
                            >
                              {isCancelled
                                ? "Đã hủy"
                                : isCompleted
                                  ? "Đã thanh toán"
                                  : "Đang phục vụ"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>
              <Pagination
                page={safeRecentOrderPage}
                totalPages={recentOrderTotalPages}
                onPageChange={setRecentOrderPage}
              />
            </div>
          </div>
        </Card>
      </div>

      {viewingOrder && (
        <Modal
          open={Boolean(viewingOrder)}
          title={`Chi tiết đơn hàng ${viewingOrder.order_code || viewingOrder.ticket_no}`}
          onClose={() => setViewingOrder(null)}
          size="sm"
          footer={
            <ActionButton onClick={() => setViewingOrder(null)}>
              Đóng
            </ActionButton>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-[6px] border border-outline-variant bg-surface-container-low p-3 text-xs">
              <div>
                <span className="text-outline">Thời gian: </span>
                <strong className="text-on-surface">
                  {new Intl.DateTimeFormat("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  }).format(new Date(viewingOrder.opened_at))}
                </strong>
              </div>
              <div>
                <span className="text-outline">Phục vụ: </span>
                <strong className="text-on-surface">{viewingOrder.table_name}</strong>
              </div>
              <div>
                <span className="text-outline">Thu ngân: </span>
                <strong className="text-on-surface">
                  {viewingOrder.cashier_name || "Thu ngân"}
                </strong>
              </div>
              <div>
                <span className="text-outline">Hình thức: </span>
                <strong className="text-on-surface">
                  {viewingOrder.payment_method === "cash"
                    ? "Tiền mặt"
                    : viewingOrder.payment_method === "qr"
                      ? "Chuyển khoản QR"
                      : viewingOrder.payment_method === "card"
                        ? "Quẹt thẻ POS"
                        : "Chưa thanh toán"}
                </strong>
              </div>
            </div>

            {viewingOrder.items && viewingOrder.items.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-[6px] border border-outline-variant">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-outline-variant bg-surface-container-low text-outline">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Món</th>
                      <th className="px-2 py-2 text-center font-semibold">SL</th>
                      <th className="px-3 py-2 text-right font-semibold">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {viewingOrder.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-on-surface">{it.item_name}</div>
                          {it.note && (
                            <div className="text-[11px] italic text-red-600">- {it.note}</div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center">{it.quantity}</td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatVnd(it.unit_price * it.quantity)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="space-y-1 rounded-[6px] border border-outline-variant bg-surface-container-low p-3 text-xs">
              {viewingOrder.subtotal !== undefined && (
                <div className="flex justify-between">
                  <span className="text-outline">Tạm tính:</span>
                  <strong>{formatVnd(viewingOrder.subtotal)}</strong>
                </div>
              )}
              {(viewingOrder.discount_amt ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Khuyến mãi ({viewingOrder.discount_code || "Voucher"}):</span>
                  <strong>-{formatVnd(viewingOrder.discount_amt ?? 0)}</strong>
                </div>
              )}
              {viewingOrder.tax_amt !== undefined && (
                <div className="flex justify-between">
                  <span className="text-outline">Thuế VAT (10%):</span>
                  <strong>{formatVnd(viewingOrder.tax_amt)}</strong>
                </div>
              )}
              <div className="flex justify-between border-t border-dashed border-outline-variant pt-1.5 text-sm font-bold">
                <span>Tổng cộng:</span>
                <span className="text-primary">{formatVnd(viewingOrder.order_value)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </PageShell>
  );
}


const kitchenColumns: OperationalStatus[] = [
  "waiting",
  "preparing",
  "cooking",
  "plating",
  "ready",
];

function nextStatus(status: OperationalStatus): OperationalStatus {
  if (status === "waiting") return "preparing";
  if (status === "preparing") return "cooking";
  if (status === "cooking") return "plating";
  if (status === "plating") return "ready";
  return status;
}

export function KitchenDisplayPage() {
  const [stationFilter, setStationFilter] = useState("Tất cả");
  const [tasks, setTasks] = useState<KitchenTask[]>(kitchenTasks);
  const stationOptions = [
    "Tất cả",
    ...Array.from(new Set(kitchenTasks.map((task) => task.station))),
  ];
  const visibleTasks =
    stationFilter === "Tất cả"
      ? tasks
      : tasks.filter((task) => task.station === stationFilter);

  const updateTask = (taskId: string, status: OperationalStatus) => {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, status } : task)),
    );
  };

  return (
    <PageShell
      title="Bảng việc của bếp"
      actions={
        <>
          <SelectInput
            value={stationFilter}
            onChange={(event) => setStationFilter(event.target.value)}
            className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold text-on-surface"
          >
            {stationOptions.map((station) => (
              <option key={station}>{station}</option>
            ))}
          </SelectInput>
          <ActionButton>
            <Flame className="h-4 w-4" />
            Ca tối
          </ActionButton>
        </>
      }
    >
      <div className="grid gap-4 xl:grid-cols-5">
        {kitchenColumns.map((status) => {
          const meta = statusMeta[status];
          const columnTasks = visibleTasks.filter((task) =>
            status === "waiting"
              ? task.status === "waiting" || task.status === "delayed"
              : task.status === status,
          );
          return (
            <Card key={status} className="overflow-hidden">
              <div
                className="flex items-center justify-between gap-3 px-4 py-3"
                style={{
                  background: meta.background,
                  color: meta.color,
                }}
              >
                <h2 className="text-sm font-extrabold uppercase tracking-wider">
                  {meta.label}
                </h2>
                <span className="rounded-full bg-white/70 px-2 py-1 text-xs font-extrabold">
                  {columnTasks.length}
                </span>
              </div>
              <div className="grid gap-3 p-3">
                {columnTasks.map((task) => {
                  const isDelayed =
                    task.status === "delayed" || task.elapsed > task.target;
                  return (
                    <article
                      key={task.id}
                      className={cn(
                        "rounded-xl border bg-surface-container-lowest p-4 shadow-(--shadow-level-1)",
                        isDelayed
                          ? "border-red-300 ring-2 ring-red-100"
                          : "border-outline-variant",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-primary">
                            {task.table}
                          </p>
                          <h3 className="mt-1 text-lg font-extrabold text-on-surface">
                            {task.dish}
                          </h3>
                        </div>
                        <span className="rounded-lg bg-surface-container-low px-2 py-1 text-base font-extrabold text-on-surface">
                          x{task.quantity}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-bold text-on-surface-variant">
                        <span>{task.station}</span>
                        <span className="text-right">{task.orderTime}</span>
                        <span className={isDelayed ? "text-red-600" : ""}>
                          {task.elapsed} / {task.target} min
                        </span>
                        <span className="text-right uppercase">
                          {priorityLabel(task.priority)}
                        </span>
                      </div>
                      {task.notes && (
                        <p className="mt-3 rounded-lg bg-surface-container-low px-3 py-2 text-xs font-semibold text-on-surface-variant">
                          {task.notes}
                        </p>
                      )}
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateTask(
                              task.id,
                              task.status === "waiting"
                                ? "preparing"
                                : nextStatus(task.status),
                            )
                          }
                          className="h-11 rounded-lg bg-primary text-sm font-extrabold text-on-primary"
                        >
                          {task.status === "waiting" ? "BẮT ĐẦU" : "XONG"}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, "delayed")}
                          className="h-11 rounded-lg bg-amber-500 text-sm font-extrabold text-white"
                        >
                          BÁO TRỄ
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, "remake")}
                          className="h-11 rounded-lg bg-rose-600 text-sm font-extrabold text-white"
                        >
                          LÀM LẠI
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, "waste")}
                          className="h-11 rounded-lg bg-red-700 text-sm font-extrabold text-white"
                        >
                          HAO HỤT
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>
    </PageShell>
  );
}

export function HeadChefPage() {
  return (
    <PageShell title="Điều phối trạm bếp">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Đơn đang xử lý", value: "42", palette: KPI_PALETTES.primary, isUp: true, trend: "Đang xử lý" },
          { label: "Đơn bị trễ", value: "5", palette: KPI_PALETTES.warning, isUp: false, trend: "Cần chú ý" },
          { label: "TG nấu trung bình", value: "13.8 phút", palette: KPI_PALETTES.success, isUp: true, trend: "Ổn định" },
          { label: "Trạm quá tải", value: "2", palette: KPI_PALETTES.danger, isUp: false, trend: "Quá tải" },
        ].map((item) => (
          <MetricSparklineCard
            key={item.label}
            label={item.label}
            value={item.value}
            trend={item.trend}
            isUp={item.isUp}
            subtext="Ca tối"
            palette={item.palette}
          />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stations.map((station) => (
          <Card key={station.name} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-on-surface">
                  {station.name}
                </h2>
                <p className="mt-1 text-sm font-semibold text-on-surface-variant">
                  {station.waiting} đang chờ · {station.active} đang làm
                </p>
              </div>
              <StatusBadge status={station.status} />
            </div>
            <div className="mt-5">
              <div className="mb-2 flex justify-between text-xs font-bold text-on-surface-variant">
                <span>Tải hiện tại</span>
                <span>{station.load}%</span>
              </div>
              <ProgressBar value={station.load} />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-surface-container-low p-3">
                <p className="text-xs font-bold text-outline">Thời gian TB</p>
                <p className="mt-1 text-lg font-extrabold">
                  {station.averageTime}m
                </p>
              </div>
              <div className="rounded-lg bg-surface-container-low p-3">
                <p className="text-xs font-bold text-outline">Việc mở</p>
                <p className="mt-1 text-lg font-extrabold">
                  {station.waiting + station.active}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </PageShell>
  );
}

export function MenuManagementPage() {
  return (
    <PageShell
      title="Quản lý thực đơn"
      actions={
        <ActionButton tone="primary">
          <Plus className="h-4 w-4" />
          Thêm món
        </ActionButton>
      }
    >
      <Card>
        <SearchFilterBar placeholder="Tìm tên món, nhóm món, trạm bếp...">
          <FilterButton label="Danh mục món" />
          <FilterButton label="Trạm bếp" />
          <FilterButton label="Trạng thái" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Món",
            "Nhóm",
            "Giá bán",
            "Chi phí TP",
            "Trạm",
            "TG nấu",
            "Trạng thái",
            "Thao tác",
          ]}
        >
          {menuDishes.map((dish) => (
            <tr key={dish.id} className="hover:bg-surface-container-low">
              <td className="px-5 py-4">
                <div className="flex items-center gap-3">
                  <img
                    src={dish.imageUrl}
                    alt={dish.name}
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 rounded-md object-cover"
                  />
                  <span className="font-extrabold text-on-surface">
                    {dish.name}
                  </span>
                </div>
              </td>
              <td className="px-5 py-4 font-semibold text-on-surface-variant">
                {dish.category}
              </td>
              <td className="px-5 py-4 font-extrabold">
                {formatVnd(dish.price)}
              </td>
              <td className="px-5 py-4">
                <span
                  className={cn(
                    "font-extrabold",
                    dish.foodCostPercent > 35
                      ? "text-red-600"
                      : dish.foodCostPercent > 30
                        ? "text-amber-600"
                        : "text-emerald-600",
                  )}
                >
                  {dish.foodCostPercent}%
                </span>
              </td>
              <td className="px-5 py-4 font-semibold text-on-surface-variant">
                {dish.station}
              </td>
              <td className="px-5 py-4 font-semibold">{dish.cookingTime}m</td>
              <td className="px-5 py-4">
                <StatusBadge
                  status={
                    dish.status === "available"
                      ? "ready"
                      : dish.status === "limited"
                        ? "warning"
                        : "cancelled"
                  }
                />
              </td>
              <td className="px-5 py-4">
                <button className="rounded-lg p-2 text-outline hover:bg-surface-container-low">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function RecipesPage() {
  const { data: recipeRows } = useApiData(listRecipes, [] as RecipeDto[]);
  const recipes = useMemo(() => recipeRows.map(mapRecipe), [recipeRows]);
  return (
    <PageShell
      title="Danh sách công thức"
      actions={
        <ActionButton tone="primary">
          <Plus className="h-4 w-4" />
          Thêm công thức
        </ActionButton>
      }
    >
      <Card>
        <SearchFilterBar placeholder="Tìm công thức...">
          <FilterButton label="Chi phí TP %" />
          <FilterButton label="Biên lợi nhuận" />
          <FilterButton label="Trạng thái" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Món",
            "Nhóm",
            "Giá bán",
            "Giá vốn công thức",
            "Chi phí TP",
            "Biên gộp",
            "Nguyên liệu",
            "Trạng thái",
          ]}
        >
          {recipes.map((recipe) => (
            <tr key={recipe.id} className="hover:bg-surface-container-low">
              <td className="px-5 py-4">
                <Link
                  href={`/recipes/${recipe.id}`}
                  className="font-extrabold text-primary hover:underline"
                >
                  {recipe.dish}
                </Link>
              </td>
              <td className="px-5 py-4 font-semibold text-on-surface-variant">
                {recipe.category}
              </td>
              <td className="px-5 py-4 font-extrabold">
                {formatVnd(recipe.sellingPrice)}
              </td>
              <td className="px-5 py-4 font-semibold">
                {formatVnd(recipe.recipeCost)}
              </td>
              <td className="px-5 py-4 font-extrabold">
                {recipe.foodCostPercent}%
              </td>
              <td className="px-5 py-4 font-semibold">{recipe.grossMargin}%</td>
              <td className="px-5 py-4 font-semibold">
                {recipe.ingredients.length}
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={recipe.status} />
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function RecipeDetailPage() {
  const params = useParams<{ recipeId: string }>();
  const recipeId = params.recipeId;
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadRecipe = useCallback(async () => {
    if (!recipeId) return;
    setIsLoading(true);
    try {
      setRecipe(mapRecipe(await getRecipe(recipeId)));
    } finally {
      setIsLoading(false);
    }
  }, [recipeId]);

  useEffect(() => {
    void loadRecipe();
  }, [loadRecipe]);

  if (!recipe) {
    return (
      <PageShell title="Chi tiết công thức">
        <Card className="flex min-h-48 items-center justify-center text-sm font-bold text-on-surface-variant">
          {isLoading ? "Đang tải công thức..." : "Không tìm thấy công thức."}
        </Card>
      </PageShell>
    );
  }
  const grossProfit = recipe.sellingPrice - recipe.recipeCost;
  return (
    <PageShell
      title={recipe.dish}
      actions={
        <>
          <ActionButton disabled={isLoading} onClick={() => void loadRecipe()}>
            <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
            Tính lại
          </ActionButton>
          <ActionButton tone="primary">
            <Plus className="h-4 w-4" />
            Thêm nguyên liệu
          </ActionButton>
        </>
      }
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title="Phân rã nguyên liệu" subtitle={recipe.category} />
          <SimpleTable
            headers={[
              "Nguyên liệu",
              "Định lượng",
              "Đơn giá",
              "Thành tiền",
              "Tỷ trọng",
            ]}
          >
            {recipe.ingredients.map((ingredient) => (
              <tr
                key={ingredient.name}
                className="hover:bg-surface-container-low"
              >
                <td className="px-5 py-4 font-extrabold">{ingredient.name}</td>
                <td className="px-5 py-4 font-semibold">
                  {ingredient.quantity}
                  {ingredient.unit}
                </td>
                <td className="px-5 py-4 font-semibold">
                  {formatVnd(ingredient.unitCost)}
                </td>
                <td className="px-5 py-4 font-extrabold">
                  {formatVnd(ingredient.totalCost)}
                </td>
                <td className="px-5 py-4 font-semibold">
                  {formatNumber(
                    (ingredient.totalCost / recipe.recipeCost) * 100,
                  )}
                  %
                </td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-extrabold text-on-surface">
            Tóm tắt cost
          </h2>
          <div className="mt-4 grid gap-3">
            {[
              ["Giá vốn công thức", formatVnd(recipe.recipeCost)],
              ["Giá bán", formatVnd(recipe.sellingPrice)],
              ["Chi phí TP %", `${recipe.foodCostPercent}%`],
              ["Lợi nhuận gộp", formatVnd(grossProfit)],
              ["Biên gộp", `${recipe.grossMargin}%`],
              ["Mục tiêu chi phí TP", `${recipe.targetFoodCost}%`],
              [
                "Chênh lệch mục tiêu",
                `${formatNumber(recipe.foodCostPercent - recipe.targetFoodCost)}%`,
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-lg bg-surface-container-low px-3 py-3"
              >
                <span className="text-sm font-bold text-on-surface-variant">
                  {label}
                </span>
                <span className="text-sm font-extrabold text-on-surface">
                  {value}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}

export function InventoryPage() {
  const { data: ingredientRows } = useApiData(
    listIngredients,
    [] as IngredientDto[],
  );
  const ingredients = useMemo(
    () => ingredientRows.map(mapIngredient),
    [ingredientRows],
  );
  const inventoryValue = ingredients.reduce(
    (total, ingredient) => total + ingredient.inventoryValue,
    0,
  );
  const lowStockCount = ingredients.filter((item) => item.status === "low").length;
  const criticalCount = ingredients.filter(
    (item) => item.status === "critical",
  ).length;
  return (
    <PageShell
      title="Tồn nguyên liệu"
      actions={
        <>
          <ActionButton>
            <PackageCheck className="h-4 w-4" />
            Nhập kho
          </ActionButton>
          <ActionButton tone="primary">
            <Boxes className="h-4 w-4" />
            Kiểm kê
          </ActionButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Giá trị tồn kho", formatVnd(inventoryValue), CircleDollarSign],
          ["Tổng nguyên liệu", String(ingredients.length), Boxes],
          ["Sắp hết", String(lowStockCount), AlertTriangle],
          ["Nghiêm trọng", String(criticalCount), AlertTriangle],
          ["Dư tồn", String(ingredients.filter((item) => item.status === "warning").length), Clock3],
        ].map(([label, value, Icon]) => (
          <KpiCard
            key={label as string}
            label={label as string}
            value={value as string}
            helper="Chi nhánh hiện tại"
            trend={label === "Nghiêm trọng" ? "warning" : "up"}
            icon={Icon as typeof CircleDollarSign}
          />
        ))}
      </div>
      <Card>
        <SearchFilterBar placeholder="Tìm nguyên liệu...">
          <FilterButton label="Nhóm" />
          <FilterButton label="Trạng thái tồn" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Nguyên liệu",
            "Tồn hiện tại",
            "Có thể dùng",
            "Tối thiểu",
            "Đơn giá",
            "Giá trị",
            "Hạn dùng",
            "Trạng thái",
          ]}
        >
          {ingredients.map((ingredient) => (
            <tr key={ingredient.id} className="hover:bg-surface-container-low">
              <td className="px-5 py-4">
                <p className="font-extrabold">{ingredient.name}</p>
                <p className="mt-1 text-xs font-bold text-outline">
                  {ingredient.code}
                </p>
              </td>
              <td className="px-5 py-4 font-extrabold">
                {ingredient.currentStock}
                {ingredient.unit}
              </td>
              <td className="px-5 py-4 font-semibold">
                {ingredient.availableStock}
                {ingredient.unit}
              </td>
              <td className="px-5 py-4 font-semibold">
                {ingredient.minimumStock}
                {ingredient.unit}
              </td>
              <td className="px-5 py-4 font-semibold">
                {formatVnd(ingredient.averageUnitCost)}
              </td>
              <td className="px-5 py-4 font-extrabold">
                {formatVnd(ingredient.inventoryValue)}
              </td>
              <td className="px-5 py-4 font-semibold">
                {ingredient.nearestExpiry}
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={ingredient.status} />
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function InventoryTransactionsPage() {
  const { data: movementRows } = useApiData(
    listInventoryMovements,
    [] as InventoryMovementDto[],
  );
  const inventoryTransactions = useMemo(
    () => movementRows.map(mapInventoryMovement),
    [movementRows],
  );
  return (
    <PageShell title="Giao dịch tồn kho">
      <Card>
        <SearchFilterBar placeholder="Tìm giao dịch...">
          <FilterButton label="Loại" />
          <FilterButton label="Ngày" />
          <FilterButton label="Nhân sự" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Ngày / giờ",
            "Nguyên liệu",
            "Loại",
            "Số lượng",
            "Trước",
            "Sau",
            "Ảnh hưởng cost",
            "Tham chiếu",
            "Nhân sự",
            "Lý do",
          ]}
        >
          {inventoryTransactions.map((transaction) => (
            <tr key={transaction.id} className="hover:bg-surface-container-low">
              <td className="px-5 py-4 font-semibold">
                {transaction.dateTime}
              </td>
              <td className="px-5 py-4 font-extrabold">
                {transaction.ingredient}
              </td>
              <td className="px-5 py-4">
                <span className="badge badge-secondary">
                  {transaction.type}
                </span>
              </td>
              <td className="px-5 py-4 font-extrabold">
                {transaction.quantity}
              </td>
              <td className="px-5 py-4 font-semibold">{transaction.before}</td>
              <td className="px-5 py-4 font-semibold">{transaction.after}</td>
              <td
                className={cn(
                  "px-5 py-4 font-extrabold",
                  transaction.costImpact < 0
                    ? "text-red-600"
                    : "text-emerald-600",
                )}
              >
                {formatVnd(transaction.costImpact)}
              </td>
              <td className="px-5 py-4 font-semibold">
                {transaction.reference}
              </td>
              <td className="px-5 py-4 font-semibold">{transaction.staff}</td>
              <td className="px-5 py-4 font-semibold text-on-surface-variant">
                {transaction.reason}
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function WasteManagementPage() {
  const { data: wasteRows } = useApiData(
    listWasteRecords,
    [] as WasteRecordDto[],
  );
  const wasteRecords = useMemo(
    () => wasteRows.map(mapWasteRecord),
    [wasteRows],
  );
  const wasteByReason = useMemo(() => {
    const totals = new Map<string, number>();
    wasteRows.forEach((record) => {
      totals.set(record.reason, (totals.get(record.reason) || 0) + record.total_cost);
    });
    return Array.from(totals, ([name, value]) => ({ name, value }));
  }, [wasteRows]);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const sumWasteSince = (start: Date) =>
    wasteRows
      .filter((record) => new Date(record.created_at) >= start)
      .reduce((total, record) => total + record.total_cost, 0);
  const topWaste = wasteRows.reduce<WasteRecordDto | null>(
    (top, row) => (!top || row.total_cost > top.total_cost ? row : top),
    null,
  );
  return (
    <PageShell
      title="Quản lý hao hụt và thất thoát"
      actions={
        <ActionButton tone="danger">
          <Trash2 className="h-4 w-4" />
          Ghi nhận hao hụt
        </ActionButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Hao hụt hôm nay", formatVnd(sumWasteSince(startOfToday)), Trash2],
          ["Hao hụt 7 ngày", formatVnd(sumWasteSince(startOfWeek)), BarChart3],
          ["Hao hụt tháng này", formatVnd(sumWasteSince(startOfMonth)), CircleDollarSign],
          ["Số phiếu hao hụt", String(wasteRows.length), Scale],
          ["Hao hụt lớn nhất", topWaste?.ingredient_name || "—", AlertTriangle],
        ].map(([label, value, Icon]) => (
          <KpiCard
            key={label as string}
            label={label as string}
            value={value as string}
            helper="Đã ghi nhận"
            trend={label === "Tỷ lệ hao hụt" ? "warning" : "up"}
            icon={Icon as typeof CircleDollarSign}
          />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <ChartCard title="Hao hụt theo lý do">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={wasteByReason}
                dataKey="value"
                nameKey="name"
                outerRadius={92}
              >
                {wasteByReason.map((item, index) => (
                  <Cell
                    key={item.name}
                    fill={chartColors[index % chartColors.length]}
                  />
                ))}
              </Pie>
              <RechartsTooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
        <Card>
          <CardHeader title="Phiếu hao hụt" />
          <SimpleTable
            headers={[
              "Ngày",
              "Món / nguyên liệu",
              "Số lượng",
              "Chi phí",
              "Lý do",
              "Đơn",
              "Trạm",
              "Nhân sự",
              "Trạng thái",
            ]}
          >
            {wasteRecords.map((record) => (
              <tr key={record.id} className="hover:bg-surface-container-low">
                <td className="px-5 py-4 font-semibold">{record.date}</td>
                <td className="px-5 py-4 font-extrabold">{record.item}</td>
                <td className="px-5 py-4 font-semibold">{record.quantity}</td>
                <td className="px-5 py-4 font-extrabold">
                  {formatVnd(record.cost)}
                </td>
                <td className="px-5 py-4 font-semibold">{record.reason}</td>
                <td className="px-5 py-4 font-semibold">{record.order}</td>
                <td className="px-5 py-4 font-semibold">{record.station}</td>
                <td className="px-5 py-4 font-semibold">{record.staff}</td>
                <td className="px-5 py-4">
                  <StatusBadge status={record.status} />
                </td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
      </div>
    </PageShell>
  );
}

export function FoodCostOverviewPage() {
  const { data: overview } = useApiData(getFoodCostOverview, {
    kpis: [],
    ingredients: [],
    category_food_cost: [],
    variances: [],
    recommendations: [],
  } as FoodCostOverviewDto);
  const { data: alertRows } = useApiData(
    listFoodCostAlerts,
    [] as FoodCostAlertDto[],
  );
  const alerts = useMemo(() => alertRows.map(mapFoodCostAlert), [alertRows]);
  return (
    <PageShell
      title="Tổng quan chi phí thực phẩm"
      actions={
        <ActionButton tone="primary">
          <ReceiptText className="h-4 w-4" />
          Tạo báo cáo
        </ActionButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overview.kpis.map((kpi, index) => {
          const palette = [
            KPI_PALETTES.primary,
            KPI_PALETTES.success,
            KPI_PALETTES.warning,
            KPI_PALETTES.danger,
          ][index] || KPI_PALETTES.primary;
          return (
            <MetricSparklineCard
              key={kpi.label}
              label={kpi.label}
              value={kpi.value}
              trend={kpi.tone === "good" ? "Ổn định" : "Theo dõi"}
              isUp={kpi.tone === "good"}
              subtext={kpi.helper}
              palette={palette}
            />
          );
        })}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Chi phí thực tế vs lý thuyết">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={overview.variances}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="ingredient" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar
                dataKey="variance_cost"
                fill="#5865e8"
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Chi phí thực phẩm theo nhóm món">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={overview.category_food_cost}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="category" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Line
                type="monotone"
                dataKey="food_cost_percent"
                stroke="#5865e8"
                strokeWidth={3}
                dot={false}
                name="Chi phí TP %"
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Cảnh báo cost" />
          <div className="divide-y divide-outline-variant">
            {alerts.map((alert) => (
              <div key={alert.id} className="flex items-start gap-3 px-5 py-4">
                <StatusBadge
                  status={
                    alert.severity === "critical" ? "critical" : "warning"
                  }
                />
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold text-on-surface">
                    {alert.title}
                  </p>
                  <p className="mt-1 text-sm font-medium text-on-surface-variant">
                    {alert.description}
                  </p>
                </div>
                <Link
                  href="/admin/food-cost/variance"
                  className="text-sm font-extrabold text-primary"
                >
                  Xem xét
                </Link>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Hành động đề xuất" />
          <div className="divide-y divide-outline-variant">
            {overview.recommendations.slice(0, 4).map((recommendation) => (
              <div key={recommendation.id} className="px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-extrabold text-on-surface">
                    {recommendation.title}
                  </p>
                </div>
                <p className="mt-1 text-sm font-medium text-on-surface-variant">
                  {recommendation.body}
                </p>
                <p className="mt-2 text-xs font-extrabold text-emerald-600">
                  Tiết kiệm dự kiến {formatVnd(recommendation.saving)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PageShell>
  );
}

export function FoodCostIngredientsPage() {
  const { data: ingredientRows } = useApiData(
    listIngredients,
    [] as IngredientDto[],
  );
  const ingredients = useMemo(
    () => ingredientRows.map(mapIngredient),
    [ingredientRows],
  );
  const selectedIngredient = ingredients[0];
  if (!selectedIngredient) {
    return (
      <PageShell title="Nguyên liệu">
        <Card className="flex min-h-48 items-center justify-center text-sm font-bold text-on-surface-variant">
          Chưa có dữ liệu nguyên liệu.
        </Card>
      </PageShell>
    );
  }
  return (
    <PageShell
      title="Nguyên liệu"
      actions={
        <ActionButton tone="primary">
          <Plus className="h-4 w-4" />
          Thêm nguyên liệu
        </ActionButton>
      }
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card>
          <SearchFilterBar placeholder="Tìm nguyên liệu...">
            <FilterButton label="Biến động giá" />
            <FilterButton label="Trạng thái" />
          </SearchFilterBar>
          <SimpleTable
            headers={[
              "Nguyên liệu",
              "Nhóm",
              "Tồn hiện tại",
              "Giá TB",
              "Giá gần nhất",
              "Giá trị tồn",
              "Hạn dùng",
              "Trạng thái",
            ]}
          >
            {ingredients.map((ingredient) => (
              <tr
                key={ingredient.id}
                className="hover:bg-surface-container-low"
              >
                <td className="px-5 py-4">
                  <p className="font-extrabold">{ingredient.name}</p>
                  <p className="mt-1 text-xs font-bold text-outline">
                    {ingredient.code}
                  </p>
                </td>
                <td className="px-5 py-4 font-semibold">
                  {ingredient.category}
                </td>
                <td className="px-5 py-4 font-extrabold">
                  {ingredient.currentStock}
                  {ingredient.unit}
                </td>
                <td className="px-5 py-4 font-semibold">
                  {formatVnd(ingredient.averageUnitCost)}
                </td>
                <td className="px-5 py-4 font-semibold">
                  {formatVnd(ingredient.lastPurchaseCost)}
                </td>
                <td className="px-5 py-4 font-extrabold">
                  {formatVnd(ingredient.inventoryValue)}
                </td>
                <td className="px-5 py-4 font-semibold">
                  {ingredient.nearestExpiry}
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={ingredient.status} />
                </td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
        <Card>
          <CardHeader title={selectedIngredient.name} />
          <div className="grid gap-3 p-5">
            {[
              [
                "Tồn hiện tại",
                `${selectedIngredient.currentStock}${selectedIngredient.unit}`,
              ],
              [
                "Có thể dùng",
                `${selectedIngredient.availableStock}${selectedIngredient.unit}`,
              ],
              ["Giá trung bình", formatVnd(selectedIngredient.averageUnitCost)],
              [
                "Giá mua gần nhất",
                formatVnd(selectedIngredient.lastPurchaseCost),
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-lg bg-surface-container-low px-3 py-3"
              >
                <span className="text-sm font-bold text-on-surface-variant">
                  {label}
                </span>
                <span className="text-sm font-extrabold">{value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Tồn kho hiện tại">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ingredients}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar dataKey="currentStock" fill="#5865e8" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Đơn giá hiện tại">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ingredients}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar dataKey="averageUnitCost" fill="#0891b2" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </PageShell>
  );
}

export function FoodCostRecipesPage() {
  const { data: recipeRows } = useApiData(listRecipes, [] as RecipeDto[]);
  const recipes = useMemo(() => recipeRows.map(mapRecipe), [recipeRows]);
  return (
    <PageShell title="Chi phí công thức">
      <Card>
        <SearchFilterBar placeholder="Tìm công thức chi phí thực phẩm...">
          <FilterButton label="Nhóm" />
          <FilterButton label="Chi phí TP %" />
          <FilterButton label="Trạng thái" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Món",
            "Giá bán",
            "Giá vốn công thức",
            "Chi phí TP %",
            "Mục tiêu",
            "Chênh lệch",
            "Trạng thái",
            "Thao tác",
          ]}
        >
          {recipes.map((recipe) => (
            <tr key={recipe.id} className="hover:bg-surface-container-low">
              <td className="px-5 py-4 font-extrabold">{recipe.dish}</td>
              <td className="px-5 py-4 font-extrabold">
                {formatVnd(recipe.sellingPrice)}
              </td>
              <td className="px-5 py-4 font-semibold">
                {formatVnd(recipe.recipeCost)}
              </td>
              <td className="px-5 py-4 font-extrabold">
                {recipe.foodCostPercent}%
              </td>
              <td className="px-5 py-4 font-semibold">
                {recipe.targetFoodCost}%
              </td>
              <td
                className={cn(
                  "px-5 py-4 font-extrabold",
                  recipe.foodCostPercent > recipe.targetFoodCost
                    ? "text-red-600"
                    : "text-emerald-600",
                )}
              >
                {formatNumber(recipe.foodCostPercent - recipe.targetFoodCost)}%
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={recipe.status} />
              </td>
              <td className="px-5 py-4">
                <Link
                  href={`/recipes/${recipe.id}`}
                  className="text-sm font-extrabold text-primary"
                >
                  Xem công thức
                </Link>
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function DishCostingPage() {
  const { data: recipeRows } = useApiData(listRecipes, [] as RecipeDto[]);
  const recipes = useMemo(() => recipeRows.map(mapRecipe), [recipeRows]);
  return (
    <PageShell title="Giá vốn món">
      <Card>
        <SearchFilterBar placeholder="Tìm món...">
          <FilterButton label="Mục tiêu chi phí TP" />
          <FilterButton label="Biên lợi nhuận" />
          <FilterButton label="Trạng thái" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Món",
            "Giá bán",
            "Giá vốn công thức",
            "Chi phí TP %",
            "Mục tiêu",
            "Biên gộp",
            "Trạng thái",
            "Giá đề xuất",
          ]}
        >
          {recipes.map((recipe) => {
            const suggestedPrice =
              recipe.recipeCost / (recipe.targetFoodCost / 100);
            return (
              <tr key={recipe.id} className="hover:bg-surface-container-low">
                <td className="px-5 py-4 font-extrabold">{recipe.dish}</td>
                <td className="px-5 py-4 font-extrabold">
                  {formatVnd(recipe.sellingPrice)}
                </td>
                <td className="px-5 py-4 font-semibold">
                  {formatVnd(recipe.recipeCost)}
                </td>
                <td className="px-5 py-4 font-extrabold">
                  {recipe.foodCostPercent}%
                </td>
                <td className="px-5 py-4 font-semibold">
                  {recipe.targetFoodCost}%
                </td>
                <td className="px-5 py-4 font-semibold">
                  {recipe.grossMargin}%
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={recipe.status} />
                </td>
                <td className="px-5 py-4 font-extrabold text-primary">
                  {formatVnd(suggestedPrice)}
                </td>
              </tr>
            );
          })}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function ActualVsTheoreticalPage() {
  const { data: varianceRows } = useApiData(
    listFoodCostVariances,
    [] as FoodCostVarianceDto[],
  );
  const actualVsTheoretical = varianceRows.map((row) => ({
    ingredient: row.ingredient,
    theoretical: `${formatNumber(row.theoretical_usage)}${row.unit_symbol}`,
    actual: `${formatNumber(row.actual_usage)}${row.unit_symbol}`,
    varianceQty: `${row.variance_qty >= 0 ? "+" : ""}${formatNumber(row.variance_qty)}${row.unit_symbol}`,
    variancePercent: row.variance_percent,
    varianceCost: row.variance_cost,
    status: row.status as OperationalStatus,
  }));
  return (
    <PageShell title="Thực tế vs lý thuyết">
      <Card>
        <SearchFilterBar placeholder="Tìm nguyên liệu...">
          <FilterButton label="Trạng thái" />
          <FilterButton label="Chênh lệch %" />
          <FilterButton label="Khoảng ngày" />
        </SearchFilterBar>
        <SimpleTable
          headers={[
            "Nguyên liệu",
            "Dùng lý thuyết",
            "Dùng thực tế",
            "Lệch SL",
            "Lệch %",
            "Chi phí lệch",
            "Trạng thái",
            "Thao tác",
          ]}
        >
          {actualVsTheoretical.map((item) => (
            <tr
              key={item.ingredient}
              className="hover:bg-surface-container-low"
            >
              <td className="px-5 py-4 font-extrabold">{item.ingredient}</td>
              <td className="px-5 py-4 font-semibold">{item.theoretical}</td>
              <td className="px-5 py-4 font-semibold">{item.actual}</td>
              <td className="px-5 py-4 font-extrabold">{item.varianceQty}</td>
              <td className="px-5 py-4 font-extrabold">
                {item.variancePercent}%
              </td>
              <td className="px-5 py-4 font-extrabold">
                {formatVnd(item.varianceCost)}
              </td>
              <td className="px-5 py-4">
                <StatusBadge status={item.status} />
              </td>
              <td className="px-5 py-4">
                <Link
                  href="/admin/food-cost/variance"
                  className="inline-flex items-center gap-2 text-sm font-extrabold text-primary"
                >
                  Điều tra
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </PageShell>
  );
}

export function VarianceAnalysisPage() {
  const { data: varianceRows } = useApiData(
    listFoodCostVariances,
    [] as FoodCostVarianceDto[],
  );
  const totalVariance = varianceRows.reduce(
    (total, row) => total + Math.abs(row.variance_cost),
    0,
  );
  const criticalVariance = varianceRows
    .filter((row) => row.status === "critical")
    .reduce((total, row) => total + Math.abs(row.variance_cost), 0);
  const largestVariance = [...varianceRows].sort(
    (left, right) => Math.abs(right.variance_cost) - Math.abs(left.variance_cost),
  )[0];
  const varianceBreakdown = varianceRows.map((row) => ({
    name: row.ingredient,
    value: Math.abs(row.variance_qty),
    cost: Math.abs(row.variance_cost),
    unit: row.unit_symbol,
  }));
  return (
    <PageShell title="Phân tích chênh lệch">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Tổng chênh lệch", value: formatVnd(totalVariance), palette: KPI_PALETTES.danger, isUp: totalVariance === 0, trend: "Chênh lệch" },
          { label: "Mức nghiêm trọng", value: formatVnd(criticalVariance), palette: KPI_PALETTES.warning, isUp: criticalVariance === 0, trend: "Nghiêm trọng" },
          { label: "Số nguyên liệu lệch", value: String(varianceRows.length), palette: KPI_PALETTES.primary, isUp: varianceRows.length === 0, trend: `${varianceRows.length} mục` },
          { label: "Lệch lớn nhất", value: `${formatNumber(largestVariance?.variance_percent || 0)}%`, palette: KPI_PALETTES.info, isUp: false, trend: "Cao nhất" },
        ].map((item) => (
          <MetricSparklineCard
            key={item.label}
            label={item.label}
            value={item.value}
            trend={item.trend}
            isUp={item.isUp}
            subtext={largestVariance?.ingredient || "Dữ liệu hiện tại"}
            palette={item.palette}
          />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">
                {largestVariance?.ingredient || "Chưa có dữ liệu"}
              </h2>
              <p className="mt-1 text-sm font-semibold text-on-surface-variant">
                Lý thuyết {formatNumber(largestVariance?.theoretical_usage || 0)}
                {largestVariance?.unit_symbol || ""} · Thực tế {formatNumber(largestVariance?.actual_usage || 0)}
                {largestVariance?.unit_symbol || ""}
              </p>
            </div>
            <StatusBadge
              status={
                (largestVariance?.status as OperationalStatus | undefined) ||
                "healthy"
              }
            />
          </div>
          <div className="mt-5 grid gap-3">
            {varianceBreakdown.map((item) => (
              <div key={item.name}>
                <div className="mb-2 flex items-center justify-between text-sm font-bold">
                  <span>{item.name}</span>
                  <span>
                    {formatNumber(item.value)}{item.unit} · {formatVnd(item.cost)}
                  </span>
                </div>
                <ProgressBar
                  value={totalVariance > 0 ? (item.cost / totalVariance) * 100 : 0}
                />
              </div>
            ))}
          </div>
        </Card>
        <ChartCard title="Chênh lệch theo nguyên liệu">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={varianceBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <RechartsTooltip />
              <Bar dataKey="cost" fill="#ef4444" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
      <Card>
        <CardHeader title="Hành động điều tra" />
        <div className="grid gap-3 p-5 md:grid-cols-5">
          {[
            "Xem phiếu hao hụt",
            "Xem đơn hàng",
            "Xem trạm bếp",
            "Điều tra",
            "Đánh dấu đã xử lý",
          ].map((action, index) => (
            <button
              key={action}
              className={cn(
                "h-11 rounded-lg text-sm font-extrabold",
                index === 4
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant text-on-surface-variant hover:bg-surface-container-low",
              )}
            >
              {action}
            </button>
          ))}
        </div>
      </Card>
    </PageShell>
  );
}

export function FoodCostAlertsPage() {
  const { data: alertRows } = useApiData(
    listFoodCostAlerts,
    [] as FoodCostAlertDto[],
  );
  const foodCostAlerts = useMemo(
    () => alertRows.map(mapFoodCostAlert),
    [alertRows],
  );
  return (
    <PageShell title="Cảnh báo">
      <div className="grid gap-4 xl:grid-cols-2">
        {foodCostAlerts.map((alert) => {
          const Icon = alert.icon;
          return (
            <Card key={alert.id} className="p-5">
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg",
                    alert.severity === "critical"
                      ? "bg-red-50 text-red-600"
                      : alert.severity === "warning"
                        ? "bg-amber-50 text-amber-600"
                        : "bg-blue-50 text-blue-600",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-extrabold text-on-surface">
                      {alert.title}
                    </h2>
                    <span className="text-xs font-bold text-outline">
                      {alert.createdAt}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-on-surface-variant">
                    {alert.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-extrabold text-red-600">
                      {formatVnd(alert.costImpact)}
                    </span>
                    <ActionButton
                      tone={
                        alert.severity === "critical" ? "danger" : "secondary"
                      }
                    >
                      {alert.action}
                    </ActionButton>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </PageShell>
  );
}

export function RecommendationsPage() {
  const { data: recommendations } = useApiData(
    listFoodCostRecommendations,
    [] as FoodCostRecommendationDto[],
  );
  return (
    <PageShell title="Đề xuất tối ưu">
      <div className="grid gap-4 xl:grid-cols-2">
        {recommendations.map((recommendation) => (
          <Card key={recommendation.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-primary">
                  Dữ liệu food cost
                </p>
                <h2 className="mt-1 text-lg font-extrabold text-on-surface">
                  {recommendation.title}
                </h2>
              </div>
            </div>
            <p className="mt-3 text-sm font-semibold text-on-surface-variant">
              {recommendation.body}
            </p>
            <div className="mt-5 grid gap-3">
              <div className="rounded-lg bg-surface-container-low p-3">
                <p className="text-xs font-bold text-outline">Tiết kiệm</p>
                <p className="mt-1 text-sm font-extrabold text-emerald-600">
                  {formatVnd(recommendation.saving)}
                </p>
              </div>
            </div>
            <button className="mt-5 flex h-10 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-extrabold text-on-primary">
              Thực hiện
              <ArrowRight className="h-4 w-4" />
            </button>
          </Card>
        ))}
      </div>
    </PageShell>
  );
}

export function ReportsPage() {
  const { data: dashboard, reload } = useApiData(
    getAdminDashboard,
    null as AdminDashboardDto | null,
  );
  const reportRows = dashboard
    ? [
        ["Giá trị đơn hôm nay", formatVnd(dashboard.kpis.order_value_today)],
        ["Số đơn hôm nay", formatNumber(dashboard.kpis.order_count_today)],
        ["Đơn bếp chưa in", formatNumber(dashboard.kpis.unprinted_order_count)],
        [
          "Chi phí thực phẩm trung bình",
          formatNumber(dashboard.kpis.average_food_cost_percent) + "%",
        ],
        ["Hao hụt hôm nay", formatVnd(dashboard.kpis.waste_cost_today)],
        ["Giá trị tồn kho", formatVnd(dashboard.kpis.inventory_value)],
        ["Nguyên liệu sắp hết", formatNumber(dashboard.kpis.low_stock_count)],
      ]
    : [];

  function exportCsv() {
    if (!dashboard) return;
    const lines = [["Chỉ số", "Giá trị"], ...reportRows].map((row) =>
      row
        .map((cell) => '"' + String(cell).replaceAll('"', '""') + '"')
        .join(","),
    );
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "bao-cao-" + dashboard.generated_at.slice(0, 10) + ".csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <PageShell
      title="Báo cáo vận hành"
      actions={
        <>
          <ActionButton onClick={() => void reload()}>
            <RefreshCw className="h-4 w-4" />
            Tải lại
          </ActionButton>
          <ActionButton onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            In
          </ActionButton>
          <ActionButton tone="primary" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            Xuất CSV
          </ActionButton>
        </>
      }
    >
      <Card>
        <SimpleTable
          headers={["Chỉ số", "Giá trị"]}
        >
          {reportRows.map(([label, value]) => (
            <tr key={label} className="hover:bg-surface-container-low">
              <td className="px-5 py-4 font-extrabold">{label}</td>
              <td className="px-5 py-4 font-semibold">{value}</td>
            </tr>
          ))}
        </SimpleTable>
        {dashboard && (
          <p className="border-t border-outline-variant px-5 py-3 text-xs font-semibold text-outline">
            Dữ liệu chi nhánh {dashboard.branch.name}, cập nhật lúc{" "}
            {new Intl.DateTimeFormat("vi-VN", {
              dateStyle: "short",
              timeStyle: "medium",
            }).format(new Date(dashboard.generated_at))}
          </p>
        )}
      </Card>
    </PageShell>
  );
}

export function NotificationsPage() {
  const { data: notifications } = useApiData(
    listFoodCostAlerts,
    [] as FoodCostAlertDto[],
  );
  return (
    <PageShell title="Trung tâm thông báo">
      <Card>
        <div className="divide-y divide-outline-variant">
          {notifications.map((item) => {
            const Icon = item.severity === "critical" ? AlertTriangle : Bell;
            return (
              <div key={item.id} className="flex items-start gap-4 px-5 py-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-on-primary-fixed">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-extrabold text-on-surface">
                      {item.title}
                    </h2>
                    <span className="text-xs font-bold text-outline">
                      {new Intl.DateTimeFormat("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(item.created_at))}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-on-surface-variant">
                    {item.description}
                  </p>
                  <span className="mt-3 inline-flex rounded-full bg-surface-container-low px-2 py-1 text-xs font-extrabold text-on-surface-variant">
                    {item.action}
                  </span>
                </div>
                {item.status === "open" && (
                  <span className="mt-2 h-2 w-2 rounded-full bg-primary" />
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </PageShell>
  );
}

type StaffDirectoryTab = "internal" | "suppliers";
type SupplierAccountFormMode = "new" | "existing";

const emptyInternalStaffForm = {
  full_name: "",
  email: "",
  password: "",
  role: "warehouse_manager",
  status: "active",
};

const supplierAccountRoles = [
  { value: "supplier_sales", label: "Kinh doanh NCC" },
  { value: "supplier_owner", label: "Chủ NCC" },
  { value: "supplier_delivery", label: "Giao hàng NCC" },
  { value: "supplier_accounting", label: "Kế toán NCC" },
];

const emptySupplierAccountForm = {
  supplierId: "",
  email: "",
  fullName: "",
  password: "",
  role: "supplier_sales",
};

const emptySupplierProfileForm = {
  name: "",
  code: "",
  contactName: "",
  phone: "",
  email: "",
  taxCode: "",
  paymentTerms: "Công nợ 30 ngày",
  notes: "",
};

function supplierRoleLabel(role: string) {
  return (
    supplierAccountRoles.find((item) => item.value === role)?.label ?? role
  );
}

function supplierAccountStatusBadge(status: string) {
  if (status === "active") {
    return <span className="badge badge-success">Đang hoạt động</span>;
  }
  if (status === "disabled") {
    return <span className="badge badge-destructive">Vô hiệu hóa</span>;
  }
  return <span className="badge badge-warning">Tạm khóa</span>;
}

function formatSupplierAccountDate(value: string | null | undefined) {
  if (!value) {
    return "Chưa có";
  }
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function staffPermissionTag(staff: AdminStaffDto) {
  if (staff.is_root || staff.role === "admin") {
    return "Toàn quyền";
  }
  if (staff.permissions.includes("accounting.view")) return "Kế toán";
  if (staff.permissions.includes("inventory.manage")) return "Kho";
  if (staff.permissions.includes("kitchen.manage") || staff.permissions.includes("kitchen.use")) return "Bếp";
  if (staff.permissions.includes("system.staff.access") && !staff.permissions.includes("system.pos.access")) return "Phục vụ";
  if (staff.permissions.includes("pos.manage") || staff.permissions.includes("pos.view")) return "POS";
  return "Chưa phân quyền";
}

function staffActivityMeta(staff: AdminStaffDto) {
  if (staff.activity_status === "active") {
    return { label: "Đang hoạt động", className: "badge-success" };
  }
  if (staff.activity_status === "idle") {
    return { label: "Ít hoạt động", className: "badge-warning" };
  }
  if (staff.activity_status === "inactive") {
    return { label: "Vô hiệu hóa", className: "bg-slate-200 text-slate-900" };
  }
  return { label: "Không hoạt động", className: "bg-slate-200 text-slate-900" };
}

function formatStaffActivityDate(value: string | null) {
  if (!value) return "Chưa hoạt động";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

const emptyAdminStaffLoader = async (): Promise<AdminStaffDto[]> => [];
const emptyAdminStaffRolesLoader = async (): Promise<AdminStaffRoleDto[]> => [];

export function StaffRolesPage() {
  const { user, isCheckingSession } = useAuth();
  const router = useRouter();
  const canViewStaff = user?.role === "admin" || user?.permissions?.includes("staff.view") === true;
  const canManageStaff = user?.role === "admin" || user?.permissions?.includes("staff.manage") === true;
  const canManageStaffPermissions =
    user?.role === "admin" || user?.permissions?.includes("staff.permissions.manage") === true;
  const { data: internalStaff, reload: reloadStaff } = useApiData(
    canViewStaff ? listAdminStaff : emptyAdminStaffLoader,
    [] as AdminStaffDto[],
  );
  const { data: staffRoles } = useApiData(
    canManageStaff ? listAdminStaffRoles : emptyAdminStaffRolesLoader,
    [] as AdminStaffRoleDto[],
  );
  const [activeTab] = useState<StaffDirectoryTab>("internal");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffStatusFilter, setStaffStatusFilter] = useState("all");
  const [isStaffFormOpen, setIsStaffFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<AdminStaffDto | null>(null);
  const [staffForm, setStaffForm] = useState(emptyInternalStaffForm);
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [pendingStaffId, setPendingStaffId] = useState<string | null>(null);
  const [deletingStaff, setDeletingStaff] = useState<AdminStaffDto | null>(null);
  const [permissionStaff, setPermissionStaff] = useState<AdminStaffDto | null>(null);
  const [permissionEditor, setPermissionEditor] = useState<AdminStaffPermissionsDto | null>(null);
  const [isPermissionLoading, setIsPermissionLoading] = useState(false);
  const [isPermissionSaving, setIsPermissionSaving] = useState(false);
  const [supplierAccounts, setSupplierAccounts] = useState<
    SupplierAccountDto[]
  >([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [isSupplierLoading, setIsSupplierLoading] = useState(false);
  const [isSupplierFormOpen, setIsSupplierFormOpen] = useState(false);
  const [isSavingSupplierAccount, setIsSavingSupplierAccount] = useState(false);
  const [supplierAccountFormMode, setSupplierAccountFormMode] =
    useState<SupplierAccountFormMode>("new");
  const [pendingSupplierAccountId, setPendingSupplierAccountId] = useState<
    string | null
  >(null);
  const [supplierLoadError, setSupplierLoadError] = useState<string | null>(
    null,
  );
  const [supplierAccountForm, setSupplierAccountForm] = useState(
    emptySupplierAccountForm,
  );
  const [supplierProfileForm, setSupplierProfileForm] = useState(
    emptySupplierProfileForm,
  );

  useEffect(() => {
    if (!isCheckingSession && user && !canViewStaff) {
      router.replace("/");
    }
  }, [canViewStaff, isCheckingSession, router, user]);

  if (!isCheckingSession && user && !canViewStaff) {
    return null;
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      void reloadStaff();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [reloadStaff]);

  const filteredInternalStaff = useMemo(() => {
    const keyword = staffSearch.trim().toLowerCase();
    return internalStaff.filter((staff) => {
      const matchesSearch = !keyword || [
        staff.full_name,
        staff.email,
        staff.role_label,
        staffPermissionTag(staff),
      ].join(" ").toLowerCase().includes(keyword);
      const matchesStatus =
        staffStatusFilter === "all" || staff.status === staffStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [internalStaff, staffSearch, staffStatusFilter]);
  const {
    page: staffPage,
    totalPages: staffTotalPages,
    pageItems: paginatedInternalStaff,
    setPage: setStaffPage,
  } = useClientPagination(filteredInternalStaff);

  useEffect(() => {
    setStaffPage(1);
  }, [setStaffPage, staffSearch, staffStatusFilter]);

  const activeInternalStaffCount = internalStaff.filter(
    (staff) => staff.activity_status === "active",
  ).length;
  const disabledInternalStaffCount = internalStaff.filter(
    (staff) => staff.status === "disabled",
  ).length;

  function openNewStaffForm() {
    setEditingStaff(null);
    setStaffForm(emptyInternalStaffForm);
    setIsStaffFormOpen(true);
  }

  function openEditStaffForm(staff: AdminStaffDto) {
    setEditingStaff(staff);
    setStaffForm({
      full_name: staff.full_name,
      email: staff.email,
      password: "",
      role: staff.role,
      status: staff.status,
    });
    setIsStaffFormOpen(true);
  }

  async function handleStaffSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!staffForm.full_name.trim() || !staffForm.email.trim()) {
      toast.error("Vui lòng nhập họ tên và email nhân viên.");
      return;
    }
    if (staffForm.password.trim() && staffForm.password.trim().length < 8) {
      toast.error("Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }
    setIsSavingStaff(true);
    try {
      if (editingStaff) {
        await updateAdminStaff(editingStaff.id, {
          full_name: staffForm.full_name.trim(),
          role: staffForm.role,
          status: staffForm.status,
        });
        if (staffForm.password.trim()) {
          await resetAdminStaffPassword(editingStaff.id, staffForm.password.trim());
        }
        toast.success("Đã cập nhật nhân sự và vai trò.");
      } else {
        await createAdminStaff({
          full_name: staffForm.full_name.trim(),
          email: staffForm.email.trim(),
          password: staffForm.password,
          role: staffForm.role,
          status: staffForm.status,
        });
        toast.success("Đã tạo tài khoản nhân viên.");
      }
      await reloadStaff();
      setIsStaffFormOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được tài khoản nhân viên.");
    } finally {
      setIsSavingStaff(false);
    }
  }

  async function handleStaffDelete(staff: AdminStaffDto) {
    if (staff.is_root) return;
    setPendingStaffId(staff.id);
    try {
      await deleteAdminStaff(staff.id);
      await reloadStaff();
      toast.success("Đã xóa tài khoản nhân viên.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không xóa được tài khoản.");
    } finally {
      setPendingStaffId(null);
      setDeletingStaff(null);
    }
  }

  async function openPermissionPanel(staff: AdminStaffDto) {
    setPermissionStaff(staff);
    setPermissionEditor(null);
    setIsPermissionLoading(true);
    try {
      setPermissionEditor(await getAdminStaffPermissions(staff.id));
    } catch (error) {
      setPermissionStaff(null);
      toast.error(error instanceof Error ? error.message : "Không tải được quyền tài khoản.");
    } finally {
      setIsPermissionLoading(false);
    }
  }

  function closePermissionPanel() {
    if (!isPermissionSaving) {
      setPermissionStaff(null);
      setPermissionEditor(null);
    }
  }

  function toggleStaffPermission(permissionCode: string) {
    setPermissionEditor((current) => {
      if (!current || current.is_root || !current.assignable_permissions.includes(permissionCode)) {
        return current;
      }
      const hasPermission = current.custom_permissions.includes(permissionCode);
      return {
        ...current,
        custom_permissions: hasPermission
          ? current.custom_permissions.filter((code) => code !== permissionCode)
          : [...current.custom_permissions, permissionCode],
      };
    });
  }

  async function saveStaffPermissions() {
    if (!permissionStaff || !permissionEditor || permissionEditor.is_root) return;
    setIsPermissionSaving(true);
    try {
      await updateAdminStaffPermissions(permissionStaff.id, {
        permission_codes: permissionEditor.custom_permissions,
      });
      await reloadStaff();
      toast.success("Đã lưu phân quyền cho tài khoản.");
      closePermissionPanel();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được phân quyền.");
    } finally {
      setIsPermissionSaving(false);
    }
  }


  async function loadSupplierDirectory() {
    setIsSupplierLoading(true);
    setSupplierLoadError(null);
    try {
      const [supplierData, accountData] = await Promise.all([
        listSuppliers(),
        listSupplierAccounts(),
      ]);
      setSuppliers(supplierData);
      setSupplierAccounts(accountData);
      setSupplierAccountForm((current) =>
        current.supplierId || !supplierData[0]
          ? current
          : { ...current, supplierId: supplierData[0].id },
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Không tải được tài khoản NCC.";
      setSupplierLoadError(message);
    } finally {
      setIsSupplierLoading(false);
    }
  }

  const filteredSupplierAccounts = useMemo(() => {
    const keyword = supplierSearch.trim().toLowerCase();
    if (!keyword) {
      return supplierAccounts;
    }
    return supplierAccounts.filter((account) =>
      [
        account.supplier_name,
        account.email,
        account.full_name,
        supplierRoleLabel(account.role),
        account.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword),
    );
  }, [supplierAccounts, supplierSearch]);

  const activeSupplierAccountCount = supplierAccounts.filter(
    (account) => account.status === "active",
  ).length;

  async function handleCreateSupplierAccount(event: React.FormEvent) {
    event.preventDefault();
    if (supplierAccountFormError) {
      toast.error(supplierAccountFormError);
      return;
    }
    setIsSavingSupplierAccount(true);
    try {
      const accountEmail =
        supplierAccountForm.email.trim() ||
        (supplierAccountFormMode === "new"
          ? supplierProfileForm.email.trim()
          : "");

      if (supplierAccountFormMode === "new") {
        await createSupplier({
          name: supplierProfileForm.name.trim(),
          code: supplierProfileForm.code.trim() || null,
          contact_name: supplierProfileForm.contactName.trim() || null,
          phone: supplierProfileForm.phone.trim() || null,
          email: supplierProfileForm.email.trim() || null,
          tax_code: supplierProfileForm.taxCode.trim() || null,
          payment_terms: supplierProfileForm.paymentTerms.trim() || null,
          notes: supplierProfileForm.notes.trim() || null,
          status: "active",
          portal_account: {
            enabled: true,
            email: accountEmail,
            full_name: supplierAccountForm.fullName.trim(),
            password: supplierAccountForm.password,
            role: supplierAccountForm.role,
          },
        });
        setSupplierProfileForm(emptySupplierProfileForm);
        setSupplierAccountForm(emptySupplierAccountForm);
        await loadSupplierDirectory();
        toast.success("Đã tạo NCC và cấp tài khoản đăng nhập.");
      } else {
        const created = await createSupplierAccount({
          supplier_id: supplierAccountForm.supplierId,
          email: accountEmail,
          full_name: supplierAccountForm.fullName.trim(),
          password: supplierAccountForm.password,
          role: supplierAccountForm.role,
        });
        setSupplierAccounts((current) => [
          created,
          ...current.filter((account) => account.id !== created.id),
        ]);
        setSupplierAccountForm({
          ...emptySupplierAccountForm,
          supplierId: supplierAccountForm.supplierId,
        });
        toast.success("Đã tạo tài khoản NCC.");
      }
      setIsSupplierFormOpen(false);
    } finally {
      setIsSavingSupplierAccount(false);
    }
  }

  async function handleSupplierAccountStatus(
    account: SupplierAccountDto,
    status: "active" | "paused",
  ) {
    setPendingSupplierAccountId(account.id);
    try {
      const updated = await updateSupplierAccount(account.id, { status });
      setSupplierAccounts((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success(
        status === "active" ? "Đã mở lại tài khoản." : "Đã khóa tài khoản.",
      );
    } finally {
      setPendingSupplierAccountId(null);
    }
  }

  async function handleResetSupplierPassword(account: SupplierAccountDto) {
    const nextPassword = window.prompt(
      `Mật khẩu mới cho ${account.email}`,
      "",
    );
    if (nextPassword === null) {
      return;
    }
    if (nextPassword.trim().length < 8) {
      toast.error("Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }
    setPendingSupplierAccountId(account.id);
    try {
      const updated = await updateSupplierAccount(account.id, {
        password: nextPassword.trim(),
      });
      setSupplierAccounts((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success("Đã đổi mật khẩu NCC.");
    } finally {
      setPendingSupplierAccountId(null);
    }
  }

  function handleSupplierSelect(supplierId: string) {
    const supplier = suppliers.find((item) => item.id === supplierId);
    setSupplierAccountForm((current) => ({
      ...current,
      supplierId,
      email: current.email || supplier?.email || "",
      fullName:
        current.fullName || supplier?.contact_name || supplier?.name || "",
    }));
  }

  const supplierAccountFormError = (() => {
    if (supplierAccountFormMode === "new" && !supplierProfileForm.name.trim()) {
      return "Nhập tên nhà cung cấp trước khi lưu.";
    }
    if (
      supplierAccountFormMode === "existing" &&
      !supplierAccountForm.supplierId
    ) {
      return "Chọn nhà cung cấp có sẵn trước khi cấp tài khoản.";
    }
    if (
      !supplierAccountForm.email.trim() &&
      !(supplierAccountFormMode === "new" && supplierProfileForm.email.trim())
    ) {
      return "Nhập email đăng nhập cho NCC.";
    }
    if (!supplierAccountForm.fullName.trim()) {
      return "Nhập người phụ trách nhận tài khoản.";
    }
    if (supplierAccountForm.password.trim().length < 8) {
      return "Mật khẩu phải có ít nhất 8 ký tự.";
    }
    return null;
  })();

  const canCreateSupplierAccount = !supplierAccountFormError;
  const permissionGroups = useMemo(() => {
    const groups = new Map<string, AdminStaffPermissionsDto["permission_catalog"]>();
    const assignablePermissions = new Set(permissionEditor?.assignable_permissions ?? []);
    for (const permission of permissionEditor?.permission_catalog ?? []) {
      if (!assignablePermissions.has(permission.code)) {
        continue;
      }
      const group = groups.get(permission.group) ?? [];
      group.push(permission);
      groups.set(permission.group, group);
    }
    return Array.from(groups.entries());
  }, [permissionEditor]);

  return (
    <PageShell
      title="Nhân sự và phân quyền"
      actions={
        activeTab === "internal" ? (
          <>
            {canManageStaff ? (
              <ActionButton tone="primary" onClick={openNewStaffForm}>
                <Plus className="h-4 w-4" />
                Thêm nhân viên
              </ActionButton>
            ) : null}
          </>
        ) : (
          <>
            <ActionButton onClick={() => void loadSupplierDirectory()}>
              <RefreshCw className="h-4 w-4" />
              Tải lại
            </ActionButton>
            <ActionButton
              tone="primary"
              onClick={() => setIsSupplierFormOpen((value) => !value)}
            >
              <Plus className="h-4 w-4" />
              Tạo NCC / tài khoản
            </ActionButton>
          </>
        )
      }
    >
      {activeTab === "internal" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricSparklineCard
              label="Tổng nhân sự"
              value={String(internalStaff.length)}
              trend={`${internalStaff.length} tài khoản`}
              isUp={true}
              subtext="Nhân sự nội bộ"
              palette={KPI_PALETTES.primary}
            />
            <MetricSparklineCard
              label="Đang hoạt động"
              value={String(activeInternalStaffCount)}
              trend={`${activeInternalStaffCount} trực tuyến`}
              isUp={true}
              subtext="Đang được cấp quyền"
              palette={KPI_PALETTES.success}
            />
            <MetricSparklineCard
              label="Vô hiệu hóa"
              value={String(disabledInternalStaffCount)}
              trend={disabledInternalStaffCount > 0 ? "Đã khóa" : "0 tài khoản"}
              isUp={disabledInternalStaffCount === 0}
              subtext="Ngừng truy cập"
              palette={KPI_PALETTES.danger}
            />
          </div>
          <Card>
          <SearchFilterBar
            placeholder="Tìm theo tên, email, vai trò hoặc tag..."
            searchValue={staffSearch}
            onSearchChange={setStaffSearch}
          >
            <SelectInput
              className="min-w-44"
              value={staffStatusFilter}
              onChange={(event) => setStaffStatusFilter(event.target.value)}
              aria-label="Lọc trạng thái nhân sự"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="paused">Tạm khóa</option>
              <option value="disabled">Vô hiệu hóa</option>
            </SelectInput>
          </SearchFilterBar>
          <SimpleTable
            headers={[
              "Tên",
              "Email",
              "Vai trò",
              "Tag",
              "Hoạt động gần nhất",
              "Trạng thái",
              "Thao tác",
            ]}
          >
            {paginatedInternalStaff.map((staff) => (
              <tr key={staff.id} className="hover:bg-surface-container-low">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-high font-bold text-primary">
                      {staff.full_name.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <p className="font-semibold">{staff.full_name}</p>
                      {staff.is_root ? (
                        <p className="mt-0.5 text-xs font-medium text-on-surface-variant">
                          Tài khoản gốc
                        </p>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className="px-5 py-4 font-medium text-on-surface-variant">
                  {staff.email}
                </td>
                <td className="px-5 py-4">
                  <p className="font-semibold">{staff.role_label}</p>
                </td>
                <td className="px-5 py-4">
                  <span className="inline-flex items-center rounded-[6px] bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {staffPermissionTag(staff)}
                  </span>
                </td>
                <td className="px-5 py-4 font-medium text-on-surface-variant">
                  {formatStaffActivityDate(staff.last_activity_at)}
                </td>
                <td className="px-5 py-4">
                  {(() => {
                    const activity = staffActivityMeta(staff);
                    return (
                  <span
                    className={cn(
                      "badge",
                      activity.className,
                    )}
                  >
                    {activity.label}
                  </span>
                    );
                  })()}
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-1">
                    {canManageStaffPermissions ? (
                      <IconButton
                        label="Phân quyền tài khoản"
                        variant="ghost"
                        disabled={staff.is_root}
                        onClick={() => void openPermissionPanel(staff)}
                      >
                        <ShieldCheck className="h-4 w-4" />
                      </IconButton>
                    ) : null}
                    {canManageStaff ? (
                      <>
                        <IconButton
                          label="Sửa vai trò"
                          variant="ghost"
                          disabled={staff.is_root}
                          onClick={() => openEditStaffForm(staff)}
                        >
                          <Pencil className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          label="Xóa tài khoản"
                          variant="ghost"
                          tone="danger"
                          disabled={staff.is_root || pendingStaffId === staff.id}
                          onClick={() => setDeletingStaff(staff)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {!filteredInternalStaff.length && (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center font-semibold text-outline">
                  Không có nhân sự phù hợp.
                </td>
              </tr>
            )}
          </SimpleTable>
          <Pagination page={staffPage} totalPages={staffTotalPages} onPageChange={setStaffPage} />
        </Card>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricSparklineCard
              label="Tài khoản NCC"
              value={String(supplierAccounts.length)}
              trend={`${supplierAccounts.length} tài khoản`}
              isUp={true}
              subtext="Cổng nhà cung cấp"
              palette={KPI_PALETTES.primary}
            />
            <MetricSparklineCard
              label="Đang hoạt động"
              value={String(activeSupplierAccountCount)}
              trend={`${activeSupplierAccountCount} hoạt động`}
              isUp={true}
              subtext="Đang kết nối"
              palette={KPI_PALETTES.success}
            />
            <MetricSparklineCard
              label="Nhà cung cấp"
              value={String(suppliers.length)}
              trend={`${suppliers.length} đối tác`}
              isUp={true}
              subtext="Danh mục NCC"
              palette={KPI_PALETTES.info}
            />
          </div>

          {isSupplierFormOpen && (
            <Card className="p-5">
              <div className="mb-4 inline-flex rounded-lg border border-outline-variant bg-surface-container-lowest p-1">
                {[
                  ["new", "Tạo NCC mới + account"],
                  ["existing", "Cấp account NCC có sẵn"],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      setSupplierAccountFormMode(
                        mode as SupplierAccountFormMode,
                      )
                    }
                    className={cn(
                      "h-9 rounded-md px-3 text-sm font-extrabold transition-colors",
                      supplierAccountFormMode === mode
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-variant hover:bg-surface-container-low",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form
                className="grid gap-4 lg:grid-cols-5"
                onSubmit={handleCreateSupplierAccount}
              >
                {supplierAccountFormMode === "new" ? (
                  <>
                    <label className="block lg:col-span-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Tên nhà cung cấp
                      </span>
                      <input
                        value={supplierProfileForm.name}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                        placeholder="VD: FreshFarm"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Mã NCC
                      </span>
                      <input
                        value={supplierProfileForm.code}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            code: event.target.value,
                          }))
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                        placeholder="VD: NCC001"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Email NCC
                      </span>
                      <input
                        type="email"
                        value={supplierProfileForm.email}
                        onChange={(event) => {
                          const nextEmail = event.target.value;
                          setSupplierProfileForm((current) => ({
                            ...current,
                            email: nextEmail,
                          }));
                          setSupplierAccountForm((current) => ({
                            ...current,
                            email: current.email || nextEmail,
                          }));
                        }}
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                        placeholder="freshfarm@noirise.local"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Số điện thoại
                      </span>
                      <input
                        value={supplierProfileForm.phone}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            phone: event.target.value,
                          }))
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                        placeholder="090..."
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Người liên hệ
                      </span>
                      <input
                        value={supplierProfileForm.contactName}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            contactName: event.target.value,
                          }))
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                        placeholder="Tên người phụ trách NCC"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Mã số thuế
                      </span>
                      <input
                        value={supplierProfileForm.taxCode}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            taxCode: event.target.value,
                          }))
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                        placeholder="VD: 0314567890"
                      />
                    </label>
                    <label className="block lg:col-span-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Điều khoản thanh toán
                      </span>
                      <input
                        value={supplierProfileForm.paymentTerms}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            paymentTerms: event.target.value,
                          }))
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                      />
                    </label>
                    <label className="block lg:col-span-5">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                        Ghi chú giao hàng
                      </span>
                      <textarea
                        value={supplierProfileForm.notes}
                        onChange={(event) =>
                          setSupplierProfileForm((current) => ({
                            ...current,
                            notes: event.target.value,
                          }))
                        }
                        className="mt-2 min-h-20 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-semibold text-on-surface"
                        placeholder="VD: Giao trước 09:00, yêu cầu chứng nhận..."
                      />
                    </label>
                  </>
                ) : (
                  <label className="block lg:col-span-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                      Nhà cung cấp
                    </span>
                    <SelectInput
                      value={supplierAccountForm.supplierId}
                      onChange={(event) =>
                        handleSupplierSelect(event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                    >
                      {!suppliers.length && (
                        <option value="">Chưa có NCC</option>
                      )}
                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </option>
                      ))}
                    </SelectInput>
                  </label>
                )}
                <label className="block lg:col-span-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                    Email đăng nhập
                  </span>
                  <input
                    type="email"
                    value={supplierAccountForm.email}
                    onChange={(event) =>
                      setSupplierAccountForm((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                    placeholder="supplier@noirise.local"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                    Vai trò
                  </span>
                  <SelectInput
                    value={supplierAccountForm.role}
                    onChange={(event) =>
                      setSupplierAccountForm((current) => ({
                        ...current,
                        role: event.target.value,
                      }))
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                  >
                    {supplierAccountRoles.map((role) => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </SelectInput>
                </label>
                <label className="block lg:col-span-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                    Người phụ trách
                  </span>
                  <input
                    value={supplierAccountForm.fullName}
                    onChange={(event) =>
                      setSupplierAccountForm((current) => ({
                        ...current,
                        fullName: event.target.value,
                      }))
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                    placeholder="Tên người nhận tài khoản"
                  />
                </label>
                <label className="block lg:col-span-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                    Mật khẩu
                  </span>
                  <input
                    type="text"
                    value={supplierAccountForm.password}
                    onChange={(event) =>
                      setSupplierAccountForm((current) => ({
                        ...current,
                        password: event.target.value,
                      }))
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
                  />
                </label>
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    disabled={
                      !canCreateSupplierAccount || isSavingSupplierAccount
                    }
                    title={supplierAccountFormError ?? undefined}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-extrabold text-on-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    Tạo
                  </button>
                </div>
              </form>
              {supplierAccountFormError && (
                <p className="mt-3 text-sm font-semibold text-amber-700">
                  {supplierAccountFormError}
                </p>
              )}
              {supplierAccountFormMode === "existing" && !suppliers.length && (
                <p className="mt-3 text-sm font-semibold text-amber-700">
                  Chưa có NCC có sẵn. Chuyển sang "Tạo NCC mới + account" để tạo
                  ngay trong Admin.
                </p>
              )}
            </Card>
          )}

          <Card>
            <SearchFilterBar
              placeholder="Tìm NCC, email, người phụ trách..."
              searchValue={supplierSearch}
              onSearchChange={setSupplierSearch}
            >
              <FilterButton label="Vai trò" />
              <FilterButton label="Trạng thái" />
            </SearchFilterBar>
            {supplierLoadError && (
              <div className="mx-5 mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                {supplierLoadError}
              </div>
            )}
            <SimpleTable
              headers={[
                "Nhà cung cấp",
                "Email",
                "Người phụ trách",
                "Vai trò",
                "Trạng thái",
                "Ngày tạo",
                "Thao tác",
              ]}
            >
              {isSupplierLoading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center font-bold text-outline"
                  >
                    Đang tải...
                  </td>
                </tr>
              ) : filteredSupplierAccounts.length ? (
                filteredSupplierAccounts.map((account) => (
                  <tr
                    key={account.id}
                    className="hover:bg-surface-container-low"
                  >
                    <td className="px-5 py-4 font-extrabold">
                      {account.supplier_name}
                    </td>
                    <td className="px-5 py-4 font-semibold text-on-surface-variant">
                      {account.email}
                    </td>
                    <td className="px-5 py-4 font-semibold">
                      {account.full_name}
                    </td>
                    <td className="px-5 py-4 font-semibold">
                      {supplierRoleLabel(account.role)}
                    </td>
                    <td className="px-5 py-4">
                      {supplierAccountStatusBadge(account.status)}
                    </td>
                    <td className="px-5 py-4 font-semibold text-on-surface-variant">
                      {formatSupplierAccountDate(account.created_at)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={pendingSupplierAccountId === account.id}
                          onClick={() =>
                            void handleSupplierAccountStatus(
                              account,
                              account.status === "active" ? "paused" : "active",
                            )
                          }
                          className="text-sm font-extrabold text-primary disabled:opacity-50"
                        >
                          {account.status === "active" ? "Khóa" : "Mở lại"}
                        </button>
                        <button
                          type="button"
                          disabled={pendingSupplierAccountId === account.id}
                          onClick={() =>
                            void handleResetSupplierPassword(account)
                          }
                          className="text-sm font-extrabold text-on-surface-variant disabled:opacity-50"
                        >
                          Reset mật khẩu
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center font-bold text-outline"
                  >
                    Chưa có tài khoản NCC.
                  </td>
                </tr>
              )}
            </SimpleTable>
          </Card>
        </>
      )}
      <Modal
        open={isStaffFormOpen}
        title={editingStaff ? "Chỉnh sửa nhân sự" : "Tạo tài khoản nhân viên"}
        onClose={() => setIsStaffFormOpen(false)}
        onSubmit={handleStaffSubmit}
        closeDisabled={isSavingStaff}
        footer={
          <>
            <ActionButton onClick={() => setIsStaffFormOpen(false)}>
              Hủy
            </ActionButton>
            <ActionButton type="submit" tone="primary" disabled={isSavingStaff}>
              <Check className="h-4 w-4" />
              {isSavingStaff ? "Đang lưu..." : "Lưu tài khoản"}
            </ActionButton>
          </>
        }
      >
        <FormGrid>
          <Field label="Họ và tên">
            <TextInput
              value={staffForm.full_name}
              onChange={(event) =>
                setStaffForm((current) => ({
                  ...current,
                  full_name: event.target.value,
                }))
              }
              placeholder="Ví dụ: Nguyễn Văn An"
              required
            />
          </Field>
          <Field label="Email đăng nhập" hint="Dùng email riêng của nhân viên.">
            <TextInput
              type="email"
              value={staffForm.email}
              onChange={(event) =>
                setStaffForm((current) => ({
                  ...current,
                  email: event.target.value,
                }))
              }
              disabled={Boolean(editingStaff)}
              placeholder="nhanvien@nhahang.vn"
              required
            />
          </Field>
          <Field
            label={editingStaff ? "Mật khẩu mới (không bắt buộc)" : "Mật khẩu ban đầu"}
            hint="Để trống khi không muốn đổi mật khẩu. Tối thiểu 8 ký tự nếu nhập."
          >
              <TextInput
                type="text"
                value={staffForm.password}
                onChange={(event) =>
                  setStaffForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                required={!editingStaff}
              />
          </Field>
          <Field label="Vai trò">
            <SelectInput
              value={staffForm.role}
              onChange={(event) =>
                setStaffForm((current) => ({
                  ...current,
                  role: event.target.value,
                }))
              }
            >
              {staffRoles.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </SelectInput>
          </Field>
        </FormGrid>
      </Modal>
      <SideDrawer
        open={Boolean(permissionStaff)}
        title="Phân quyền nhân sự"
        onClose={closePermissionPanel}
        closeDisabled={isPermissionSaving}
        width="md"
        footer={
          permissionEditor && !permissionEditor.is_root ? (
            <>
              <ActionButton onClick={closePermissionPanel} disabled={isPermissionSaving}>
                Hủy
              </ActionButton>
              <ActionButton
                tone="primary"
                onClick={() => void saveStaffPermissions()}
                disabled={isPermissionSaving || isPermissionLoading}
              >
                <Check className="h-4 w-4" />
                {isPermissionSaving ? "Đang lưu..." : "Lưu phân quyền"}
              </ActionButton>
            </>
          ) : null
        }
      >
        {isPermissionLoading || !permissionEditor ? (
          <div className="flex min-h-32 items-center justify-center text-sm font-medium text-on-surface-variant">
            Đang tải phân quyền...
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                Tên nhân sự
              </label>
              <div className="flex min-h-12 items-center justify-between rounded-lg border border-outline-variant bg-surface-container-low px-4">
                <span className="font-semibold text-on-surface">{permissionEditor.full_name}</span>
                <LockKeyhole className="h-4 w-4 text-on-surface-variant" aria-hidden="true" />
              </div>
            </div>
            {permissionGroups.map(([group, permissions]) => (
              <section key={group}>
                <h3 className="mb-2 text-sm font-bold text-on-surface">{group}</h3>
                <div className="overflow-hidden rounded-lg border border-outline-variant">
                  {permissions.map((permission) => {
                    const isRolePermission = permissionEditor.role_permissions.includes(permission.code);
                    const isAssignable = permissionEditor.assignable_permissions.includes(permission.code);
                    const isChecked = isRolePermission || permissionEditor.custom_permissions.includes(permission.code);
                    return (
                      <label
                        key={permission.code}
                        className={cn(
                          "flex items-start gap-3 border-b border-outline-variant px-4 py-3 last:border-b-0",
                          !isRolePermission && isAssignable && "cursor-pointer hover:bg-surface-container-low",
                          !isAssignable && !isRolePermission && "opacity-50",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-primary"
                          checked={isChecked}
                          disabled={isRolePermission || !isAssignable || permissionEditor.is_root}
                          onChange={() => toggleStaffPermission(permission.code)}
                        />
                        <span>
                          <span className="block text-sm font-semibold text-on-surface">{permission.label}</span>
                        </span>
                        {isRolePermission ? (
                          <span className="ml-auto rounded-full bg-surface-container-high px-2 py-1 text-[11px] font-semibold text-on-surface-variant">
                            Theo vai trò
                          </span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </SideDrawer>
      <Modal
        open={Boolean(deletingStaff)}
        title="Xóa tài khoản nhân viên"
        onClose={() => setDeletingStaff(null)}
        closeDisabled={Boolean(pendingStaffId)}
        footer={
          <>
            <ActionButton onClick={() => setDeletingStaff(null)} disabled={Boolean(pendingStaffId)}>
              Hủy
            </ActionButton>
            <ActionButton
              tone="danger"
              disabled={Boolean(pendingStaffId)}
              onClick={() => deletingStaff && void handleStaffDelete(deletingStaff)}
            >
              <Trash2 className="h-4 w-4" />
              {pendingStaffId ? "Đang xóa..." : "Xóa tài khoản"}
            </ActionButton>
          </>
        }
      >
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-red-900">
          <p className="font-semibold">Bạn có chắc muốn xóa tài khoản này?</p>
          {deletingStaff ? (
            <div className="mt-3">
              <p className="font-bold">{deletingStaff.full_name}</p>
              <p className="mt-1 text-sm font-medium text-red-700">{deletingStaff.email}</p>
            </div>
          ) : null}
        </div>
      </Modal>
    </PageShell>
  );
}

export function SettingsPage() {
  const { data: branch, reload } = useApiData(
    getAdminBranchSettings,
    null as AdminBranchSettingsDto | null,
  );
  const [form, setForm] = useState({
    name: "",
    currency: "VND",
    timezone: "Asia/Bangkok",
    target_food_cost_percent: "30",
  });
  const [loadedBranchId, setLoadedBranchId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!branch || branch.id === loadedBranchId) return;
    setForm({
      name: branch.name,
      currency: branch.currency,
      timezone: branch.timezone,
      target_food_cost_percent: String(branch.target_food_cost_percent ?? 30),
    });
    setLoadedBranchId(branch.id);
  }, [branch, loadedBranchId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#food-cost-target") return;
    const input = document.getElementById("food-cost-target");
    if (input instanceof HTMLInputElement) {
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      input.focus();
      input.select();
    }
  }, [loadedBranchId]);

  async function handleSaveSettings(event: React.FormEvent) {
    event.preventDefault();
    const targetValue = Number(form.target_food_cost_percent);
    if (!Number.isFinite(targetValue) || targetValue < 1 || targetValue > 100) {
      toast.error("Mục tiêu Food Cost mặc định phải nằm trong khoảng 1% - 100%.");
      return;
    }
    setIsSaving(true);
    try {
      await updateAdminBranchSettings({
        name: form.name,
        currency: form.currency,
        timezone: form.timezone,
        target_food_cost_percent: targetValue,
      });
      await reload();
      toast.success("Đã cập nhật cấu hình chi nhánh.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <PageShell title="Cài đặt Noirise">
      <form onSubmit={handleSaveSettings}>
        <Card className="max-w-3xl p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-fixed text-on-primary-fixed">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-on-surface">Hồ sơ nhà hàng</h2>
              <p className="text-sm font-medium text-on-surface-variant">
                {branch ? branch.code : "Đang tải dữ liệu chi nhánh..."}
              </p>
            </div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-sm font-bold text-on-surface">
                Tên chi nhánh
              </span>
              <input
                required
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
              />
            </label>
            <label className="block">
              <span className="text-sm font-bold text-on-surface">Tiền tệ</span>
              <input
                required
                value={form.currency}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    currency: event.target.value,
                  }))
                }
                className="mt-2 h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold uppercase text-on-surface"
              />
            </label>
            <label className="block">
              <span className="text-sm font-bold text-on-surface">Múi giờ</span>
              <input
                required
                value={form.timezone}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    timezone: event.target.value,
                  }))
                }
                className="mt-2 h-11 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface"
              />
            </label>
            <label className="block">
              <span className="text-sm font-bold text-on-surface">
                Mục tiêu Food Cost mặc định (%)
              </span>
              <input
                id="food-cost-target"
                required
                type="number"
                min={1}
                max={100}
                step="0.5"
                value={form.target_food_cost_percent}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    target_food_cost_percent: event.target.value,
                  }))
                }
                className="mt-2 h-11 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
          </div>
          <div className="mt-5 flex justify-end">
            <ActionButton type="submit" tone="primary" disabled={isSaving || !branch}>
              <Check className="h-4 w-4" />
              {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
            </ActionButton>
          </div>
        </Card>
      </form>
    </PageShell>
  );
}
