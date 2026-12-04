import {
  createContext,
  useEffect,
  useContext,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import {
  ActionButton,
  AccountMenu,
  DataTableFrame,
  Field,
  FilterMenu,
  IconButton,
  ListToolbar,
  LoginShell,
  Modal,
  PageShell,
  Panel,
  PanelHeader,
  SelectInput,
  StatusBadge,
  Switch,
  TextAreaInput,
  TextInput,
  Toast,
} from "@kitchenflow/ui";
import { Pagination } from "@/src/components/ui/app-pagination";
import {
  DateRangePicker,
  type DateRangeValue,
} from "@/src/components/ui/date-range-picker";
import {
  AlignLeft,
  AlertTriangle,
  ArrowLeft,
  ArrowDownUp,
  Bell,
  Boxes,
  Building2,
  Calculator,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileBarChart,
  FileX2,
  Filter,
  History,
  ListChecks,
  LayoutGrid,
  MapPin,
  Menu,
  Moon,
  MoreHorizontal,
  Eye,
  EyeOff,
  PackageCheck,
  PackageOpen,
  PackagePlus,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sun,
  Target,
  TrendingDown,
  TrendingUp,
  Trash2,
  Truck,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  authApi,
  createIngredient,
  createIngredientCategory,
  createWarehouse,
  generateIngredientSku,
  createPurchaseOrder,
  createStockCountSession,
  createStockDocument,
  createWasteRecord,
  deleteStockCountSession,
  deleteWarehouse,
  listIngredients,
  listIngredientCategories,
  listIngredientLots,
  listInventoryMovements,
  type IngredientLotDto,
  listPurchaseOrders,
  listStockCounts,
  listStockDocuments,
  listUnits,
  listWarehouses,
  listWasteRecords,
  postStockCountSession,
  postStockDocument,
  reverseStockDocument,
  deleteIngredientCategory,
  receivePurchaseOrder,
  updateStockCountLine,
  updateIngredientCategory,
  updateIngredient,
  updateStockDocumentDraft,
  deleteStockDocumentDraft,
  reopenStockDocumentDraft,
  subscribeToUnauthorized,
  type AuthUser,
  type AuthSessionResponse,
  type IngredientDto,
  type IngredientCategoryDto,
  InventoryApiError,
  type InventoryMovementDto,
  type PurchaseOrderDto as SupplierOrderDto,
  type StockCountSessionDto,
  type StockDocumentDto,
  type StockDocumentType,
  type UnitDto,
  type WarehouseDto,
  type WasteRecordDto,
  updateWarehouse,
  deleteIngredient,
} from "./lib/api";

type SectionId =
  | "inventory-dashboard"
  | "ingredients"
  | "stock-receipts"
  | "stock-issues"
  | "warehouses"
  | "stock-count"
  | "stock-ledger";

type InventoryDashboardRange = "7d" | "30d" | "1y";

const inventoryDashboardRangeMeta: Record<
  InventoryDashboardRange,
  { bucket: "day" | "month"; count: number; label: string; shortLabel: string }
> = {
  "7d": { bucket: "day", count: 7, label: "7 ngày qua", shortLabel: "7 ngày" },
  "30d": {
    bucket: "day",
    count: 30,
    label: "30 ngày qua",
    shortLabel: "30 ngày",
  },
  "1y": { bucket: "month", count: 12, label: "1 năm qua", shortLabel: "1 năm" },
};

type StockStatus = "healthy" | "low" | "out" | "overstock";

interface Ingredient {
  id: string;
  name: string;
  sku: string;
  category: string;
  currentStock: number;
  availableStock: number;
  minStock: number;
  maxStock: number | null;
  unit: string;
  unitId: string;
  purchaseUnit: string;
  purchaseUnitId: string | null;
  recipeUnit: string;
  recipeUnitId: string | null;
  conversion: string;
  packToBaseFactor: number;
  packageLabel?: string | null;
  purchaseCurrentStock: number;
  purchaseUnitCost: number;
  purchaseLastCost: number;
  purchaseConversions: Array<{
    id: string;
    unitId: string;
    unit: string;
    factor: number;
    label: string;
  }>;
  supplierProducts: Array<{
    id: string;
    supplierId: string | null;
    supplierName: string;
    supplierSku: string | null;
    purchaseUnitId: string;
    purchaseUnit: string;
    innerUnitId: string | null;
    innerUnit: string | null;
    unitsPerPurchase: number;
    baseQuantityPerInner: number;
    factor: number;
    label: string;
    lastPurchasePrice: number | null;
    isPreferred: boolean;
  }>;
  unitCost: number;
  lastPurchaseCost: number;
  previousPurchaseCost: number | null;
  latestPurchaseChangePercent: number | null;
  supplier: string;
  supplierCount: number;
  location: string;
}

interface CreateIngredientPayload {
  name: string;
  sku?: string | null;
  category: string;
  unitId: string;
  openingQty: number;
  minStock: number;
  unitCost: number | null;
}

function isStockBaseUnit(unit: UnitDto) {
  return unit.dimension !== "pack";
}

interface MovementDocument {
  id: string;
  type: StockDocumentType;
  partner: string;
  createdAt: string;
  createdAtIso: string;
  lineCount: number;
  totalQty: string;
  totalValue: number;
  createdBy: string;
  status: string;
}

interface PurchaseOrderLine {
  ingredientId: string;
  ingredient: string;
  orderedQty: number;
  receivedQty: number;
  unit: string;
  baseQty?: number;
  baseUnit?: string;
  conversionFactor?: number;
  packageLabel?: string | null;
  unitCost: number;
  quality: string;
  note?: string;
}

interface PurchaseOrder {
  id: string;
  documentId: string;
  supplier: string;
  expectedDate: string;
  expectedTime: string;
  warehouse: string;
  statusCode: string;
  status: string;
  invoiceNo: string;
  deliveryPerson: string;
  receiver: string;
  lines: PurchaseOrderLine[];
}

interface IssueRequestLine {
  ingredient: string;
  requestedQty: number;
  approvedQty: number;
  unit: string;
  availableStock: number;
}

interface IssueRequest {
  id: string;
  documentId: string;
  statusCode: string;
  issueScope: "internal" | "external";
  recipient: string;
  recipientName: string;
  recipientPhone: string;
  destinationAddress: string;
  deliveryAt: string;
  requestedAt: string;
  requester: string;
  status: string;
  reason: string;
  warehouse: string;
  priority: string;
  lines: IssueRequestLine[];
}

interface QuickStockDocumentLineDraft {
  ingredientId: string | null;
  ingredientName?: string | null;
  categoryName?: string | null;
  quantity: number;
  sourceUnitId?: string | null;
  baseUnitId?: string | null;
  supplierIngredientId?: string | null;
  sourceQuantity?: number | null;
  conversionFactor?: number;
  packageInnerUnitId?: string | null;
  packageUnitsPerPurchase?: number | null;
  packageBaseQuantityPerInner?: number | null;
  packageLabel?: string | null;
  unitCost: number | null;
  note?: string | null;
}

interface QuickStockDocumentDraft {
  documentType: StockDocumentType;
  issueScope?: "internal" | "external" | null;
  partnerName: string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  destinationAddress?: string | null;
  deliveryAt?: string | null;
  warehouseId: string;
  occurredAt: string;
  referenceNo: string | null;
  reasonCode: string;
  reason: string;
  note?: string | null;
  createdBy: string;
  postedBy: string;
  lines: QuickStockDocumentLineDraft[];
}

type IssueCreationType = "internal" | "external";

interface QuickStockFormState {
  partnerName: string;
  recipientName: string;
  recipientPhone: string;
  destinationAddress: string;
  deliveryDate: string;
  deliveryTime: string;
  warehouseId: string;
  occurredDate: string;
  occurredTime: string;
  referenceNo: string;
  reasonCode: string;
  reason: string;
  note: string;
  createdBy: string;
  postedBy: string;
}

interface QuickStockLineFormState {
  key: string;
  ingredientId: string | null;
  ingredientName: string;
  categoryName: string;
  baseUnitId: string;
  supplierIngredientId: string | null;
  quantity: string;
  unitId: string;
  unitCost: string;
  packageInnerUnitId: string;
  packageUnitsPerPurchase: string;
  packageBaseQuantityPerInner: string;
  packageLabel: string;
}

function createQuickStockFormState(
  mode: "receipt" | "issue",
  issueType: IssueCreationType,
  operatorName: string,
  warehouseId: string,
): QuickStockFormState {
  const now = new Date();
  return {
    partnerName: "",
    recipientName: "",
    recipientPhone: "",
    destinationAddress: "",
    deliveryDate: dateInputValue(now),
    deliveryTime: timeInputValue(now),
    warehouseId,
    occurredDate: dateInputValue(now),
    occurredTime: timeInputValue(now),
    referenceNo: "",
    reasonCode:
      mode === "receipt"
        ? "purchase_receipt"
        : issueType === "external"
          ? "external_dispatch"
          : "kitchen_issue",
    reason: "",
    note: "",
    createdBy: operatorName,
    postedBy: operatorName,
  };
}

type StockCountLineStatus = "done" | "pending" | "variance";

interface StockCountLine {
  id: string;
  ingredientId: string;
  expectedQty: number;
  actualQty: number | null;
  location: string;
  note: string;
  status: StockCountLineStatus;
}

interface StockCountSession {
  id: string;
  sessionId: string;
  warehouse: string;
  date: string;
  area: string;
  assignee: string;
  status: string;
  countedItems: number;
  totalItems: number;
  varianceValue: number;
  method: string;
  lines: StockCountLine[];
}

interface Supplier {
  id: string;
  name: string;
  code?: string;
  phone: string;
  email: string;
  contactPerson?: string;
  category?: string;
  ingredientCount: number;
  recentValue: number;
  paymentTerms?: string;
  address?: string;
  taxCode?: string;
  notes?: string;
  status: string;
}

type CreateSupplierPayload = Omit<
  Supplier,
  "id" | "ingredientCount" | "recentValue"
>;

type WasteRecordSource = "direct" | "stock_count";
type WasteRecordFilter = "all" | WasteRecordSource;

interface WasteRecord {
  id: string;
  ingredient: string;
  warehouse: string;
  location: string;
  station: string;
  source: string;
  reason: string;
  quantity: string;
  value: number;
  createdAt: string;
  createdBy: string;
  stockEffect: string;
  linkedDoc: string;
  sourceType: WasteRecordSource;
}

interface WasteRecordDraft {
  ingredient: string;
  station: string;
  reason: string;
  quantity: string;
}

interface InventoryDataContextValue {
  ingredients: Ingredient[];
  catalogIngredients: Ingredient[];
  inventoryMovements: InventoryMovementDto[];
  issueRequests: IssueRequest[];
  movementDocuments: MovementDocument[];
  purchaseOrders: PurchaseOrder[];
  stockCountSessions: StockCountSession[];
  suppliers: Supplier[];
  units: UnitDto[];
  warehouses: WarehouseDto[];
  activeWarehouseId: string | null;
  wasteRecords: WasteRecord[];
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

const emptyInventoryData: InventoryDataContextValue = {
  ingredients: [],
  catalogIngredients: [],
  inventoryMovements: [],
  issueRequests: [],
  movementDocuments: [],
  purchaseOrders: [],
  stockCountSessions: [],
  suppliers: [],
  units: [],
  warehouses: [],
  activeWarehouseId: null,
  wasteRecords: [],
  isLoading: false,
  error: null,
  refresh: () => undefined,
};

const InventoryDataContext =
  createContext<InventoryDataContextValue>(emptyInventoryData);

function useInventoryData() {
  return useContext(InventoryDataContext);
}

function mapApiIngredient(item: IngredientDto): Ingredient {
  const unit = item.base_unit_symbol || item.unit_symbol || "unit";
  const packFactor = item.pack_to_base_factor ?? 1;
  const purchaseUnit = item.purchase_unit_symbol || unit;
  const hasPackaging = Boolean(
    packFactor > 1 &&
      item.purchase_unit_symbol &&
      item.purchase_unit_symbol !== unit,
  );

  const purchaseCurrentStock =
    item.purchase_current_stock != null
      ? item.purchase_current_stock
      : hasPackaging
        ? item.current_stock / packFactor
        : item.current_stock;

  const purchaseUnitCost =
    item.purchase_unit_cost != null
      ? item.purchase_unit_cost
      : hasPackaging
        ? (item.average_unit_cost ?? item.latest_unit_cost) * packFactor
        : item.average_unit_cost ?? item.latest_unit_cost;

  const purchaseLastCost =
    item.purchase_latest_cost != null
      ? item.purchase_latest_cost
      : item.supplier_products?.[0]?.last_purchase_price != null
        ? item.supplier_products[0].last_purchase_price
        : hasPackaging
          ? (item.latest_purchase_cost ?? item.latest_unit_cost) * packFactor
          : item.latest_purchase_cost ?? item.latest_unit_cost;

  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    category: item.category,
    currentStock: item.current_stock,
    availableStock: item.available_stock ?? item.current_stock,
    minStock: item.minimum_stock,
    maxStock: item.maximum_stock ?? null,
    unit,
    unitId: item.base_unit_id || item.unit_id,
    purchaseUnit,
    purchaseUnitId: item.purchase_unit_id ?? null,
    recipeUnit: item.recipe_unit_symbol || unit,
    recipeUnitId: item.recipe_unit_id ?? null,
    conversion:
      packFactor === 1
        ? `1 ${purchaseUnit} = 1 ${unit}`
        : `1 ${purchaseUnit} = ${formatNumber(packFactor)} ${unit}`,
    packToBaseFactor: packFactor,
    packageLabel:
      item.package_label || item.supplier_products?.[0]?.package_label || null,
    purchaseCurrentStock,
    purchaseUnitCost,
    purchaseLastCost,
    purchaseConversions: (item.purchase_conversions ?? []).map(
      (conversion) => ({
        id: conversion.id,
        unitId: conversion.unit_id,
        unit: conversion.unit_symbol,
        factor: conversion.factor,
        label: conversion.label,
      }),
    ),
    supplierProducts: (item.supplier_products ?? []).map((product) => ({
      id: product.id,
      supplierId: product.supplier_id ?? null,
      supplierName: product.supplier_name ?? "",
      supplierSku: product.supplier_sku ?? null,
      purchaseUnitId: product.purchase_unit_id,
      purchaseUnit: product.purchase_unit_symbol,
      innerUnitId: product.inner_unit_id ?? null,
      innerUnit: product.inner_unit_symbol ?? null,
      unitsPerPurchase: product.units_per_purchase ?? 1,
      baseQuantityPerInner: product.base_quantity_per_inner ?? 1,
      factor: product.pack_to_base_factor,
      label: product.package_label ?? "",
      lastPurchasePrice: product.last_purchase_price ?? null,
      isPreferred: product.is_preferred ?? false,
    })),
    unitCost: item.average_unit_cost ?? item.latest_unit_cost,
    lastPurchaseCost: item.latest_purchase_cost ?? item.latest_unit_cost,
    previousPurchaseCost: item.previous_purchase_cost ?? null,
    latestPurchaseChangePercent: item.latest_purchase_change_percent ?? null,
    supplier: item.supplier_name || "Chưa có NCC",
    supplierCount:
      item.supplier_count ??
      (item.supplier_products ? item.supplier_products.length : 0),
    location: item.warehouse_name || item.default_location_name || "Kho chính",
  };
}

function splitApiDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { date: value, time: "" };
  }
  return {
    date: new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date),
    time: new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date),
  };
}

function documentStatusLabel(status: string) {
  return movementStatusMeta(status).label;
}

function mapReceiptDocumentToPurchaseOrder(
  document: StockDocumentDto,
): PurchaseOrder {
  const created = splitApiDate(
    document.occurred_at || document.posted_at || document.created_at,
  );
  return {
    id: document.document_no,
    documentId: document.id,
    supplier: document.partner_name || document.reason || "Nguồn nhập",
    expectedDate: created.date,
    expectedTime: created.time,
    warehouse: document.warehouse_name || "Kho chính",
    statusCode: document.status,
    status: document.reversal_of_id
      ? "Hoàn tác phiếu nhập"
      : documentStatusLabel(document.status),
    invoiceNo: document.document_no,
    deliveryPerson: document.created_by || "",
    receiver: document.posted_by || "",
    lines: document.lines.map((line) => {
      const purchaseUnit = line.source_unit_symbol || line.unit_symbol;
      const purchaseQty =
        line.source_quantity != null ? line.source_quantity : line.quantity;
      const purchaseUnitCost =
        line.purchase_unit_cost != null
          ? line.purchase_unit_cost
          : line.conversion_factor && line.conversion_factor > 1
            ? line.unit_cost * line.conversion_factor
            : line.unit_cost;

      return {
        ingredientId: line.ingredient_id,
        ingredient: line.ingredient_name,
        orderedQty: purchaseQty,
        receivedQty: purchaseQty,
        unit: purchaseUnit,
        baseQty: line.quantity,
        baseUnit: line.unit_symbol,
        conversionFactor: line.conversion_factor ?? 1,
        packageLabel: line.package_label,
        unitCost: Math.round(purchaseUnitCost),
        quality: "Đạt",
        note: line.note || undefined,
      };
    }),
  };
}

function mapIssueDocumentToIssueRequest(
  document: StockDocumentDto,
  ingredients: Ingredient[],
): IssueRequest {
  const created = splitApiDate(
    document.occurred_at || document.posted_at || document.created_at,
  );
  return {
    id: document.document_no,
    documentId: document.id,
    statusCode: document.status,
    issueScope: document.issue_scope === "external" ? "external" : "internal",
    recipient:
      document.partner_name ||
      document.recipient_name ||
      document.reason ||
      "Bộ phận / đối tượng nhận",
    recipientName: document.recipient_name || "",
    recipientPhone: document.recipient_phone || "",
    destinationAddress: document.destination_address || "",
    deliveryAt: document.delivery_at || "",
    requestedAt: `${created.date} ${created.time}`.trim(),
    requester: document.created_by || "",
    status: document.reversal_of_id
      ? "Hoàn tác phiếu nhập"
      : documentStatusLabel(document.status),
    reason: document.reason || "Xuất kho",
    warehouse: document.warehouse_name || "Kho chính",
    priority: "Thường",
    lines: document.lines.map((line) => {
      const ingredient = ingredients.find(
        (item) => item.id === line.ingredient_id,
      );
      return {
        ingredient: line.ingredient_name,
        requestedQty: line.quantity,
        approvedQty: line.quantity,
        unit: line.unit_symbol,
        availableStock: ingredient?.currentStock ?? 0,
      };
    }),
  };
}

function mapApiStockCountSession(
  session: StockCountSessionDto,
): StockCountSession {
  const created = splitApiDate(session.created_at);
  return {
    id: session.session_no,
    sessionId: session.id,
    warehouse: session.warehouse_name || "Kho chính",
    date: created.date,
    area: session.area || "Tất cả khu",
    assignee: session.assignee || session.created_by || "Chưa phân công",
    status: session.status_label,
    countedItems: session.counted_items,
    totalItems: session.total_items,
    varianceValue: session.variance_value,
    method: session.method || "Theo kệ + quét mã",
    lines: session.lines.map((line) => ({
      id: line.id,
      ingredientId: line.ingredient_id,
      expectedQty: line.expected_qty,
      actualQty: line.counted_qty ?? null,
      location: line.location_name || "Kho chính",
      note: line.note || "",
      status: line.status,
    })),
  };
}

function mapApiWasteRecord(record: WasteRecordDto): WasteRecord {
  return {
    id: record.id,
    ingredient: record.ingredient_name,
    warehouse: record.warehouse_name || "Kho chính",
    location: record.warehouse_name || "Kho chính",
    station: record.station || "Kho",
    source: record.station || "Ghi nhận hao hụt",
    reason: record.note || record.reason,
    quantity: `${formatNumber(record.quantity)} ${record.unit_symbol}`,
    value: record.total_cost,
    createdAt: formatMovementDate(record.created_at),
    createdBy: "Hệ thống",
    stockEffect: "Đã trừ tồn",
    linkedDoc: record.id,
    sourceType: "direct",
  };
}

function mapApiWasteMovement(movement: InventoryMovementDto): WasteRecord {
  const isStockCount = movement.movement_type === "stocktake_loss";
  return {
    id: movement.document_no || movement.reference_code || movement.id,
    ingredient: movement.ingredient_name,
    warehouse: movement.warehouse_name || "Kho chính",
    location: movement.warehouse_name || "Kho chính",
    station: isStockCount ? "Kiểm kê kho" : "Kho",
    source: isStockCount ? "Chênh lệch kiểm kê" : "Ghi nhận hao hụt",
    reason:
      movement.note ||
      movement.reason ||
      (isStockCount ? "Chênh lệch âm khi kiểm kê" : "Hao hụt trực tiếp"),
    quantity: `${formatNumber(Math.abs(movement.quantity))} ${movement.unit_symbol}`,
    value: movement.total_cost,
    createdAt: formatMovementDate(movement.created_at),
    createdBy: movement.created_by || "Hệ thống",
    stockEffect: "Đã trừ tồn",
    linkedDoc: movement.document_no || movement.reference_code || movement.id,
    sourceType: isStockCount ? "stock_count" : "direct",
  };
}

function settledValue<T>(result: PromiseSettledResult<T>, fallback: T): T {
  return result.status === "fulfilled" ? result.value : fallback;
}

function settledErrorMessage(reason: unknown) {
  return reason instanceof Error
    ? reason.message
    : "Khong the tai mot phan du lieu he thong.";
}

function useInventoryDataSource(
  activeWarehouseId: string | null,
  currentUser: AuthUser,
): InventoryDataContextValue {
  const [data, setData] = useState<
    Omit<InventoryDataContextValue, "isLoading" | "error" | "refresh">
  >({
    ingredients: [],
    catalogIngredients: [],
    inventoryMovements: [],
    issueRequests: [],
    movementDocuments: [],
    purchaseOrders: [],
    stockCountSessions: [],
    suppliers: [],
    units: [],
    warehouses: [],
    activeWarehouseId: null,
    wasteRecords: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const hasPermission = (permission: string) =>
      currentUser.role === "admin" ||
      currentUser.permissions?.includes(permission) === true;
    const canViewInventory = hasPermission("inventory.view");
    const canViewWarehouses = hasPermission("inventory.warehouses.view");

    setIsLoading(true);
    setError(null);
    Promise.allSettled([
      canViewInventory
        ? listIngredients(activeWarehouseId)
        : Promise.resolve([]),
      canViewInventory ? listIngredients() : Promise.resolve([]),
      canViewInventory
        ? listInventoryMovements(activeWarehouseId)
        : Promise.resolve([]),
      canViewInventory ? listUnits() : Promise.resolve([]),
      canViewWarehouses ? listWarehouses() : Promise.resolve([]),
      canViewInventory
        ? listStockDocuments({ limit: 100, warehouseId: activeWarehouseId })
        : Promise.resolve({ items: [], limit: 100, offset: 0, total: 0 }),
      canViewInventory
        ? listStockCounts(activeWarehouseId)
        : Promise.resolve([]),
    ])
      .then(
        ([
          ingredientResult,
          catalogIngredientResult,
          movementResult,
          unitResult,
          warehouseResult,
          documentResult,
          stockCountResult,
        ]) => {
          if (cancelled) return;
          const loadErrors = [
            ingredientResult,
            catalogIngredientResult,
            movementResult,
            unitResult,
            warehouseResult,
            documentResult,
            stockCountResult,
          ].filter((result) => result.status === "rejected");
          const ingredientDtos = settledValue(ingredientResult, []);
          const catalogIngredientDtos = settledValue(
            catalogIngredientResult,
            [],
          );
          const inventoryMovements = settledValue(movementResult, []);
          const unitDtos = settledValue(unitResult, []);
          const warehouseDtos = settledValue(warehouseResult, []);
          const documentResponse = settledValue(documentResult, {
            items: [],
            limit: 100,
            offset: 0,
            total: 0,
          });
          const stockCountDtos = settledValue(stockCountResult, []);
          const ingredients = ingredientDtos.map(mapApiIngredient);
          const catalogIngredients =
            catalogIngredientDtos.map(mapApiIngredient);
          const movementDocuments = documentResponse.items.map(
            mapStockDocumentToMovement,
          );
          const purchaseOrders = documentResponse.items
            .filter((document) => document.document_type === "receipt")
            .map(mapReceiptDocumentToPurchaseOrder);
          const issueRequests = documentResponse.items
            .filter((document) =>
              [
                "issue",
                "kitchen_issue",
                "prep_consume",
                "purchase_return",
                "sale_consumption",
              ].includes(document.document_type) &&
              !document.reversal_of_id,
            )
            .map((document) =>
              mapIssueDocumentToIssueRequest(document, ingredients),
            );
          const stockCountSessions = stockCountDtos.map(
            mapApiStockCountSession,
          );
          setData({
            ingredients,
            catalogIngredients,
            inventoryMovements,
            issueRequests,
            movementDocuments,
            purchaseOrders,
            stockCountSessions,
            suppliers: [],
            units: unitDtos,
            warehouses: warehouseDtos,
            activeWarehouseId,
            wasteRecords: [],
          });
          setError(
            loadErrors.length
              ? loadErrors
                  .map((result) =>
                    settledErrorMessage(
                      (result as PromiseRejectedResult).reason,
                    ),
                  )
                  .join(" | ")
              : null,
          );
        },
      )
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeWarehouseId, currentUser, reloadKey]);

  return {
    ...data,
    isLoading,
    error,
    refresh: () => setReloadKey((current) => current + 1),
  };
}

interface InventoryFlowPoint {
  day: string;
  receipts: number;
  issues: number;
  stockValue: number;
}

function chartWeekdayLabel(date: Date) {
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[date.getDay()];
}

function sameCalendarDay(left: Date, right: Date) {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function roundChartValue(value: number) {
  return Math.round(value * 10) / 10;
}

function buildInventoryFlowTrend(
  sourceIngredients: Ingredient[],
  documents: MovementDocument[],
  range: InventoryDashboardRange = "7d",
): InventoryFlowPoint[] {
  const rangeMeta = inventoryDashboardRangeMeta[range];
  const buckets = Array.from({ length: rangeMeta.count }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    if (rangeMeta.bucket === "month") {
      date.setDate(1);
      date.setMonth(date.getMonth() - (rangeMeta.count - 1 - index));
    } else {
      date.setDate(date.getDate() - (rangeMeta.count - 1 - index));
    }
    return date;
  });

  const isSameBucket = (left: Date, right: Date) =>
    rangeMeta.bucket === "month"
      ? left.getFullYear() === right.getFullYear() &&
        left.getMonth() === right.getMonth()
      : sameCalendarDay(left, right);

  const documentsInBucket = (bucket: Date) =>
    documents.filter((document) => {
      const createdAt = new Date(document.createdAtIso);
      return (
        !Number.isNaN(createdAt.getTime()) && isSameBucket(createdAt, bucket)
      );
    });

  const bucketNet = buckets.map((bucket) => {
    const documentsOnBucket = documentsInBucket(bucket);
    return documentsOnBucket.reduce((sum, document) => {
      if (document.type === "receipt") return sum + document.totalValue;
      if (document.type === "issue" || document.type === "waste") {
        return sum - document.totalValue;
      }
      return sum;
    }, 0);
  });

  const currentStockValue = sourceIngredients.reduce(
    (sum, item) => sum + item.currentStock * item.unitCost,
    0,
  );
  const netInWindow = bucketNet.reduce((sum, value) => sum + value, 0);
  let runningStockValue = Math.max(0, currentStockValue - netInWindow);

  return buckets.map((bucket, index) => {
    const documentsOnBucket = documentsInBucket(bucket);
    const receipts = documentsOnBucket
      .filter((document) => document.type === "receipt")
      .reduce((sum, document) => sum + document.totalValue, 0);
    const issues = documentsOnBucket
      .filter(
        (document) => document.type === "issue" || document.type === "waste",
      )
      .reduce((sum, document) => sum + document.totalValue, 0);
    runningStockValue += bucketNet[index];

    const label =
      rangeMeta.bucket === "month"
        ? `T${bucket.getMonth() + 1}`
        : range === "7d"
          ? chartWeekdayLabel(bucket)
          : `${bucket.getDate()}/${bucket.getMonth() + 1}`;

    return {
      day: label,
      receipts: roundChartValue(receipts / 1_000_000),
      issues: roundChartValue(issues / 1_000_000),
      stockValue: roundChartValue(runningStockValue / 1_000_000),
    };
  });
}

function repeatedMetricTrend(value: number) {
  if (value <= 0) {
    return Array.from({ length: 7 }, () => 0);
  }
  const base = Math.max(0, Math.round(value * 0.55));
  const mid1 = Math.max(base, Math.round(value * 0.75));
  const mid2 = Math.max(mid1, Math.round(value * 0.9));
  return [base, base, base, mid1, mid2, value, value];
}
const stockStatusColors: Record<StockStatus, string> = {
  healthy: "#10b981",
  low: "#f59e0b",
  out: "#ef4444",
  overstock: "#3b82f6",
};

type NavItem = {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  children?: Array<{ id: SectionId; label: string; icon: LucideIcon }>;
};

const navGroups: Array<{
  label: string;
  items: NavItem[];
}> = [
  {
    label: "Kho",
    items: [
      { id: "inventory-dashboard", label: "Tổng quan kho", icon: Warehouse },
      { id: "ingredients", label: "Nguyên liệu", icon: Boxes },
      {
        id: "stock-receipts",
        label: "Vận hành kho",
        icon: ArrowDownUp,
        children: [
          { id: "stock-receipts", label: "Nhập kho", icon: PackagePlus },
          { id: "stock-issues", label: "Xuất kho", icon: PackageOpen },
        ],
      },
      { id: "stock-count", label: "Kiểm kê kho", icon: ClipboardCheck },
      { id: "stock-ledger", label: "Lịch sử kho", icon: History },
    ],
  },
];

const sectionTitles: Record<SectionId, string> = {
  "inventory-dashboard": "Tổng quan kho",
  ingredients: "Nguyên liệu",
  warehouses: "Danh sách kho",
  "stock-receipts": "Nhập kho",
  "stock-issues": "Xuất kho",
  "stock-count": "Kiểm kê kho",
  "stock-ledger": "Lịch sử kho",
};

const inventorySectionPermissions: Partial<Record<SectionId, string>> = {
  "inventory-dashboard": "inventory.view",
  ingredients: "inventory.view",
  warehouses: "inventory.warehouses.view",
  "stock-receipts": "inventory.receipt",
  "stock-issues": "inventory.issue",
  "stock-count": "inventory.stocktake",
  "stock-ledger": "inventory.ledger",
};

function canUseInventorySection(user: AuthUser, section: SectionId) {
  const permission = inventorySectionPermissions[section];
  return (
    user.role === "admin" ||
    (permission ? user.permissions?.includes(permission) === true : false)
  );
}

function visibleInventoryNavGroups(user: AuthUser) {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items
        .map((item) => ({
          ...item,
          children: item.children?.filter((child) =>
            canUseInventorySection(user, child.id),
          ),
        }))
        .filter(
          (item) =>
            canUseInventorySection(user, item.id) ||
            (item.children?.length ?? 0) > 0,
        ),
    }))
    .filter((group) => group.items.length > 0);
}

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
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

function normalizeSearchText(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ");
}

function dateInputValue(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function timeInputValue(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(11, 16);
}

function localDateTimeIso(date: string, time: string) {
  const parsed = new Date(`${date}T${time || "00:00"}`);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
}

function parseQuantityInput(value: string) {
  return Number(value.trim().replace(",", "."));
}

function stockStatus(item: Ingredient): StockStatus {
  if (item.availableStock <= 0) return "out";
  if (item.availableStock <= item.minStock) return "low";
  if (item.maxStock !== null && item.currentStock > item.maxStock) {
    return "overstock";
  }
  return "healthy";
}

function stockStatusMeta(status: StockStatus) {
  const map: Record<
    StockStatus,
    { label: string; badge: string; text: string; bar: string }
  > = {
    healthy: {
      label: "Đủ hàng",
      badge: "badge-success",
      text: "text-success",
      bar: "bg-success",
    },
    low: {
      label: "Sắp hết",
      badge: "badge-warning",
      text: "text-amber-600",
      bar: "bg-amber-500",
    },
    out: {
      label: "Hết hàng",
      badge: "badge-destructive",
      text: "text-error",
      bar: "bg-error",
    },
    overstock: {
      label: "Dư tồn",
      badge: "badge-info",
      text: "text-blue-600",
      bar: "bg-blue-500",
    },
  };
  return map[status];
}

function movementTypeLabel(type: MovementDocument["type"]) {
  const labels: Record<MovementDocument["type"], string> = {
    opening_balance: "Tồn đầu",
    receipt: "Nhập kho",
    issue: "Xuất kho",
    adjustment: "Điều chỉnh",
    waste: "Hao hụt",
    purchase_return: "Trả nguồn mua",
    transfer_in: "Nhận chuyển kho",
    transfer_out: "Chuyển kho",
    kitchen_issue: "Xuất bếp",
    kitchen_return: "Bếp trả kho",
    stocktake_gain: "Kiểm kê tăng",
    stocktake_loss: "Kiểm kê giảm",
    prep_consume: "Sơ chế tiêu hao",
    prep_produce: "Sơ chế tạo TP",
    sale_consumption: "Bán món",
  };
  return labels[type];
}

function movementStatusMeta(status: string) {
  const map: Record<string, { label: string; badge: string }> = {
    draft: { label: "Nháp", badge: "badge-secondary" },
    posted: { label: "Hoàn tất", badge: "badge-success" },
    reversed: { label: "Hoàn tác", badge: "badge-warning" },
    voided: { label: "Đã hủy", badge: "badge-destructive" },
  };
  return map[status] ?? { label: status, badge: "badge-info" };
}

type MovementStatusFilter = "all" | "draft" | "posted" | "voided";

const movementStatusFilterOptions: Array<{
  id: MovementStatusFilter;
  label: string;
}> = [
  { id: "all", label: "Tất cả trạng thái" },
  { id: "draft", label: "Nháp" },
  { id: "posted", label: "Hoàn tất" },
  { id: "voided", label: "Đã hủy" },
];

function MovementStatusFilterMenu({
  open,
  value,
  onChange,
  onToggle,
}: {
  open: boolean;
  value: MovementStatusFilter;
  onChange: (value: MovementStatusFilter) => void;
  onToggle: () => void;
}) {
  return (
    <FilterMenu
      label={
        value === "all"
          ? "Bộ lọc trạng thái"
          : `Bộ lọc trạng thái: ${
              movementStatusFilterOptions.find((option) => option.id === value)
                ?.label ?? "Đã chọn"
            }`
      }
      onToggle={onToggle}
      open={open}
    >
      <div className="grid gap-1">
        {movementStatusFilterOptions.map((option) => {
          const active = option.id === value;
          return (
            <button
              aria-pressed={active}
              className={cn(
                "w-full whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-left text-xs font-semibold transition-colors",
                active
                  ? "bg-primary text-on-primary"
                  : "text-on-surface hover:bg-surface-container-low",
              )}
              key={option.id}
              onClick={() => {
                onChange(option.id);
                onToggle();
              }}
              type="button"
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </FilterMenu>
  );
}

function formatMovementDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
  }).format(date);
}

function mapStockDocumentToMovement(
  document: StockDocumentDto,
): MovementDocument {
  const createdAtIso =
    document.occurred_at || document.posted_at || document.created_at;
  const isDecrease =
    document.document_type === "issue" || document.document_type === "waste";
  const quantityPrefix =
    isDecrease && document.total_quantity > 0
      ? "-"
      : document.total_quantity > 0 && document.document_type === "receipt"
        ? "+"
        : "";
  return {
    id: document.document_no,
    type: document.document_type,
    partner:
      document.partner_name ||
      document.warehouse_name ||
      document.reason ||
      "Noirise",
    createdAt: formatMovementDate(createdAtIso),
    createdAtIso,
    lineCount: document.line_count,
    totalQty: `${quantityPrefix}${formatNumber(Math.abs(document.total_quantity))} đơn vị`,
    totalValue: document.total_cost,
    createdBy: document.posted_by || document.created_by || "Hệ thống",
    status: document.reversal_of_id ? "reversed" : document.status,
  };
}

export default function App() {
  return <InventoryAuthGate />;
}

function InventoryAuthGate() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [accessError, setAccessError] = useState("");

  useEffect(() => subscribeToUnauthorized(() => setUser(null)), []);

  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then((response) => {
        if (!cancelled) {
          if (!canUseInventorySection(response.user, "inventory-dashboard")) {
            void authApi.logout();
            setAccessError(
              "Tài khoản này chưa được cấp quyền sử dụng hệ thống Inventory.",
            );
            setUser(null);
            return;
          }
          setAccessError("");
          setUser(response.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingSession(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (email: string, password: string) => {
    setAccessError("");
    let response: AuthSessionResponse;
    try {
      response = await authApi.login(email, password);
    } catch (caughtError) {
      if (
        caughtError instanceof InventoryApiError &&
        caughtError.status === 403
      ) {
        throw new Error(
          "Tài khoản này chưa được cấp quyền sử dụng hệ thống Inventory.",
        );
      }
      throw caughtError;
    }
    if (!canUseInventorySection(response.user, "inventory-dashboard")) {
      await authApi.logout();
      throw new Error(
        "Tài khoản này chưa được cấp quyền sử dụng hệ thống Inventory.",
      );
    }
    setUser(response.user);
    toast.success("Đăng nhập thành công.");
  };

  const handleLogout = async () => {
    await authApi.logout();
    setAccessError("");
    setUser(null);
  };

  if (isCheckingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background font-sans text-on-surface">
        <div className="flex items-center gap-3 text-sm font-semibold text-outline">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          Đang kiểm tra phiên đăng nhập...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <InventoryLoginScreen initialError={accessError} onLogin={handleLogin} />
    );
  }

  return <InventoryApp currentUser={user} onLogout={handleLogout} />;
}

function InventoryLoginScreen({
  initialError,
  onLogin,
}: {
  initialError?: string;
  onLogin: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(initialError ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await onLogin(email, password);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể đăng nhập.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LoginShell
      cover={
        <img className="kf-login-cover-image" src="/image/bìa1.png" alt="" />
      }
      title="Đăng nhập"
      description="Đăng nhập bằng tài khoản đã được cấp, hoặc gửi yêu cầu đăng ký quản trị."
    >
      <form onSubmit={submit} className="kf-login-form">
        <Field label="Tài khoản đăng nhập" className="kf-login-field">
          <TextInput
            className="kf-login-input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            placeholder="Nhập tài khoản hoặc email"
          />
        </Field>

        <Field label="Mật khẩu" className="kf-login-field">
          <div className="kf-login-password-wrap">
            <TextInput
              className="kf-login-input"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu của bạn"
            />
            <IconButton
              type="button"
              label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              variant="ghost"
              className="kf-login-password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </IconButton>
          </div>
        </Field>

        {error ? (
          <p className="kf-login-error" role="alert">
            {error}
          </p>
        ) : null}

        <ActionButton
          type="submit"
          variant="primary"
          disabled={isSubmitting || !email || !password}
          className="kf-login-submit"
        >
          {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
        </ActionButton>
      </form>
    </LoginShell>
  );
}

function InventoryApp({
  currentUser,
  onLogout,
}: {
  currentUser: AuthUser;
  onLogout: () => Promise<void>;
}) {
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string | null>(
    () =>
      typeof window === "undefined"
        ? null
        : window.localStorage.getItem("kitchenflow-inventory-warehouse"),
  );
  const inventoryData = useInventoryDataSource(
    selectedWarehouseId,
    currentUser,
  );
  const { ingredients, movementDocuments, refresh } = inventoryData;
  const [activeSection, setActiveSection] = useState<SectionId>(
    "inventory-dashboard",
  );
  const [isSidebarPinned, setIsSidebarPinned] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [selectedIngredient, setSelectedIngredient] =
    useState<Ingredient | null>(null);
  const [selectedIngredientAction, setSelectedIngredientAction] = useState<
    "edit" | "delete" | null
  >(null);
  const [ingredientFilter, setIngredientFilter] = useState<"all" | StockStatus>(
    "all",
  );
  const [dashboardRange, setDashboardRange] =
    useState<InventoryDashboardRange>("7d");

  useEffect(() => {
    if (!inventoryData.warehouses.length) return;
    const selectedExists = inventoryData.warehouses.some(
      (warehouse) => warehouse.id === selectedWarehouseId,
    );
    if (!selectedExists) {
      const nextWarehouse = inventoryData.warehouses[0];
      setSelectedWarehouseId(nextWarehouse.id);
      window.localStorage.setItem(
        "kitchenflow-inventory-warehouse",
        nextWarehouse.id,
      );
    }
  }, [inventoryData.warehouses, selectedWarehouseId]);

  const handleSectionChange = (section: SectionId) => {
    setSelectedIngredient(null);
    setSelectedIngredientAction(null);
    setActiveSection(section);
  };

  const handleOpenIngredient = (ingredient: Ingredient) => {
    setSelectedIngredient(ingredient);
    setSelectedIngredientAction(null);
  };

  const handleOpenIngredientAction = (
    ingredient: Ingredient,
    action: "edit" | "delete",
  ) => {
    setSelectedIngredient(ingredient);
    setSelectedIngredientAction(action);
  };

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [activeSection]);

  useEffect(() => {
    if (!isMobileSidebarOpen) {
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileSidebarOpen]);

  const inventoryValue = useMemo(
    () =>
      ingredients.reduce(
        (sum, item) => sum + item.currentStock * item.unitCost,
        0,
      ),
    [ingredients],
  );

  const handleExportInventoryDashboard = () => {
    const rangeMeta = inventoryDashboardRangeMeta[dashboardRange];
    const selectedWarehouse = inventoryData.warehouses.find(
      (warehouse) => warehouse.id === inventoryData.activeWarehouseId,
    );
    const trend = buildInventoryFlowTrend(
      ingredients,
      movementDocuments,
      dashboardRange,
    );
    const rows = [
      ["Báo cáo tổng quan kho Noirise", ""],
      ["Kho", selectedWarehouse?.name ?? "Tất cả kho"],
      ["Khoảng thời gian", rangeMeta.label],
      [
        "Xuất lúc",
        new Intl.DateTimeFormat("vi-VN", {
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date()),
      ],
      [],
      ["Chỉ số", "Giá trị"],
      ["Tổng giá trị tồn kho", formatVnd(inventoryValue)],
      [
        "Sắp hết",
        `${ingredients.filter((item) => stockStatus(item) === "low").length} nguyên liệu`,
      ],
      [
        "Hết hàng",
        `${ingredients.filter((item) => stockStatus(item) === "out").length} nguyên liệu`,
      ],
      [
        "Dư tồn",
        `${ingredients.filter((item) => stockStatus(item) === "overstock").length} nguyên liệu`,
      ],
      [],
      ["Ngày", "Giá trị tồn", "Nhập", "Xuất"],
      ...trend.map((item) => [
        item.day,
        `${formatNumber(item.stockValue)} triệu đ`,
        `${formatNumber(item.receipts)} triệu đ`,
        `${formatNumber(item.issues)} triệu đ`,
      ]),
      [],
      [
        "Nguyên liệu",
        "Tồn hiện tại",
        "Đơn vị",
        "Tồn tối thiểu",
        "Trạng thái",
        "Giá trị tồn",
      ],
      ...ingredients.map((item) => [
        item.name,
        formatNumber(item.currentStock),
        item.unit,
        formatNumber(item.minStock),
        stockStatusMeta(stockStatus(item)).label,
        formatVnd(item.currentStock * item.unitCost),
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `tong-quan-kho-${dashboardRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateIngredient = async (payload: CreateIngredientPayload) => {
    await createIngredient({
      name: payload.name,
      sku: payload.sku,
      category: payload.category,
      unit_id: payload.unitId,
      recipe_unit_id: payload.unitId,
      warehouse_id: inventoryData.activeWarehouseId,
      min_qty: payload.minStock,
      reorder_point: payload.minStock,
      last_purchase_price: payload.unitCost,
      opening_qty: payload.openingQty,
      opening_unit_cost:
        payload.openingQty > 0 ? (payload.unitCost ?? 0) : null,
      minimum_stock: payload.minStock,
    });
    refresh();
  };

  const handleUpdateIngredient = async (
    ingredientId: string,
    payload: {
      name: string;
      category: string;
      unitId: string;
      minStock: number;
      warehouseId: string;
    },
  ) => {
    const updated = await updateIngredient(ingredientId, {
      name: payload.name,
      category: payload.category,
      unit_id: payload.unitId,
      recipe_unit_id: payload.unitId,
      warehouse_id: payload.warehouseId || null,
      min_qty: payload.minStock,
      reorder_point: payload.minStock,
    });
    refresh();
    setSelectedIngredient(mapApiIngredient(updated));
  };

  const handleDeleteIngredient = async (ingredientId: string) => {
    await deleteIngredient(ingredientId);
    setSelectedIngredient(null);
    setSelectedIngredientAction(null);
    refresh();
  };

  const content = {
    "inventory-dashboard": (
      <InventoryDashboard
        range={dashboardRange}
        inventoryValue={inventoryValue}
        onOpenIngredient={handleOpenIngredient}
        onSectionChange={handleSectionChange}
      />
    ),
    ingredients: (
      <IngredientsScreen
        activeFilter={ingredientFilter}
        currentUser={currentUser}
        onCreateIngredient={handleCreateIngredient}
        onFilterChange={setIngredientFilter}
        onOpenIngredient={handleOpenIngredient}
        onOpenIngredientAction={handleOpenIngredientAction}
      />
    ),
    warehouses: <WarehousesScreen currentUser={currentUser} />,
    "stock-receipts": <StockReceiptsScreen currentUser={currentUser} />,
    "stock-issues": <StockIssuesScreen currentUser={currentUser} />,
    "stock-count": <StockCountScreen />,
    "stock-ledger": <StockLedgerScreen />,
  }[activeSection];

  return (
    <InventoryDataContext.Provider value={inventoryData}>
      <div className="flex min-h-screen bg-background font-sans text-on-surface">
        <InventorySidebar
          activeSection={activeSection}
          currentUser={currentUser}
          isMobileOpen={isMobileSidebarOpen}
          isPinned={isSidebarPinned}
          onMobileClose={() => setIsMobileSidebarOpen(false)}
          onSectionChange={handleSectionChange}
        />
        <div
          className={cn(
            "relative flex h-dvh min-w-0 flex-1 flex-col overflow-hidden transition-[margin] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isSidebarPinned ? "md:ml-[260px]" : "md:ml-[88px]",
          )}
          style={
            {
              "--inventory-sidebar-offset": isSidebarPinned ? "260px" : "88px",
            } as CSSProperties
          }
        >
          <InventoryHeader
            currentUser={currentUser}
            isPinned={isSidebarPinned}
            onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
            onLogout={onLogout}
            onTogglePin={() => setIsSidebarPinned((current) => !current)}
          />
          <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
            {activeSection === "ingredients" ||
            activeSection === "stock-receipts" ||
            activeSection === "stock-issues" ||
            activeSection === "stock-count" ||
            activeSection === "stock-ledger" ||
            activeSection === "warehouses" ? (
              content
            ) : (
              <PageShell
                className="w-full max-w-none p-4 flex flex-col gap-4"
                actions={
                  activeSection === "inventory-dashboard" ? (
                    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      <ActionButton tone="primary" onClick={handleExportInventoryDashboard}>
                        <Download className="h-4 w-4" />
                        Xuất file
                      </ActionButton>
                      <div className="relative min-w-36">
                        <select
                        aria-label="Khoảng thời gian thống kê"
                        className="w-full appearance-none bg-surface-container-lowest border border-surface-variant text-sm py-2 pl-4 pr-10 rounded-[6px] focus:outline-none focus:border-primary cursor-pointer text-on-surface"
                        onChange={(event) =>
                          setDashboardRange(
                            event.target.value as InventoryDashboardRange,
                          )
                        }
                        value={dashboardRange}
                      >
                        <option value="7d">7 ngày qua</option>
                        <option value="30d">30 ngày qua</option>
                        <option value="1y">1 năm qua</option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
                      </div>
                    </div>
                  ) : undefined
                }
                title={sectionTitles[activeSection]}
              >
                {content}
              </PageShell>
            )}
          </main>
          <IngredientDetailDrawer
            ingredient={selectedIngredient}
            initialAction={selectedIngredientAction}
            onClose={() => {
              setSelectedIngredient(null);
              setSelectedIngredientAction(null);
            }}
            onDelete={handleDeleteIngredient}
            onOpenAdjustment={() => handleSectionChange("stock-count")}
            onOpenReceipt={() => handleSectionChange("stock-receipts")}
            onUpdate={handleUpdateIngredient}
          />
        </div>
      </div>
    </InventoryDataContext.Provider>
  );
}

function InventorySidebar({
  activeSection,
  currentUser,
  isPinned,
  isMobileOpen,
  onMobileClose,
  onSectionChange,
}: {
  activeSection: SectionId;
  currentUser: AuthUser;
  isPinned: boolean;
  isMobileOpen: boolean;
  onMobileClose: () => void;
  onSectionChange: (section: SectionId) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [openNavItems, setOpenNavItems] = useState<Record<string, boolean>>({
    "stock-receipts": true,
  });
  const isExpanded = isMobileOpen || isPinned || isHovered;
  const isBrandExpanded = isMobileOpen || isPinned;
  const visibleNavGroups = visibleInventoryNavGroups(currentUser);

  const toggleNavItem = (itemId: SectionId) => {
    setOpenNavItems((current) => ({
      ...current,
      [itemId]: !current[itemId],
    }));
  };

  return (
    <>
      {isMobileOpen && (
        <button
          type="button"
          aria-label="Đóng menu"
          onClick={onMobileClose}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] md:hidden"
        />
      )}
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "fixed left-0 top-0 z-50 h-dvh w-[260px] bg-surface-container-lowest transition-[width,transform] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-[width,transform]",
          isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          isPinned ? "md:w-[260px]" : "md:w-[88px]",
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute bottom-0 right-0 top-0 z-10 w-px bg-outline-variant transition-opacity duration-150",
            !isPinned && isHovered ? "opacity-0" : "opacity-100",
          )}
        />
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-outline-variant bg-surface-container-lowest transition-[padding,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isBrandExpanded ? "w-[260px] px-6" : "w-[88px] justify-center px-0",
          )}
        >
          <button
            type="button"
            onClick={() => onSectionChange("inventory-dashboard")}
            className={cn(
              "flex h-14 items-center overflow-hidden rounded-lg transition-[width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
              isBrandExpanded ? "w-[208px] gap-3" : "w-14 justify-center",
            )}
          >
            <span
              className={cn(
                "relative block h-16 shrink-0 overflow-hidden transition-[opacity,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
                isBrandExpanded ? "w-[208px] opacity-100" : "w-0 opacity-0",
              )}
            >
              <img
                className="absolute left-[-55px] top-[-9px] h-[80px] w-[300px] max-w-none object-contain"
                src="/image/logo_ngang2.png"
                alt="Logo nhà hàng"
              />
            </span>
            <img
              className={cn(
                "h-14 shrink-0 object-contain transition-[opacity,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
                isBrandExpanded ? "w-0 opacity-0" : "w-14 opacity-100",
              )}
              src="/image/logo_icon1.png"
              alt="Logo"
            />
          </button>
          <button
            type="button"
            aria-label="Đóng menu"
            onClick={onMobileClose}
            className="ml-auto rounded-lg p-2 text-outline hover:bg-surface-container-low md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav
          className={cn(
            "absolute bottom-0 left-0 top-16 flex flex-col overflow-x-hidden overflow-y-auto bg-surface-container-lowest pb-4 transition-[width,padding,box-shadow] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isExpanded
              ? "w-[260px] px-4 shadow-lg shadow-black/5"
              : "w-[88px] px-4",
            !isPinned && isHovered ? "border-r border-outline-variant" : "",
          )}
        >
          {visibleNavGroups.map((group) => (
            <div className="flex flex-col gap-2 pt-5" key={group.label}>
              {group.items.map((item) => {
                const children = item.children ?? [];
                const isOpen = openNavItems[item.id] ?? false;
                const isParentActive =
                  activeSection === item.id ||
                  children.some((child) => child.id === activeSection);

                return (
                  <div className="grid gap-1" key={`${item.id}-${item.label}`}>
                    <SidebarNavButton
                      active={isParentActive}
                      hasChildren={children.length > 0}
                      icon={item.icon}
                      isOpen={isOpen}
                      isExpanded={isExpanded}
                      label={item.label}
                      onClick={() => {
                        if (children.length > 0) {
                          if (!isExpanded) {
                            onSectionChange(children[0]?.id ?? item.id);
                            return;
                          }
                          toggleNavItem(item.id);
                          return;
                        }
                        onSectionChange(item.id);
                      }}
                    />
                    {children.length > 0 && isExpanded && (
                      <div
                        className={cn(
                          "ml-5 grid overflow-hidden border-l border-outline-variant pl-3 transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)]",
                          isOpen
                            ? "grid-rows-[1fr] opacity-100"
                            : "grid-rows-[0fr] opacity-0",
                        )}
                      >
                        <div className="grid min-h-0 gap-1 overflow-hidden">
                          {children.map((child) => (
                            <SidebarNavButton
                              active={activeSection === child.id}
                              depth={1}
                              icon={child.icon}
                              isExpanded={isExpanded}
                              key={child.id}
                              label={child.label}
                              onClick={() => onSectionChange(child.id)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}

function SidebarNavButton({
  active,
  depth = 0,
  hasChildren = false,
  icon: Icon,
  isExpanded,
  isOpen = false,
  label,
  onClick,
}: {
  active: boolean;
  depth?: number;
  hasChildren?: boolean;
  icon: LucideIcon;
  isExpanded: boolean;
  isOpen?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={!isExpanded ? label : undefined}
      onClick={onClick}
      className={cn(
        "group relative flex w-full items-center overflow-hidden whitespace-nowrap rounded-lg text-left transition-colors",
        depth > 0 ? "h-9" : "h-11",
        isExpanded ? "px-3" : "justify-center",
        active
          ? "bg-sidebar-active-bg font-semibold text-sidebar-active-text"
          : "text-outline hover:bg-surface-container-low hover:text-on-surface",
      )}
    >
      <Icon
        strokeWidth={active ? 2.5 : 2}
        className={cn(
          "shrink-0 transition-colors",
          depth > 0 ? "h-[17px] w-[17px]" : "h-[21px] w-[21px]",
          active
            ? "text-sidebar-active-icon"
            : "text-outline group-hover:text-on-surface",
        )}
      />
      <span
        className={cn(
          "min-w-0 overflow-hidden transition-[opacity,margin,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
          depth > 0 ? "text-[13px] font-semibold" : "text-[14px] font-semibold",
          isExpanded ? "ml-3 w-auto flex-1 opacity-100" : "ml-0 w-0 opacity-0",
        )}
      >
        {label}
      </span>
      {hasChildren && isExpanded && (
        <ChevronRight
          className={cn(
            "ml-auto h-4 w-4 shrink-0 text-outline transition-transform duration-200",
            isOpen && "rotate-90",
          )}
        />
      )}
    </button>
  );
}

function InventoryHeader({
  currentUser,
  isPinned,
  onOpenMobileMenu,
  onLogout,
  onTogglePin,
}: {
  currentUser: AuthUser;
  isPinned: boolean;
  onOpenMobileMenu: () => void;
  onLogout: () => Promise<void>;
  onTogglePin: () => void;
}) {
  const [isDarkMode, setIsDarkMode] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );

  const toggleDarkMode = () => {
    if (isDarkMode) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDarkMode(false);
      return;
    }
    document.documentElement.classList.add("dark");
    localStorage.setItem("theme", "dark");
    setIsDarkMode(true);
  };

  return (
    <header className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b border-outline-variant bg-surface-container-lowest/80 px-2 shadow-(--shadow-level-1) backdrop-blur-md sm:px-4 md:h-16 md:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-4">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-[6px] p-2 text-outline transition-colors hover:bg-surface-container-low md:hidden"
          aria-label="Mở menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onTogglePin}
          className="mr-2 hidden h-10 w-10 shrink-0 items-center justify-center rounded-[6px] text-on-surface transition-colors hover:bg-surface-container-low md:flex"
          title={isPinned ? "Thu gọn sidebar" : "Mở rộng sidebar"}
        >
          <AlignLeft
            className={cn(
              "h-5 w-5 transition-transform duration-300",
              !isPinned && "scale-x-[-1]",
            )}
            strokeWidth={2}
          />
        </button>
        <div className="hidden h-10 min-w-0 max-w-[480px] flex-1 items-center gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 lg:flex">
          <Search className="h-4 w-4 shrink-0 text-outline" />
          <input
            type="search"
            placeholder="Tìm nguyên liệu, phiếu kho, chứng từ..."
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline"
          />
        </div>
      </div>
      <div className="flex items-center gap-0.5 sm:gap-2">
        {(currentUser.role === "admin" || (currentUser.workspaces?.length ?? 0) > 1) && (
          <button
            type="button"
            onClick={() => window.location.assign("/workspace")}
            className="flex h-9 w-9 items-center justify-center rounded-[6px] text-outline transition-colors hover:bg-surface-container-low sm:h-10 sm:w-10"
            title="Đổi hệ thống"
            aria-label="Đổi hệ thống"
          >
            <LayoutGrid className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={toggleDarkMode}
          className="flex h-9 w-9 items-center justify-center rounded-[6px] text-outline transition-colors hover:bg-surface-container-low sm:h-10 sm:w-10"
          title={isDarkMode ? "Chế độ sáng" : "Chế độ tối"}
        >
          {isDarkMode ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </button>
        <button
          type="button"
          className="relative flex h-9 w-9 items-center justify-center rounded-[6px] text-outline transition-colors hover:bg-surface-container-low sm:h-10 sm:w-10"
          title="Thông báo"
        >
          <Bell className="h-5 w-5" />
        </button>
        <AccountMenu
          avatarText={currentUser.fullName
            .split(" ")
            .map((part) => part[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()}
          email={currentUser.email}
          name={currentUser.fullName}
          onLogout={() => void onLogout()}
          roleLabel={currentUser.roleLabel}
        />
      </div>
    </header>
  );
}

type MetricTone = "good" | "warning" | "danger" | "info";

const metricToneStyles: Record<
  MetricTone,
  { fill: string; icon: string; line: string }
> = {
  good: {
    fill: "rgba(16, 185, 129, 0.16)",
    icon: "bg-emerald-50 text-emerald-600",
    line: "#10b981",
  },
  warning: {
    fill: "rgba(245, 158, 11, 0.16)",
    icon: "bg-amber-50 text-amber-600",
    line: "#f59e0b",
  },
  danger: {
    fill: "rgba(239, 68, 68, 0.14)",
    icon: "bg-error-container text-error",
    line: "#ef4444",
  },
  info: {
    fill: "rgba(88, 101, 232, 0.16)",
    icon: "bg-primary-fixed text-primary",
    line: "#5865e8",
  },
};

function smoothPath(points: Array<{ x: number; y: number }>) {
  if (points.length < 2) {
    return "";
  }

  return points.reduce((path, point, index) => {
    if (index === 0) {
      return `M ${point.x} ${point.y}`;
    }

    const previous = points[index - 1];
    const controlX = previous.x + (point.x - previous.x) / 2;
    return `${path} C ${controlX} ${previous.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`;
  }, "");
}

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
  const isFlat = minValue === maxValue;
  const range = maxValue - minValue || 1;
  const step = (width - padding * 2) / Math.max(safeValues.length - 1, 1);
  const points = safeValues.map((value, index) => {
    const x = padding + index * step;
    const y = isFlat
      ? Math.round(height * 0.54)
      : height -
        padding -
        ((value - minValue) / range) * (height - padding * 2);
    return { x, y };
  });
  const linePath = smoothPath(points);
  const areaPath = `${linePath} L ${width - padding} ${height - padding} L ${padding} ${
    height - padding
  } Z`;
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
  icon: Icon,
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
  const hasRightContent = Boolean(trend || Icon);
  const toneStyle = metricToneStyles[tone];

  return (
    <div className="bg-surface-container-lowest rounded-[6px] p-4 border border-surface-variant shadow-(--shadow-level-1) flex flex-col justify-between min-h-[132px]">
      <div
        className={cn(
          "items-center gap-2",
          hasRightContent ? "grid grid-cols-[minmax(0,1fr)_104px]" : "block",
        )}
      >
        <div className="min-w-0 pr-1">
          <p
            className="text-on-surface font-semibold text-sm truncate"
            title={label}
          >
            {label}
          </p>
          <h3
            className="text-base font-bold text-on-surface mt-2 truncate"
            title={value}
          >
            {value}
          </h3>
        </div>
        {trend ? (
          <div className="w-[104px] shrink-0 flex items-center justify-center">
            <MetricSparkline
              label={`${label} xu hướng`}
              tone={tone}
              values={trend}
            />
          </div>
        ) : Icon ? (
          <div className="w-[104px] shrink-0 flex items-center justify-end">
            <div
              className={cn(
                "h-10 w-10 rounded-lg flex items-center justify-center shrink-0",
                toneStyle.icon,
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-xs text-outline">
        <span
          className={cn(
            "font-semibold",
            tone === "danger"
              ? "text-rose-600 dark:text-rose-400"
              : tone === "warning"
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400",
          )}
        >
          {tone === "danger" ? "↘" : tone === "warning" ? "!" : "↗ +100%"}
        </span>
        <span className="text-outline truncate">{helper}</span>
      </div>
    </div>
  );
}

function InventoryDashboard({
  range,
  inventoryValue,
  onOpenIngredient,
  onSectionChange,
}: {
  range: InventoryDashboardRange;
  inventoryValue: number;
  onOpenIngredient: (ingredient: Ingredient) => void;
  onSectionChange: (section: SectionId) => void;
}) {
  const { ingredients, movementDocuments } = useInventoryData();
  const lowItems = ingredients.filter((item) => stockStatus(item) === "low");
  const outItems = ingredients.filter((item) => stockStatus(item) === "out");
  const overItems = ingredients.filter(
    (item) => stockStatus(item) === "overstock",
  );
  const actionItems = [...outItems, ...lowItems, ...overItems].slice(0, 5);
  const inventoryFlowTrend = buildInventoryFlowTrend(
    ingredients,
    movementDocuments,
    range,
  );
  const metricTrends = {
    stockValue: inventoryFlowTrend.map((item) => item.stockValue),
    low: repeatedMetricTrend(lowItems.length),
    out: repeatedMetricTrend(outItems.length),
    overstock: repeatedMetricTrend(overItems.length),
  };
  const stockStatusSummary: Array<{
    count: number;
    label: string;
    status: StockStatus;
  }> = [
    {
      count: ingredients.filter((item) => stockStatus(item) === "healthy")
        .length,
      label: "Đủ hàng",
      status: "healthy",
    },
    { count: lowItems.length, label: "Sắp hết", status: "low" },
    { count: outItems.length, label: "Hết hàng", status: "out" },
    { count: overItems.length, label: "Dư tồn", status: "overstock" },
  ];

  return (
    <>
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Tổng giá trị tồn kho"
          value={formatVnd(inventoryValue)}
          helper={`${movementDocuments.length} phiếu kho`}
          tone="info"
          trend={metricTrends.stockValue}
        />
        <MetricCard
          label="Sắp hết"
          value={`${lowItems.length} nguyên liệu`}
          helper="Cần tạo phiếu nhập"
          tone="warning"
          trend={metricTrends.low}
        />
        <MetricCard
          label="Hết hàng"
          value={`${outItems.length} nguyên liệu`}
          helper="Không đủ để xuất kho"
          tone="danger"
          trend={metricTrends.out}
        />
        <MetricCard
          label="Dư tồn"
          value={`${overItems.length} nguyên liệu`}
          helper="Kiểm tra lịch sử dùng"
          tone="good"
          trend={metricTrends.overstock}
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_0.85fr]">
        <InventoryFlowChart range={range} />
        <StockHealthChart summary={stockStatusSummary} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2 items-stretch">
        <Panel className="flex flex-col h-full">
          <PanelHeader icon={ListChecks} title="Việc cần xử lý" />
          <div className="divide-y divide-outline-variant flex-1">
            {actionItems.map((item) => {
              const status = stockStatus(item);
              const isOverstock = status === "overstock";
              return (
                <ActionItem
                  key={item.id}
                  tone={status === "out" ? "danger" : "warning"}
                  title={`${item.name} ${stockStatusMeta(status).label.toLowerCase()}`}
                  body={`${formatNumber(item.currentStock)} ${item.unit} / Minimum ${formatNumber(item.minStock)} ${item.unit}`}
                  cta={isOverstock ? "Xem lịch sử" : "Nhập kho"}
                  onClick={() =>
                    isOverstock
                      ? onOpenIngredient(item)
                      : onSectionChange("stock-receipts")
                  }
                />
              );
            })}
            {actionItems.length === 0 && (
              <div className="px-5 py-8 text-sm font-semibold text-outline">
                Tồn kho đang ổn, chưa có việc cần xử lý.
              </div>
            )}
          </div>
        </Panel>
        <Panel className="flex flex-col h-full">
          <PanelHeader icon={AlertTriangle} title="Nguyên liệu cần chú ý" />
          <div className="flex-1 overflow-x-auto">
            <CriticalStockTable onOpenIngredient={onOpenIngredient} />
          </div>
        </Panel>
      </div>

      <div className="space-y-2.5">
        <h2 className="text-base font-bold text-on-surface">
          Hoạt động kho gần đây
        </h2>
        <Panel>
          <MovementTable compact paginated pageSize={5} showToolbar />
        </Panel>
      </div>
    </>
  );
}

function InventoryFlowChart({ range }: { range: InventoryDashboardRange }) {
  const { ingredients, movementDocuments } = useInventoryData();
  const chartData = buildInventoryFlowTrend(
    ingredients,
    movementDocuments,
    range,
  );
  const rangeMeta = inventoryDashboardRangeMeta[range];
  const latestStockValue = chartData.at(-1)?.stockValue ?? 0;
  const receiptTotal = chartData.reduce((sum, item) => sum + item.receipts, 0);
  const issueTotal = chartData.reduce((sum, item) => sum + item.issues, 0);

  return (
    <Panel>
      <PanelHeader
        divider={false}
        icon={FileBarChart}
        title="Xu hướng nhập - xuất - tồn"
      />
      <div className="h-80 px-3 py-4">
        <ResponsiveContainer height="100%" width="100%">
          <AreaChart data={chartData}>
            <defs>
              <linearGradient
                id="inventoryStockValue"
                x1="0"
                x2="0"
                y1="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#5865e8" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#5865e8" stopOpacity={0.04} />
              </linearGradient>
              <linearGradient
                id="inventoryReceipts"
                x1="0"
                x2="0"
                y1="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.24} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id="inventoryIssues" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.24} />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
            <XAxis
              axisLine={false}
              dataKey="day"
              interval={range === "30d" ? 4 : 0}
              tickLine={false}
              tick={{ fill: "#767682", fontSize: 12, fontWeight: 700 }}
            />
            <YAxis
              axisLine={false}
              tickFormatter={(value) => `${value}tr`}
              tickLine={false}
              tick={{ fill: "#767682", fontSize: 12, fontWeight: 700 }}
              width={42}
            />
            <RechartsTooltip
              formatter={(value, name) => [
                `${formatNumber(Number(value))} triệu`,
                name,
              ]}
            />
            <Area
              dataKey="stockValue"
              fill="url(#inventoryStockValue)"
              name="Giá trị tồn"
              stroke="#5865e8"
              strokeWidth={3}
              type="monotone"
            />
            <Area
              dataKey="receipts"
              fill="url(#inventoryReceipts)"
              name="Nhập kho"
              stroke="#10b981"
              strokeWidth={2.5}
              type="monotone"
            />
            <Area
              dataKey="issues"
              fill="url(#inventoryIssues)"
              name="Xuất kho"
              stroke="#f59e0b"
              strokeWidth={2.5}
              type="monotone"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="grid gap-3 border-t border-outline-variant px-5 py-4 text-xs font-bold text-outline sm:grid-cols-3">
        <ChartLegendItem
          color="#5865e8"
          label="Giá trị tồn"
          value={`${formatNumber(latestStockValue)}tr`}
        />
        <ChartLegendItem
          color="#10b981"
          label={`Nhập ${rangeMeta.shortLabel}`}
          value={`${formatNumber(receiptTotal)}tr`}
        />
        <ChartLegendItem
          color="#f59e0b"
          label={`Xuất ${rangeMeta.shortLabel}`}
          value={`${formatNumber(issueTotal)}tr`}
        />
      </div>
    </Panel>
  );
}
function StockHealthChart({
  summary,
}: {
  summary: Array<{ count: number; label: string; status: StockStatus }>;
}) {
  const chartData = summary.filter((item) => item.count > 0);
  const total = summary.reduce((sum, item) => sum + item.count, 0);

  return (
    <Panel>
      <PanelHeader
        divider={false}
        icon={PackageCheck}
        title="Tình trạng tồn kho"
      />
      <div className="grid gap-4 p-5 lg:grid-cols-[1fr_0.95fr] xl:grid-cols-1 2xl:grid-cols-[1fr_0.95fr]">
        <div className="relative h-56">
          <ResponsiveContainer height="100%" width="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="count"
                innerRadius={58}
                nameKey="label"
                outerRadius={88}
                paddingAngle={3}
                stroke="transparent"
              >
                {chartData.map((item) => (
                  <Cell
                    fill={stockStatusColors[item.status]}
                    key={item.status}
                  />
                ))}
              </Pie>
              <RechartsTooltip
                formatter={(value, name) => [`${value} nguyên liệu`, name]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <p className="text-2xl font-semibold">{total}</p>
              <p className="text-[11px] font-bold uppercase tracking-wide text-outline">
                nguyên liệu
              </p>
            </div>
          </div>
        </div>
        <div className="grid content-center gap-2">
          {summary.map((item) => {
            const percent =
              total > 0 ? Math.round((item.count / total) * 100) : 0;
            return (
              <div
                className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low px-3 py-2"
                key={item.status}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: stockStatusColors[item.status] }}
                  />
                  <span className="truncate text-xs font-bold text-on-surface">
                    {item.label}
                  </span>
                </div>
                <span className="text-xs font-semibold">
                  {item.count} · {percent}%
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

function ChartLegendItem({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[6px] bg-surface-container-low px-3 py-2">
      <span className="flex min-w-0 items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span className="truncate">{label}</span>
      </span>
      <span className="font-semibold text-on-surface">{value}</span>
    </div>
  );
}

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
    <article className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-container-low/50 transition-colors">
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          tone === "danger"
            ? "bg-error-container text-error"
            : "bg-amber-50 text-amber-600",
        )}
      >
        <AlertTriangle className="h-4.5 w-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-on-surface truncate">
          {title}
        </h3>
        <p className="mt-0.5 text-xs font-semibold leading-5 text-outline truncate">
          {body}
        </p>
      </div>
      <ActionButton onClick={onClick} className="shrink-0">
        {cta}
      </ActionButton>
    </article>
  );
}

function IngredientsScreen({
  activeFilter,
  currentUser,
  onCreateIngredient,
  onFilterChange,
  onOpenIngredient,
  onOpenIngredientAction,
}: {
  activeFilter: "all" | StockStatus;
  currentUser: AuthUser;
  onCreateIngredient: (
    payload: CreateIngredientPayload,
  ) => Promise<void> | void;
  onFilterChange: (filter: "all" | StockStatus) => void;
  onOpenIngredient: (ingredient: Ingredient) => void;
  onOpenIngredientAction: (
    ingredient: Ingredient,
    action: "edit" | "delete",
  ) => void;
}) {
  const { ingredients } = useInventoryData();
  const [query, setQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isCreatingIngredient, setIsCreatingIngredient] = useState(false);
  const [page, setPage] = useState(1);
  const normalizedQuery = query.trim().toLowerCase();
  const summary = {
    all: ingredients.length,
    low: ingredients.filter((item) => stockStatus(item) === "low").length,
    out: ingredients.filter((item) => stockStatus(item) === "out").length,
    overstock: ingredients.filter((item) => stockStatus(item) === "overstock")
      .length,
  };
  const filterOptions = [
    { id: "all" as const, label: "Tất cả", count: summary.all },
    { id: "low" as const, label: "Sắp hết", count: summary.low },
    { id: "out" as const, label: "Hết hàng", count: summary.out },
    { id: "overstock" as const, label: "Dư tồn", count: summary.overstock },
  ];
  const activeFilterLabel =
    filterOptions.find((option) => option.id === activeFilter)?.label ??
    "Tất cả";
  const canManageIngredients =
    currentUser.role === "admin" ||
    currentUser.permissions?.includes("inventory.manage") === true;
  const filtered = ingredients.filter((item) => {
    const haystack = [
      item.name,
      item.sku,
      item.category,
      item.location,
      item.supplier,
      stockStatusMeta(stockStatus(item)).label,
    ]
      .join(" ")
      .toLowerCase();
    const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
    const matchesStatus =
      activeFilter === "all" || stockStatus(item) === activeFilter;
    return matchesQuery && matchesStatus;
  });
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paginatedIngredients = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [activeFilter, normalizedQuery]);

  if (isCreatingIngredient) {
    return (
      <CreateIngredientPage
        onBack={() => setIsCreatingIngredient(false)}
        onSubmit={onCreateIngredient}
      />
    );
  }

  return (
    <PageShell
      title="Nguyên liệu"
      actions={
        <ActionButton
          onClick={() => setIsCreatingIngredient(true)}
          variant="primary"
        >
          Thêm nguyên liệu
        </ActionButton>
      }
    >
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniSummary label="Tổng nguyên liệu" value={summary.all} />
        <MiniSummary label="Sắp hết" value={summary.low} tone="warning" />
        <MiniSummary label="Hết hàng" value={summary.out} tone="danger" />
        <MiniSummary label="Dư tồn" value={summary.overstock} tone="info" />
      </section>

      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={setQuery}
            placeholder="Tìm nguyên liệu, mã hàng..."
            actions={
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
                <div className="relative w-full sm:w-auto">
                  <IconButton
                    aria-expanded={isFilterOpen}
                    aria-haspopup="menu"
                    className={
                      activeFilter !== "all" ? "text-primary" : undefined
                    }
                    label={
                      activeFilter !== "all"
                        ? `Bộ lọc: ${activeFilterLabel}`
                        : "Bộ lọc"
                    }
                    onClick={() => setIsFilterOpen((current) => !current)}
                    variant="ghost"
                  >
                    <Filter className="h-4 w-4" />
                  </IconButton>
                  {isFilterOpen && (
                    <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-max min-w-[148px] overflow-hidden rounded-[6px] border border-outline-variant bg-surface-container-lowest py-1 shadow-(--shadow-level-2)">
                      {filterOptions.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            onFilterChange(option.id);
                            setIsFilterOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-xs font-semibold transition-colors hover:bg-surface-container-low",
                            activeFilter === option.id
                              ? "bg-sidebar-active-bg text-sidebar-active-text"
                              : "text-on-surface",
                          )}
                        >
                          <span>{option.label}</span>
                          <span className="rounded-[4px] bg-surface-container-low px-1.5 py-0.5 text-[11px] font-medium text-outline">
                            {option.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            }
          />
        </div>

        <div className="px-3 pb-5 pt-3">
          <PaginatedTableShell
            currentPage={currentPage}
            onPageChange={setPage}
            pageCount={pageCount}
          >
            <IngredientsTable
              canManageIngredients={canManageIngredients}
              ingredients={paginatedIngredients}
              onOpenIngredient={onOpenIngredient}
              onOpenIngredientAction={onOpenIngredientAction}
            />
          </PaginatedTableShell>
        </div>
      </Panel>
    </PageShell>
  );
}

function MiniSummary({
  label,
  tone = "good",
  value,
}: {
  label: string;
  tone?: "good" | "warning" | "danger" | "info";
  value: number | string;
}) {
  return (
    <article className="rounded-[6px] border border-outline-variant bg-surface-container-lowest px-5 py-4 shadow-(--shadow-level-1)">
      <p className="text-xs font-bold text-outline">{label}</p>
      <p
        className={cn(
          "mt-2 text-lg font-semibold",
          tone === "good" && "text-on-surface",
          tone === "warning" && "text-amber-600",
          tone === "danger" && "text-error",
          tone === "info" && "text-primary",
        )}
      >
        {value}
      </p>
    </article>
  );
}

function getPackagingMeta(ingredient: Ingredient) {
  const preferredProduct =
    ingredient.supplierProducts?.find((p) => p.isPreferred) ??
    ingredient.supplierProducts?.[0];
  const hasInnerPack = Boolean(
    preferredProduct &&
      preferredProduct.innerUnit &&
      preferredProduct.unitsPerPurchase > 1 &&
      preferredProduct.innerUnit !== ingredient.purchaseUnit,
  );
  const hasPackaging = Boolean(
    (ingredient.packToBaseFactor > 1 &&
      ingredient.purchaseUnit &&
      ingredient.purchaseUnit !== ingredient.unit) ||
      hasInnerPack,
  );
  const displayStock = hasPackaging
    ? ingredient.purchaseCurrentStock
    : ingredient.currentStock;
  const displayUnit = hasPackaging
    ? ingredient.purchaseUnit
    : ingredient.unit;
  const displayUnitCost = hasPackaging
    ? ingredient.purchaseUnitCost
    : ingredient.unitCost;
  const displayLastCost = hasPackaging
    ? ingredient.purchaseLastCost
    : ingredient.lastPurchaseCost;

  let subStockText: string | null = null;
  let subPriceText: string | null = null;

  if (hasInnerPack && preferredProduct?.innerUnit) {
    const totalInner = displayStock * preferredProduct.unitsPerPurchase;
    subStockText = `= ${formatNumber(totalInner)} ${preferredProduct.innerUnit}`;
    const pricePerInner = Math.round(
      displayUnitCost / preferredProduct.unitsPerPurchase,
    );
    subPriceText = `≈ ${formatVnd(pricePerInner)}/${preferredProduct.innerUnit}`;
  } else if (hasPackaging && ingredient.packToBaseFactor > 1) {
    const totalBase = displayStock * ingredient.packToBaseFactor;
    subStockText = `= ${formatNumber(totalBase)} ${ingredient.unit}`;
    const pricePerBase = Math.round(
      displayUnitCost / ingredient.packToBaseFactor,
    );
    subPriceText = `≈ ${formatVnd(pricePerBase)}/${ingredient.unit}`;
  }

  return {
    preferredProduct,
    hasInnerPack,
    hasPackaging,
    displayStock,
    displayUnit,
    displayUnitCost,
    displayLastCost,
    subStockText,
    subPriceText,
  };
}

function IngredientsTable({
  canManageIngredients,
  ingredients: rows,
  onOpenIngredient,
  onOpenIngredientAction,
}: {
  canManageIngredients: boolean;
  ingredients: Ingredient[];
  onOpenIngredient: (ingredient: Ingredient) => void;
  onOpenIngredientAction: (
    ingredient: Ingredient,
    action: "edit" | "delete",
  ) => void;
}) {
  const columnWidths = canManageIngredients
    ? ["23%", "13%", "16%", "13%", "15%", "11%", "9%"]
    : ["26%", "14%", "18%", "14%", "16%", "12%"];

  return (
    <table className="w-full min-w-0 table-fixed text-left">
      <colgroup>
        {columnWidths.map((width, index) => (
          <col key={`${width}-${index}`} style={{ width }} />
        ))}
      </colgroup>
      <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
        <tr>
          {[
            "Nguyên liệu",
            "Nhóm",
            "Tồn tổng",
            "Giá vốn BQ",
            "Giá nhập gần nhất",
            "Tổng giá trị",
            ...(canManageIngredients ? ["Thao tác"] : []),
          ].map((label) => (
            <th
              className={cn(
                "overflow-hidden px-5 py-4",
                label === "Thao tác" && "px-3",
              )}
              key={label}
            >
              <span
                className="block whitespace-nowrap truncate leading-4"
                title={label}
              >
                {label}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-outline-variant text-[13px] font-semibold text-on-surface">
        {rows.map((item) => {
          const {
            displayUnit,
            displayUnitCost,
            displayLastCost,
            subPriceText,
          } = getPackagingMeta(item);

          return (
            <tr
              key={item.id}
              className="cursor-pointer bg-surface-container-lowest transition-colors hover:bg-surface-container-low/70"
              onClick={() => onOpenIngredient(item)}
            >
              <td className="overflow-hidden px-5 py-4 align-middle">
                <span
                  className="block truncate whitespace-nowrap font-semibold"
                  title={item.name}
                >
                  {item.name}
                </span>
                <span className="mt-1 flex min-w-0 items-center gap-2 overflow-hidden text-xs font-semibold text-outline">
                  <span className="font-mono text-[11px] text-outline/80">
                    {item.sku}
                  </span>
                  <span>·</span>
                  <span className="flex min-w-0 items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span
                      className="min-w-0 truncate whitespace-nowrap"
                      title={item.location}
                    >
                      {item.location}
                    </span>
                  </span>
                </span>
              </td>
              <td className="overflow-hidden px-5 py-4 align-middle">
                <span
                  className="block truncate whitespace-nowrap"
                  title={item.category}
                >
                  {item.category}
                </span>
              </td>
              <td className="overflow-hidden px-5 py-4 align-middle">
                <StockLevel ingredient={item} />
              </td>
              <td className="overflow-hidden px-5 py-4 align-middle">
                <span className="block truncate whitespace-nowrap">
                  {formatVnd(displayUnitCost)}/{displayUnit}
                </span>
                {subPriceText && (
                  <span className="mt-0.5 block text-[11px] font-normal text-outline truncate">
                    {subPriceText}
                  </span>
                )}
              </td>
              <td className="overflow-hidden px-5 py-4 align-middle">
                <span className="block truncate whitespace-nowrap">
                  {displayLastCost > 0
                    ? `${formatVnd(displayLastCost)}/${displayUnit}`
                    : "—"}
                </span>
                <PriceChangeHint
                  ingredient={item}
                  displayLastCost={displayLastCost}
                  displayUnit={displayUnit}
                />
              </td>
              <td className="overflow-hidden px-5 py-4 align-middle whitespace-nowrap">
                {formatVnd(item.currentStock * item.unitCost)}
              </td>
              {canManageIngredients && (
                <td className="overflow-hidden px-3 py-4 align-middle">
                  <div className="flex items-center gap-1 whitespace-nowrap">
                    <IconButton
                      label={`Sửa ${item.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenIngredientAction(item, "edit");
                      }}
                      variant="ghost"
                    >
                      <Pencil className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      label={`Xóa ${item.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenIngredientAction(item, "delete");
                      }}
                      tone="danger"
                      variant="ghost"
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </td>
              )}
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td
              colSpan={canManageIngredients ? 7 : 6}
              className="px-5 py-12 text-center text-outline"
            >
              <p className="text-sm font-bold text-on-surface">
                Không tìm thấy nguyên liệu nào
              </p>
              <p className="mt-1 text-xs">
                Thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc
              </p>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function PriceChangeHint({
  ingredient,
  displayLastCost,
  displayUnit,
}: {
  ingredient: Ingredient;
  displayLastCost?: number;
  displayUnit?: string;
}) {
  const latestCost = displayLastCost ?? ingredient.lastPurchaseCost;
  const change = ingredient.latestPurchaseChangePercent;
  if (latestCost <= 0) return null;

  if (change === null || Math.abs(change) < 0.05) {
    return (
      <span
        className="mt-0.5 block truncate whitespace-nowrap text-[11px] font-medium text-outline"
        title="Giá nhập gần nhất ổn định"
      >
        Giá ổn định
      </span>
    );
  }

  const isIncrease = change > 0;
  const Icon = isIncrease ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-[11px] font-semibold",
        isIncrease ? "text-error" : "text-success",
      )}
      title={`Giá nhập gần nhất ${isIncrease ? "tăng" : "giảm"} ${Math.abs(change).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% so với lần nhập trước`}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">
        {isIncrease ? "+" : ""}
        {change.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% ·{" "}
        {formatVnd(latestCost)}
      </span>
    </span>
  );
}

function CriticalStockTable({
  onOpenIngredient,
}: {
  onOpenIngredient: (ingredient: Ingredient) => void;
}) {
  const { ingredients } = useInventoryData();
  const critical = ingredients
    .filter((item) => stockStatus(item) !== "healthy")
    .slice(0, 5);
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full table-fixed text-left">
        <colgroup>
          <col className="w-[38%]" />
          <col className="w-[42%]" />
          <col className="w-[20%]" />
        </colgroup>
        <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
          <tr>
            <th className="px-5 py-3.5">Nguyên liệu</th>
            <th className="px-5 py-3.5">Mức tồn</th>
            <th className="px-5 py-3.5 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
          {critical.map((item) => (
            <tr
              key={item.id}
              className="hover:bg-surface-container-low/50 transition-colors"
            >
              <td className="px-5 py-3.5">
                <span
                  className="block font-semibold text-on-surface truncate"
                  title={item.name}
                >
                  {item.name}
                </span>
                <span className="text-xs font-semibold text-outline truncate block">
                  {item.category}
                </span>
              </td>
              <td className="px-5 py-3.5">
                <StockLevel ingredient={item} />
              </td>
              <td className="px-5 py-3.5 text-right">
                <ActionButton onClick={() => onOpenIngredient(item)}>
                  Xử lý
                </ActionButton>
              </td>
            </tr>
          ))}
          {critical.length === 0 && (
            <tr>
              <td
                colSpan={3}
                className="px-5 py-8 text-center text-sm font-semibold text-outline"
              >
                Không có nguyên liệu nào cần chú ý.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function StockLevel({ ingredient }: { ingredient: Ingredient }) {
  const status = stockStatus(ingredient);
  const meta = stockStatusMeta(status);
  const { displayStock, displayUnit, subStockText } = getPackagingMeta(ingredient);

  const lowStockThreshold = Math.max(0, ingredient.minStock);
  const percent = Math.min(
    100,
    lowStockThreshold > 0
      ? Math.max(0, (ingredient.currentStock / lowStockThreshold) * 100)
      : ingredient.currentStock > 0
        ? 100
        : 0,
  );
  return (
    <div className="overflow-hidden">
      <div className="mb-1.5 flex items-center justify-between gap-2 whitespace-nowrap">
        <span className="shrink-0 text-xs font-bold text-on-surface">
          {formatNumber(displayStock)} {displayUnit}
        </span>
        <span
          className={cn("truncate text-right text-[11px] font-bold", meta.text)}
        >
          {meta.label}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            meta.bar,
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      {subStockText ? (
        <p className="mt-1 truncate whitespace-nowrap text-[11px] font-normal text-outline">
          {subStockText}
        </p>
      ) : lowStockThreshold > 0 ? (
        <p
          className="mt-1 truncate whitespace-nowrap text-[11px] font-semibold text-outline"
          title={`Cảnh báo khi còn từ ${formatNumber(lowStockThreshold)} ${ingredient.unit} trở xuống`}
        >
          Tối thiểu: {formatNumber(lowStockThreshold)} {ingredient.unit}
        </p>
      ) : null}
    </div>
  );
}

function purchaseOrderTotal(order: PurchaseOrder) {
  return order.lines.reduce(
    (sum, line) => sum + line.orderedQty * line.unitCost,
    0,
  );
}

function receivedOrderTotal(order: PurchaseOrder) {
  return order.lines.reduce(
    (sum, line) => sum + line.receivedQty * line.unitCost,
    0,
  );
}

function supplierOrderStatusMeta(status: string) {
  const map: Record<string, { label: string; badge: string }> = {
    draft: { label: "Nháp", badge: "badge-secondary" },
    sent: { label: "Đã gửi NCC", badge: "badge-info" },
    viewed: { label: "NCC đã xem", badge: "badge-info" },
    confirmed: { label: "NCC xác nhận", badge: "badge-success" },
    partially_confirmed: { label: "Xác nhận một phần", badge: "badge-warning" },
    rejected: { label: "NCC từ chối", badge: "badge-destructive" },
    received: { label: "Đã nhập kho", badge: "badge-success" },
    cancelled: { label: "Đã hủy", badge: "badge-destructive" },
  };
  return map[status] ?? { label: status, badge: "badge-secondary" };
}

function formatDateTime(value?: string | null) {
  if (!value) return "Chưa hẹn";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function SupplierOrdersScreen() {
  const { ingredients, suppliers, units, warehouses } = useInventoryData();
  const [orders, setOrders] = useState<SupplierOrderDto[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<SupplierOrderDto | null>(
    null,
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = async (selectedId?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const loadedOrders = await listPurchaseOrders();
      setOrders(loadedOrders);
      setSelectedOrder(
        loadedOrders.find((order) => order.id === selectedId) ??
          loadedOrders[0] ??
          null,
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tải đơn mua NCC.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  const createOrder = async (payload: {
    supplierId: string;
    warehouseId: string;
    neededAt: string;
    note: string;
    lines: Array<{
      ingredientId: string;
      ingredientName: string;
      categoryName: string;
      unitId: string;
      unitName: string;
      orderedQty: number;
      proposedUnitPrice: number;
      note: string;
    }>;
  }) => {
    const supplier = suppliers.find((item) => item.id === payload.supplierId);
    const created = await createPurchaseOrder({
      supplier_id: payload.supplierId,
      supplier_name: supplier?.name,
      warehouse_id: payload.warehouseId,
      needed_at: payload.neededAt,
      source_channel: "internal",
      note: payload.note || null,
      lines: payload.lines.map((line) => {
        const ingredient = ingredients.find(
          (item) => item.id === line.ingredientId,
        );
        return {
          ingredient_id: line.ingredientId || null,
          ingredient_name: ingredient?.name || line.ingredientName || null,
          category_name: ingredient?.category || line.categoryName || null,
          ordered_qty: line.orderedQty,
          unit_id: line.unitId || ingredient?.unitId || null,
          unit_name: line.unitName || ingredient?.unit || null,
          proposed_unit_price: line.proposedUnitPrice,
          note: line.note || null,
        };
      }),
    });
    setIsCreateOpen(false);
    await loadOrders(created.id);
  };

  const totalWaitingValue = orders
    .filter((order) => !["received", "cancelled"].includes(order.status))
    .reduce((sum, order) => sum + order.total_ordered, 0);
  const waitingCount = orders.filter((order) =>
    ["draft", "sent", "viewed"].includes(order.status),
  ).length;
  const confirmedCount = orders.filter((order) =>
    ["confirmed", "partially_confirmed"].includes(order.status),
  ).length;

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          helper="PO nội bộ"
          icon={ShoppingCart}
          label="Tổng đơn NCC"
          tone="info"
          value={orders.length.toString()}
        />
        <MetricCard
          helper="Cần NCC phản hồi"
          icon={AlertTriangle}
          label="Chờ NCC"
          tone="warning"
          value={waitingCount.toString()}
        />
        <MetricCard
          helper="Có thể nhận hàng"
          icon={CheckCircle2}
          label="Đã xác nhận"
          tone="good"
          value={confirmedCount.toString()}
        />
        <MetricCard
          helper="Chưa ghi sổ GRN"
          icon={Calculator}
          label="Giá trị chờ nhập"
          tone="info"
          value={formatVnd(totalWaitingValue)}
        />
      </div>

      {error && (
        <div className="rounded-lg bg-error-container px-4 py-3 text-xs font-bold text-error">
          {error}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <Panel>
          <PanelHeader
            action={
              <ActionButton onClick={() => setIsCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Tạo đơn NCC
              </ActionButton>
            }
            title="Đơn mua nhà cung cấp"
          />
          <div className="p-5">
            <div className="overflow-x-auto rounded-[6px] border border-outline-variant">
              <table className="min-w-[760px] w-full">
                <thead className="bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
                  <tr>
                    <th className="px-5 py-4 text-left">PO</th>
                    <th className="px-5 py-4 text-left">NCC</th>
                    <th className="px-5 py-4 text-left">Cần giao</th>
                    <th className="px-5 py-4 text-left">Giá trị</th>
                    <th className="px-5 py-4 text-left">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-sm">
                  {orders.map((order) => {
                    const status = supplierOrderStatusMeta(order.status);
                    return (
                      <tr
                        key={order.id}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-surface-container-low",
                          selectedOrder?.id === order.id &&
                            "bg-sidebar-active-bg",
                        )}
                        onClick={() => setSelectedOrder(order)}
                      >
                        <td className="px-5 py-4 font-semibold">
                          {order.order_no}
                        </td>
                        <td className="px-5 py-4 font-bold">
                          {order.supplier_name}
                        </td>
                        <td className="px-5 py-4 font-semibold text-outline">
                          {formatDateTime(order.needed_at)}
                        </td>
                        <td className="px-5 py-4 font-semibold">
                          {formatVnd(
                            order.total_confirmed || order.total_ordered,
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <span className={cn("badge", status.badge)}>
                            {status.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {!orders.length && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-12 text-center text-sm font-bold text-outline"
                      >
                        {isLoading
                          ? "Đang tải đơn NCC..."
                          : "Chưa có đơn mua NCC."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>

        <Panel>
          {selectedOrder ? (
            <SupplierOrderDetail order={selectedOrder} />
          ) : (
            <div className="flex min-h-[420px] items-center justify-center text-center">
              <div>
                <PackageCheck className="mx-auto h-10 w-10 text-primary" />
                <h2 className="mt-3 text-lg font-semibold">Chưa chọn đơn</h2>
                <p className="mt-1 text-sm font-semibold text-outline">
                  Tạo PO nội bộ để theo dõi yêu cầu nhập hàng.
                </p>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <CreatePurchaseOrderDrawer
        ingredients={ingredients}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={createOrder}
        open={isCreateOpen}
        suppliers={suppliers}
        units={units}
        warehouses={warehouses}
      />
    </>
  );
}

function SupplierOrderDetail({ order }: { order: SupplierOrderDto }) {
  const status = supplierOrderStatusMeta(order.status);

  return (
    <>
      <PanelHeader title={`Chi tiết ${order.order_no}`} />
      <div className="grid gap-5 p-5">
        <div className="grid gap-4 rounded-[6px] bg-surface-container-low p-5 sm:grid-cols-3">
          <OrderInfoBlock label="Nhà cung cấp" value={order.supplier_name} />
          <OrderInfoBlock
            label="Cần giao"
            value={formatDateTime(order.needed_at)}
          />
          <OrderInfoBlock
            label="Kho nhận"
            value={order.warehouse_name || "Kho chính"}
          />
          <OrderInfoBlock label="Trạng thái" value={status.label} />
          <OrderInfoBlock
            label="Tổng đặt"
            value={formatVnd(order.total_ordered)}
          />
          <OrderInfoBlock
            label="Tổng NCC xác nhận"
            value={formatVnd(order.total_confirmed || order.total_ordered)}
          />
        </div>

        <div className="overflow-x-auto rounded-[6px] border border-outline-variant">
          <table className="min-w-[780px] w-full">
            <thead className="bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-4 text-left">Nguyên liệu</th>
                <th className="px-5 py-4 text-left">Đặt</th>
                <th className="px-5 py-4 text-left">NCC xác nhận</th>
                <th className="px-5 py-4 text-left">Đơn giá</th>
                <th className="px-5 py-4 text-left">Ghi chú NCC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {order.lines.map((line) => (
                <tr key={line.id}>
                  <td className="px-5 py-4">
                    <span className="block font-semibold">
                      {line.ingredient_name}
                    </span>
                    {line.category_name && (
                      <span className="mt-1 block text-xs font-semibold text-outline">
                        {line.category_name}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 font-bold">
                    {formatNumber(line.ordered_qty)} {line.unit_symbol}
                  </td>
                  <td className="px-5 py-4 font-bold">
                    {formatNumber(line.confirmed_qty ?? line.ordered_qty)}{" "}
                    {line.unit_symbol}
                  </td>
                  <td className="px-5 py-4 font-bold">
                    {formatVnd(
                      line.confirmed_unit_price ?? line.proposed_unit_price,
                    )}
                    /{line.unit_symbol}
                  </td>
                  <td className="px-5 py-4 font-semibold text-outline">
                    {line.supplier_note || line.note || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function OrderInfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-outline">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}

interface PurchaseOrderLineDraft {
  ingredientId: string;
  ingredientName: string;
  categoryName: string;
  unitId: string;
  unitName: string;
  note: string;
  orderedQty: string;
  proposedUnitPrice: string;
}

const PURCHASE_ITEM_CATEGORIES = [
  { value: "Thịt", label: "Thịt" },
  { value: "Hải sản", label: "Cá & hải sản" },
  { value: "Rau", label: "Rau củ & rau thơm" },
  { value: "Đồ uống", label: "Nước & đồ uống" },
  { value: "Sữa", label: "Sữa, bơ & kem" },
  { value: "Trứng", label: "Trứng" },
  { value: "Khô", label: "Đồ khô" },
  { value: "Gia vị", label: "Gia vị" },
  { value: "Bao bì", label: "Bao bì" },
  { value: "Khác", label: "Khác" },
];

function emptyPurchaseOrderLine(): PurchaseOrderLineDraft {
  return {
    ingredientId: "",
    ingredientName: "",
    categoryName: "",
    unitId: "",
    unitName: "",
    note: "",
    orderedQty: "1",
    proposedUnitPrice: "0",
  };
}

function CreatePurchaseOrderDrawer({
  ingredients,
  onClose,
  onSubmit,
  open,
  suppliers,
  units,
  warehouses,
}: {
  ingredients: Ingredient[];
  onClose: () => void;
  onSubmit: (payload: {
    supplierId: string;
    warehouseId: string;
    neededAt: string;
    note: string;
    lines: Array<{
      ingredientId: string;
      ingredientName: string;
      categoryName: string;
      unitId: string;
      unitName: string;
      orderedQty: number;
      proposedUnitPrice: number;
      note: string;
    }>;
  }) => Promise<void>;
  open: boolean;
  suppliers: Supplier[];
  units: UnitDto[];
  warehouses: WarehouseDto[];
}) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || "");
  const [neededDate, setNeededDate] = useState(dateInputValue());
  const [neededTime, setNeededTime] = useState(timeInputValue());
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<PurchaseOrderLineDraft[]>([
    emptyPurchaseOrderLine(),
  ]);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const nextSupplier = suppliers[0];
    setSupplierId(nextSupplier?.id || "");
    setWarehouseId(warehouses[0]?.id || "");
    setNeededDate(dateInputValue());
    setNeededTime(timeInputValue());
    setNote("");
    setError("");
    setLines([emptyPurchaseOrderLine()]);
  }, [ingredients, open, suppliers, warehouses]);

  if (!open) return null;

  const availableIngredients = ingredients;
  const categoryOptions = [
    ...PURCHASE_ITEM_CATEGORIES,
    ...Array.from(new Set(ingredients.map((item) => item.category)))
      .filter(
        (category) =>
          category &&
          !PURCHASE_ITEM_CATEGORIES.some((option) => option.value === category),
      )
      .map((category) => ({ value: category, label: category })),
  ];

  const updateLine = (
    index: number,
    field: keyof PurchaseOrderLineDraft,
    value: string,
  ) => {
    setLines((current) =>
      current.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        if (field === "ingredientName") {
          const normalizedValue = normalizeSearchText(value.trim());
          const ingredient = ingredients.find(
            (item) => normalizeSearchText(item.name) === normalizedValue,
          );
          return {
            ...line,
            ingredientId: ingredient?.id || "",
            ingredientName: value,
            categoryName:
              ingredient?.category ||
              (line.ingredientId ? "" : line.categoryName),
            unitId:
              ingredient?.unitId || (line.ingredientId ? "" : line.unitId),
            unitName:
              ingredient?.unit || (line.ingredientId ? "" : line.unitName),
            proposedUnitPrice: ingredient
              ? String(ingredient.unitCost || 0)
              : line.ingredientId
                ? "0"
                : line.proposedUnitPrice,
          };
        }
        if (field === "unitId") {
          const unit = units.find((item) => item.id === value);
          return {
            ...line,
            unitId: value,
            unitName: unit?.symbol || "",
          };
        }
        return { ...line, [field]: value };
      }),
    );
    setError("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedLines = lines
      .map((line) => ({
        ingredientId: line.ingredientId,
        ingredientName: line.ingredientName.trim(),
        categoryName: line.categoryName.trim(),
        unitId: line.unitId,
        unitName: line.unitName.trim(),
        note: line.note.trim(),
        orderedQty: parseQuantityInput(line.orderedQty),
        proposedUnitPrice: Number(line.proposedUnitPrice),
      }))
      .filter((line) => line.ingredientId || line.ingredientName);

    if (!supplierId) {
      setError("Vui lòng chọn NCC.");
      return;
    }
    if (!warehouseId) {
      setError("Vui lòng chọn kho nhận.");
      return;
    }
    if (
      !parsedLines.length ||
      parsedLines.some(
        (line) =>
          !Number.isFinite(line.orderedQty) ||
          line.orderedQty <= 0 ||
          (!line.ingredientId && !line.ingredientName) ||
          !line.categoryName ||
          !line.unitId ||
          !Number.isFinite(line.proposedUnitPrice) ||
          line.proposedUnitPrice < 0,
      )
    ) {
      setError(
        "Mỗi dòng cần có tên hàng, phân loại, đơn vị, số lượng > 0 và đơn giá hợp lệ.",
      );
      return;
    }

    setIsSaving(true);
    try {
      await onSubmit({
        supplierId,
        warehouseId,
        neededAt: localDateTimeIso(neededDate, neededTime),
        note,
        lines: parsedLines,
      });
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tạo đơn NCC.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-30 bg-background text-on-surface">
      <form onSubmit={submit} className="flex h-full w-full flex-col">
        <header className="sticky top-0 z-10 border-b border-outline-variant bg-surface-container-lowest/90 shadow-(--shadow-level-1) backdrop-blur-md">
          <div className="flex w-full items-start justify-between gap-4 p-4">
            <h2 className="text-xl font-semibold">Tạo đơn mua NCC</h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] p-2 text-outline hover:bg-surface-container-low"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex w-full flex-col gap-5 p-4">
            <div className="grid gap-4 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-5 sm:grid-cols-2">
              <Field label="Nhà cung cấp">
                <SelectInput
                  value={supplierId}
                  onChange={(event) => {
                    const nextSupplierId = event.target.value;
                    setSupplierId(nextSupplierId);
                    setLines([emptyPurchaseOrderLine()]);
                  }}
                  className="h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                >
                  {suppliers.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Kho nhận">
                <SelectInput
                  value={warehouseId}
                  onChange={(event) => setWarehouseId(event.target.value)}
                  className="h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                >
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Ngày cần giao">
                <input
                  type="date"
                  value={neededDate}
                  onChange={(event) => setNeededDate(event.target.value)}
                  className="h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                />
              </Field>
              <Field label="Giờ cần giao">
                <input
                  type="time"
                  value={neededTime}
                  onChange={(event) => setNeededTime(event.target.value)}
                  className="h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                />
              </Field>
              <Field className="sm:col-span-2" label="Ghi chú">
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Yêu cầu giao hàng, ca nhận, điều kiện..."
                  className="h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                />
              </Field>
            </div>

            <div className="rounded-[6px] border border-outline-variant bg-surface-container-lowest p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold">Dòng nguyên liệu</h3>
                <button
                  type="button"
                  onClick={() =>
                    setLines((current) => [
                      ...current,
                      emptyPurchaseOrderLine(),
                    ])
                  }
                  className="flex h-9 items-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Thêm dòng
                </button>
              </div>
              <div className="grid gap-3">
                {lines.map((line, index) => {
                  return (
                    <div
                      className="grid gap-3 rounded-lg border border-outline-variant p-3 lg:grid-cols-[1.35fr_0.8fr_1fr_0.8fr_auto]"
                      key={`${line.ingredientId}-${index}`}
                    >
                      <Field label="Nguyên liệu">
                        <input
                          list={`purchase-order-ingredients-${index}`}
                          value={line.ingredientName}
                          onChange={(event) =>
                            updateLine(
                              index,
                              "ingredientName",
                              event.target.value,
                            )
                          }
                          placeholder="Nhập hoặc chọn nguyên liệu..."
                          className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                        />
                        <datalist id={`purchase-order-ingredients-${index}`}>
                          {availableIngredients.map((item) => (
                            <option
                              key={item.id}
                              value={item.name}
                              label={`${item.unit} - ${item.supplier}`}
                            />
                          ))}
                        </datalist>
                      </Field>
                      <Field label="Phân loại">
                        <SelectInput
                          value={line.categoryName}
                          onChange={(event) =>
                            updateLine(
                              index,
                              "categoryName",
                              event.target.value,
                            )
                          }
                          className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                        >
                          <option value="">Chọn phân loại</option>
                          {categoryOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </SelectInput>
                      </Field>
                      <Field label="Số lượng / Đơn vị">
                        <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-2">
                          <input
                            value={line.orderedQty}
                            onChange={(event) =>
                              updateLine(
                                index,
                                "orderedQty",
                                event.target.value,
                              )
                            }
                            className="h-10 min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                          />
                          <SelectInput
                            value={line.unitId}
                            onChange={(event) =>
                              updateLine(index, "unitId", event.target.value)
                            }
                            className="h-10 min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-sm font-bold"
                          >
                            <option value="">Đơn vị</option>
                            {units.map((unit) => (
                              <option key={unit.id} value={unit.id}>
                                {unit.symbol}
                              </option>
                            ))}
                          </SelectInput>
                        </div>
                      </Field>
                      <Field
                        label={`Đơn giá${line.unitName ? ` / ${line.unitName}` : ""}`}
                      >
                        <input
                          value={line.proposedUnitPrice}
                          onChange={(event) =>
                            updateLine(
                              index,
                              "proposedUnitPrice",
                              event.target.value,
                            )
                          }
                          className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                        />
                      </Field>
                      <button
                        type="button"
                        onClick={() =>
                          setLines((current) =>
                            current.length === 1
                              ? current
                              : current.filter(
                                  (_, lineIndex) => lineIndex !== index,
                                ),
                          )
                        }
                        className="self-end rounded-lg border border-outline-variant p-2 text-outline hover:text-error"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <Field className="lg:col-span-5" label="Ghi chú dòng">
                        <input
                          value={line.note}
                          onChange={(event) =>
                            updateLine(index, "note", event.target.value)
                          }
                          placeholder="Quy cách, chất lượng, thay thế..."
                          className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-bold"
                        />
                      </Field>
                    </div>
                  );
                })}
                <div className="rounded-lg bg-secondary-container px-4 py-3 text-sm font-bold text-on-secondary-container">
                  Tên hàng có thể nhập tự do. Phân loại và đơn vị giúp NCC hiểu
                  đúng yêu cầu và hỗ trợ liên kết kho khi nhận hàng.
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-error-container px-4 py-3 text-sm font-bold text-error">
                {error}
              </div>
            )}
          </div>
        </div>

        <footer className="border-t border-outline-variant bg-surface-container-lowest/95 shadow-[0_-8px_24px_rgba(15,23,42,0.04)] backdrop-blur-md">
          <div className="flex w-full justify-end gap-3 p-4">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-[6px] border border-outline-variant px-5 text-sm font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="h-11 rounded-[6px] bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-60"
            >
              {isSaving ? "Đang tạo..." : "Tạo đơn NCC"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}

function StockReceiptsScreen({ currentUser }: { currentUser: AuthUser }) {
  const { purchaseOrders: receiptOrders, refresh } = useInventoryData();
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(
    null,
  );
  const [isQuickReceiptOpen, setIsQuickReceiptOpen] = useState(false);
  const [isReceiptFilterOpen, setIsReceiptFilterOpen] = useState(false);
  const [receiptPage, setReceiptPage] = useState(1);
  const [receiptSearch, setReceiptSearch] = useState("");
  const [receiptStatusFilter, setReceiptStatusFilter] =
    useState<MovementStatusFilter>("all");
  const [postingOrderId, setPostingOrderId] = useState<string | null>(null);
  const [reversingOrderId, setReversingOrderId] = useState<string | null>(null);
  const [updatingDraftId, setUpdatingDraftId] = useState<string | null>(null);
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const selectedReceipt =
    receiptOrders.find((order) => order.id === selectedReceiptId) ?? null;
  const draftReceiptCount = receiptOrders.filter(
    (order) => order.status === "Nháp",
  ).length;
  const postedReceiptCount = receiptOrders.filter(
    (order) => order.status === "Hoàn tất",
  ).length;
  const qualityCheckCount = receiptOrders.filter((order) =>
    order.lines.some((line) => line.quality === "Cần kiểm"),
  ).length;
  const normalizedReceiptSearch = receiptSearch.trim().toLocaleLowerCase("vi");
  const filteredReceipts = receiptOrders.filter((order) => {
    if (
      receiptStatusFilter !== "all" &&
      order.statusCode !== receiptStatusFilter
    ) {
      return false;
    }
    if (!normalizedReceiptSearch) return true;
    return [
      order.id,
      order.invoiceNo,
      order.supplier,
      order.warehouse,
      order.receiver,
      order.status,
    ].some((value) =>
      value.toLocaleLowerCase("vi").includes(normalizedReceiptSearch),
    );
  });
  const receiptPageSize = 15;
  const receiptPageCount = Math.max(
    1,
    Math.ceil(filteredReceipts.length / receiptPageSize),
  );
  const currentReceiptPage = Math.min(receiptPage, receiptPageCount);
  const visibleReceipts = filteredReceipts.slice(
    (currentReceiptPage - 1) * receiptPageSize,
    currentReceiptPage * receiptPageSize,
  );

  useEffect(() => {
    setReceiptPage(1);
  }, [receiptSearch, receiptStatusFilter]);

  const handleCreateQuickReceipt = async (payload: QuickStockDocumentDraft) => {
    await createStockDocument({
      document_type: "receipt",
      warehouse_id: payload.warehouseId,
      partner_name: payload.partnerName,
      occurred_at: payload.occurredAt,
      reference_type: payload.referenceNo ? "purchase_invoice" : null,
      reference_id: payload.referenceNo,
      reason_code: payload.reasonCode,
      reason: payload.reason,
      note: payload.note,
      created_by: payload.createdBy,
      posted_by: payload.postedBy,
      post_now: false,
      idempotency_key: `receipt-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`,
      lines: payload.lines.map((line) => ({
        ingredient_id: line.ingredientId,
        ingredient_name: line.ingredientName ?? null,
        category_name: line.categoryName ?? null,
        quantity: line.quantity,
        base_unit_id: line.baseUnitId ?? null,
        source_unit_id: line.sourceUnitId ?? null,
        source_quantity: line.sourceQuantity ?? null,
        conversion_factor: line.conversionFactor ?? 1,
        package_inner_unit_id: line.packageInnerUnitId ?? null,
        package_units_per_purchase: line.packageUnitsPerPurchase ?? null,
        package_base_quantity_per_inner:
          line.packageBaseQuantityPerInner ?? null,
        package_label: line.packageLabel ?? null,
        unit_cost: line.unitCost,
        note: line.note || null,
      })),
    });
    setIsQuickReceiptOpen(false);
    toast.success("Tạo phiếu nhập thành công!");
    refresh();
  };

  const handlePostReceipt = async (order: PurchaseOrder) => {
    setPostingOrderId(order.documentId);
    try {
      await postStockDocument(order.documentId, {
        posted_by: order.receiver || "Nguyễn A",
      });
      toast.success("Xác nhận nhập kho thành công!");
      setSelectedReceiptId(null);
      setReceiptSearch("");
      setReceiptStatusFilter("all");
      setReceiptPage(1);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xác nhận nhập kho thất bại");
    } finally {
      setPostingOrderId(null);
    }
  };

  const handleReopenDraftReceipt = async (order: PurchaseOrder) => {
    setReversingOrderId(order.documentId);
    try {
      await reopenStockDocumentDraft(order.documentId);
      toast.success("Đã thu hồi phiếu nhập về trạng thái nháp thành công!");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Thu hồi phiếu nhập thất bại");
    } finally {
      setReversingOrderId(null);
    }
  };

  const handleUpdateDraftReceipt = async (
    order: PurchaseOrder,
    lines: PurchaseOrderLine[],
  ) => {
    setUpdatingDraftId(order.documentId);
    try {
      await updateStockDocumentDraft(order.documentId, {
        partner_name: order.supplier,
        lines: lines.map((line) => ({
          ingredient_id: line.ingredientId,
          quantity: line.receivedQty,
          unit_cost: line.unitCost,
          note: line.note || null,
        })),
      });
      toast.success("Đã cập nhật phiếu nháp thành công!");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cập nhật phiếu nháp thất bại");
    } finally {
      setUpdatingDraftId(null);
    }
  };

  const handleDeleteDraftReceipt = async (order: PurchaseOrder) => {
    setDeletingDraftId(order.documentId);
    try {
      await deleteStockDocumentDraft(order.documentId);
      setSelectedReceiptId(null);
      toast.success("Đã xóa phiếu nháp thành công!");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xóa phiếu nháp thất bại");
    } finally {
      setDeletingDraftId(null);
    }
  };

  if (selectedReceipt) {
    return (
      <PageShell
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>{`Chi tiết phiếu nhập ${selectedReceipt.id}`}</span>
            <span
              className={cn(
                "badge",
                movementStatusMeta(selectedReceipt.statusCode).badge,
              )}
            >
              {selectedReceipt.status}
            </span>
          </span>
        }
        actions={
          <ActionButton
            onClick={() => setSelectedReceiptId(null)}
            variant="danger"
          >
            <ArrowLeft className="h-4 w-4" />
            Trở về
          </ActionButton>
        }
      >
        <PurchaseOrderDetail
          isPosting={postingOrderId === selectedReceipt.documentId}
          isReversing={reversingOrderId === selectedReceipt.documentId}
          isUpdatingDraft={updatingDraftId === selectedReceipt.documentId}
          isDeletingDraft={deletingDraftId === selectedReceipt.documentId}
          onPost={handlePostReceipt}
          onReopenDraft={handleReopenDraftReceipt}
          onUpdateDraft={handleUpdateDraftReceipt}
          onDeleteDraft={handleDeleteDraftReceipt}
          order={selectedReceipt}
          showHeader={false}
        />
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Nhập kho"
      actions={
        <ActionButton
          onClick={() => setIsQuickReceiptOpen(true)}
          variant="primary"
        >
          Tạo phiếu
        </ActionButton>
      }
    >
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniSummary
          label="Đơn chờ nhập"
          value={draftReceiptCount}
          tone="warning"
        />
        <MiniSummary
          label="Phiếu nhập đã ghi sổ"
          value={postedReceiptCount}
          tone="info"
        />
        <MiniSummary
          label="Cần kiểm chất lượng"
          value={qualityCheckCount}
          tone="danger"
        />
        <MiniSummary
          label="Tổng phiếu nhập"
          value={receiptOrders.length}
          tone="good"
        />
      </section>

      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={receiptSearch}
            onChange={setReceiptSearch}
            placeholder="Tìm mã phiếu, nguồn nhập, kho nhận..."
            actions={
              <MovementStatusFilterMenu
                onChange={setReceiptStatusFilter}
                onToggle={() => setIsReceiptFilterOpen((current) => !current)}
                open={isReceiptFilterOpen}
                value={receiptStatusFilter}
              />
            }
          />
        </div>
        <div className="px-3 pb-5 pt-3">
          <PaginatedTableShell
            currentPage={currentReceiptPage}
            onPageChange={setReceiptPage}
            pageCount={receiptPageCount}
          >
            <table className="w-full min-w-[980px] text-left">
              <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-bold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-4 py-3">Mã phiếu</th>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Nguồn nhập</th>
                  <th className="px-4 py-3">Kho nhận</th>
                  <th className="px-4 py-3">Số dòng</th>
                  <th className="px-4 py-3">Tổng giá trị</th>
                  <th className="px-4 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {visibleReceipts.map((order) => {
                  const statusMeta = movementStatusMeta(order.statusCode);
                  return (
                    <tr
                      aria-label={`Mở chi tiết phiếu nhập ${order.id}`}
                      className="cursor-pointer hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-[-2px]"
                      key={order.id}
                      onClick={() => setSelectedReceiptId(order.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedReceiptId(order.id);
                        }
                      }}
                      tabIndex={0}
                    >
                      <td className="px-4 py-5 font-bold">{order.id}</td>
                      <td className="px-4 py-3">
                        {order.expectedDate} · {order.expectedTime}
                      </td>
                      <td className="px-4 py-3">{order.supplier}</td>
                      <td className="px-4 py-3">{order.warehouse}</td>
                      <td className="px-4 py-3">
                        {order.lines.length} nguyên liệu
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {formatVnd(purchaseOrderTotal(order))}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("badge", statusMeta.badge)}>
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {visibleReceipts.length === 0 && (
                  <tr>
                    <td
                      className="h-48 px-4 py-8 text-center align-middle text-sm text-outline"
                      colSpan={7}
                    >
                      {receiptSearch
                        ? "Không có phiếu nhập khớp từ khóa."
                        : "Chưa có phiếu nhập kho."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </PaginatedTableShell>
        </div>
      </Panel>
      <QuickStockDocumentDrawer
        currentUser={currentUser}
        mode="receipt"
        onClose={() => setIsQuickReceiptOpen(false)}
        onSubmit={handleCreateQuickReceipt}
        open={isQuickReceiptOpen}
      />
    </PageShell>
  );
}

function supplierOrderReceiveTotal(order: SupplierOrderDto) {
  return order.lines.reduce((sum, line) => {
    const qty = line.confirmed_qty ?? line.ordered_qty;
    const unitPrice = line.confirmed_unit_price ?? line.proposed_unit_price;
    return sum + qty * unitPrice;
  }, 0);
}

function SupplierOrderReceiptCard({
  active,
  onClick,
  order,
}: {
  active: boolean;
  onClick: () => void;
  order: SupplierOrderDto;
}) {
  const status = supplierOrderStatusMeta(order.status);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-[6px] border p-4 text-left transition-colors",
        active
          ? "border-primary bg-sidebar-active-bg"
          : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-on-surface">
            {order.order_no}
          </p>
          <p className="mt-1 text-xs font-semibold text-outline">
            {order.supplier_name}
          </p>
        </div>
        <span className={cn("badge", status.badge)}>{status.label}</span>
      </div>
      <div className="mt-4 grid gap-2 text-xs font-semibold text-on-surface-variant">
        <div className="flex justify-between gap-3">
          <span>Cần giao</span>
          <strong className="text-on-surface">
            {formatDateTime(order.needed_at)}
          </strong>
        </div>
        <div className="flex justify-between gap-3">
          <span>Kho nhận</span>
          <strong className="text-on-surface">
            {order.warehouse_name || "Kho chính"}
          </strong>
        </div>
        <div className="flex justify-between gap-3">
          <span>Số dòng</span>
          <strong className="text-on-surface">
            {order.line_count} nguyên liệu
          </strong>
        </div>
        <div className="flex justify-between gap-3">
          <span>Dự kiến nhập</span>
          <strong className="text-on-surface">
            {formatVnd(supplierOrderReceiveTotal(order))}
          </strong>
        </div>
      </div>
    </button>
  );
}

function SupplierOrderReceiptDetail({
  isReceiving,
  onReceive,
  order,
}: {
  isReceiving: boolean;
  onReceive: (order: SupplierOrderDto) => Promise<void> | void;
  order: SupplierOrderDto;
}) {
  const status = supplierOrderStatusMeta(order.status);
  const canReceive = !["received", "cancelled", "rejected"].includes(
    order.status,
  );

  return (
    <Panel>
      <PanelHeader
        icon={ShoppingCart}
        title={`Nhận hàng từ ${order.order_no}`}
        action={
          <span className={cn("badge", status.badge)}>{status.label}</span>
        }
      />
      <div className="grid gap-5 p-5">
        <div className="grid gap-3 rounded-lg bg-surface-container-low p-4 sm:grid-cols-2 xl:grid-cols-3">
          <InfoTile label="Nhà cung cấp" value={order.supplier_name} />
          <InfoTile label="Cần giao" value={formatDateTime(order.needed_at)} />
          <InfoTile
            label="Kho nhận"
            value={order.warehouse_name || "Kho chính"}
          />
          <InfoTile label="Số PO" value={order.order_no} />
          <InfoTile
            label="Giá trị NCC xác nhận"
            value={formatVnd(supplierOrderReceiveTotal(order))}
          />
          <InfoTile label="Phiếu tạo ra" value="GRN nhập kho sau xác nhận" />
        </div>

        <div className="overflow-x-auto rounded-[6px] border border-outline-variant">
          <table className="w-full min-w-[860px] text-left">
            <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-4 py-3">Nguyên liệu</th>
                <th className="px-4 py-3">Đặt</th>
                <th className="px-4 py-3">NCC xác nhận</th>
                <th className="px-4 py-3">Sẽ nhận</th>
                <th className="px-4 py-3">Đơn giá</th>
                <th className="px-4 py-3">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {order.lines.map((line) => {
                const receiveQty = line.confirmed_qty ?? line.ordered_qty;
                const unitPrice =
                  line.confirmed_unit_price ?? line.proposed_unit_price;
                return (
                  <tr key={line.id}>
                    <td className="px-4 py-3">
                      <span className="font-semibold">
                        {line.ingredient_name}
                      </span>
                      {line.category_name && (
                        <span className="mt-1 block text-xs font-semibold text-outline">
                          {line.category_name}
                        </span>
                      )}
                      {!line.ingredient_id && (
                        <span className="mt-1 block text-xs font-bold text-primary">
                          Mặt hàng mới · sẽ tự tạo khi nhập kho
                        </span>
                      )}
                      {(line.supplier_note || line.note) && (
                        <span className="mt-1 block text-xs font-semibold text-outline">
                          {line.supplier_note || line.note}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(line.ordered_qty)} {line.unit_symbol}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(line.confirmed_qty ?? line.ordered_qty)}{" "}
                      {line.unit_symbol}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        className="h-9 w-24 rounded-lg border border-outline-variant bg-surface-container-low px-3 text-[13px] font-bold text-outline"
                        readOnly
                        value={formatNumber(receiveQty)}
                      />{" "}
                      <span className="text-xs text-outline">
                        {line.unit_symbol}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {formatVnd(unitPrice)}/{line.unit_symbol}
                    </td>
                    <td className="px-4 py-3">
                      {formatVnd(receiveQty * unitPrice)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg bg-primary-fixed px-4 py-3 text-xs font-bold leading-5 text-primary">
          Khi tạo GRN, mặt hàng mới sẽ được tự động thêm vào danh mục theo tên,
          phân loại và đơn vị trên PO. Hệ thống sau đó cộng tồn, lưu lịch sử và
          chuyển PO sang trạng thái đã nhập kho.
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton
            disabled={!canReceive || isReceiving}
            onClick={() => onReceive(order)}
            variant="primary"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isReceiving ? "Đang tạo GRN..." : "Tạo GRN từ PO"}
          </ActionButton>
        </div>
      </div>
    </Panel>
  );
}

function issueRequestValue(request: IssueRequest, ingredients: Ingredient[]) {
  return request.lines.reduce((sum, line) => {
    const ingredient = ingredients.find(
      (item) => item.name === line.ingredient,
    );
    return sum + line.approvedQty * (ingredient?.unitCost ?? 0);
  }, 0);
}

function WarehousesScreen({ currentUser }: { currentUser: AuthUser }) {
  const { refresh, warehouses } = useInventoryData();
  const canManageWarehouses =
    currentUser.role === "admin" ||
    currentUser.permissions?.includes("inventory.warehouses.manage") === true;
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("store");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseDto | null>(
    null,
  );
  const [editName, setEditName] = useState("");
  const [editKind, setEditKind] = useState("store");
  const [deletingWarehouse, setDeletingWarehouse] =
    useState<WarehouseDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isActionSaving, setIsActionSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      setError("Vui lòng nhập tên kho.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await createWarehouse({ name: name.trim(), kind });
      setName("");
      setKind("store");
      setIsAdding(false);
      refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tạo kho.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const openEdit = (warehouse: WarehouseDto) => {
    setActionError(null);
    setEditingWarehouse(warehouse);
    setEditName(warehouse.name);
    setEditKind(warehouse.kind);
  };

  const submitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingWarehouse || !editName.trim()) {
      setActionError("Vui lòng nhập tên kho.");
      return;
    }
    setIsActionSaving(true);
    setActionError(null);
    try {
      await updateWarehouse(editingWarehouse.id, {
        name: editName.trim(),
        kind: editKind,
      });
      setEditingWarehouse(null);
      refresh();
    } catch (caughtError) {
      setActionError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể cập nhật kho.",
      );
    } finally {
      setIsActionSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingWarehouse) return;
    setIsActionSaving(true);
    setActionError(null);
    try {
      await deleteWarehouse(deletingWarehouse.id);
      setDeletingWarehouse(null);
      refresh();
    } catch (caughtError) {
      setActionError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể xóa kho.",
      );
    } finally {
      setIsActionSaving(false);
    }
  };

  return (
    <PageShell
      title="Danh sách kho"
      actions={
        canManageWarehouses ? (
          <ActionButton
            onClick={() => setIsAdding((current) => !current)}
            variant="primary"
          >
            <Plus className="h-4 w-4" />
            Thêm kho
          </ActionButton>
        ) : null
      }
    >
      {isAdding && (
        <Panel>
          <PanelHeader icon={Warehouse} title="Tạo kho mới" />
          <div className="grid gap-4 p-5 md:grid-cols-[1.5fr_1fr_auto] md:items-end">
            <Field label="Tên kho">
              <TextInput
                onChange={(event) => setName(event.target.value)}
                placeholder="Ví dụ: Kho trung tâm, Kho đông Quận 1..."
                value={name}
              />
            </Field>
            <Field label="Loại kho">
              <SelectInput
                className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
                onChange={(event) => setKind(event.target.value)}
                value={kind}
              >
                <option value="central">Kho trung tâm</option>
                <option value="branch">Kho chi nhánh</option>
                <option value="cold">Kho mát / đông</option>
                <option value="production">Kho sơ chế</option>
                <option value="store">Kho thường</option>
              </SelectInput>
            </Field>
            <ActionButton
              disabled={isSaving}
              onClick={() => void submit()}
              variant="primary"
            >
              {isSaving ? "Đang tạo..." : "Lưu kho"}
            </ActionButton>
          </div>
          <p className="px-5 pb-4 text-xs font-semibold text-outline">
            Đây là thao tác tạo kho thuộc chi nhánh đang làm việc. Tên “chi
            nhánh Quận 2” ở đây chỉ là tên kho, không tạo một chi nhánh mới.
          </p>
          {error && (
            <p className="px-5 pb-4 text-sm font-semibold text-error">
              {error}
            </p>
          )}
        </Panel>
      )}
      <Panel>
        <PanelHeader icon={Warehouse} title="Kho đang vận hành" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-bold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-3">Tên kho</th>
                <th className="px-5 py-3">Chi nhánh / địa điểm</th>
                <th className="px-5 py-3">Mã kho</th>
                <th className="px-5 py-3">Loại kho</th>
                <th className="px-5 py-3">Trạng thái</th>
                {canManageWarehouses && (
                  <th className="px-5 py-3 text-right">Thao tác</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm font-semibold">
              {warehouses.map((warehouse) => (
                <tr key={warehouse.id}>
                  <td className="px-5 py-4 font-bold">{warehouse.name}</td>
                  <td className="px-5 py-4">
                    {warehouse.branch_name || "Chưa gán"}
                  </td>
                  <td className="px-5 py-4 text-outline">{warehouse.code}</td>
                  <td className="px-5 py-4">{warehouse.kind}</td>
                  <td className="px-5 py-4">
                    <span className="badge badge-success">Đang hoạt động</span>
                  </td>
                  {canManageWarehouses && (
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <IconButton
                          label={`Sửa kho ${warehouse.name}`}
                          onClick={() => openEdit(warehouse)}
                          variant="ghost"
                        >
                          <Pencil className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          label={`Xóa kho ${warehouse.name}`}
                          onClick={() => {
                            setActionError(null);
                            setDeletingWarehouse(warehouse);
                          }}
                          tone="danger"
                          variant="ghost"
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {warehouses.length === 0 && (
                <tr>
                  <td
                    className="px-5 py-12 text-center text-outline"
                    colSpan={canManageWarehouses ? 6 : 5}
                  >
                    Chưa có kho.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
      <Modal
        open={Boolean(editingWarehouse)}
        title="Chỉnh sửa kho"
        onClose={() => setEditingWarehouse(null)}
        onSubmit={(event) => void submitEdit(event)}
        closeDisabled={isActionSaving}
        footer={
          <>
            <ActionButton
              onClick={() => setEditingWarehouse(null)}
              disabled={isActionSaving}
            >
              Hủy
            </ActionButton>
            <ActionButton
              type="submit"
              variant="primary"
              disabled={isActionSaving}
            >
              {isActionSaving ? "Đang lưu..." : "Lưu thay đổi"}
            </ActionButton>
          </>
        }
      >
        <div className="grid gap-4">
          <Field label="Tên kho">
            <TextInput
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
            />
          </Field>
          <Field label="Loại kho">
            <SelectInput
              className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
              onChange={(event) => setEditKind(event.target.value)}
              value={editKind}
            >
              <option value="central">Kho trung tâm</option>
              <option value="branch">Kho chi nhánh</option>
              <option value="cold">Kho mát / đông</option>
              <option value="production">Kho sơ chế</option>
              <option value="store">Kho thường</option>
            </SelectInput>
          </Field>
          {actionError && (
            <p className="text-sm font-semibold text-error">{actionError}</p>
          )}
        </div>
      </Modal>
      <Modal
        open={Boolean(deletingWarehouse)}
        title="Xóa kho"
        onClose={() => setDeletingWarehouse(null)}
        closeDisabled={isActionSaving}
        footer={
          <>
            <ActionButton
              onClick={() => setDeletingWarehouse(null)}
              disabled={isActionSaving}
            >
              Hủy
            </ActionButton>
            <ActionButton
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={isActionSaving}
            >
              <Trash2 className="h-4 w-4" />
              {isActionSaving ? "Đang xóa..." : "Xóa kho"}
            </ActionButton>
          </>
        }
      >
        <div className="rounded-lg border border-error/30 bg-error-container px-4 py-3 text-sm text-error">
          Bạn có chắc muốn xóa kho <strong>{deletingWarehouse?.name}</strong>?
          Kho sẽ không còn được chọn cho nghiệp vụ mới.
        </div>
        {actionError && (
          <p className="mt-3 text-sm font-semibold text-error">{actionError}</p>
        )}
      </Modal>
    </PageShell>
  );
}

function StockIssuesScreen({ currentUser }: { currentUser: AuthUser }) {
  const { ingredients, issueRequests, refresh } = useInventoryData();
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );
  const [issueCreationType, setIssueCreationType] = useState<
    IssueCreationType | "picker" | null
  >(null);
  const [issuePage, setIssuePage] = useState(1);
  const [issueSearch, setIssueSearch] = useState("");
  const [isIssueFilterOpen, setIsIssueFilterOpen] = useState(false);
  const [issueStatusFilter, setIssueStatusFilter] =
    useState<MovementStatusFilter>("all");
  const [postingRequestId, setPostingRequestId] = useState<string | null>(null);
  const selectedRequest =
    issueRequests.find((request) => request.id === selectedRequestId) ?? null;
  const draftIssueCount = issueRequests.filter(
    (request) => request.status === "Nháp",
  ).length;
  const postedIssueCount = issueRequests.filter(
    (request) => request.status === "Hoàn tất",
  ).length;
  const stockRiskCount = issueRequests.filter((request) =>
    request.lines.some((line) => line.approvedQty > line.availableStock),
  ).length;

  const normalizedIssueSearch = issueSearch.trim().toLocaleLowerCase("vi");
  const filteredIssues = issueRequests.filter((request) => {
    if (
      issueStatusFilter !== "all" &&
      request.statusCode !== issueStatusFilter
    ) {
      return false;
    }
    if (!normalizedIssueSearch) return true;
    return [
      request.id,
      request.recipient,
      request.requester,
      request.warehouse,
      request.status,
      request.reason,
    ].some((value) =>
      value.toLocaleLowerCase("vi").includes(normalizedIssueSearch),
    );
  });
  const issuePageSize = 10;
  const issuePageCount = Math.max(
    1,
    Math.ceil(filteredIssues.length / issuePageSize),
  );
  const currentIssuePage = Math.min(issuePage, issuePageCount);
  const visibleIssues = filteredIssues.slice(
    (currentIssuePage - 1) * issuePageSize,
    currentIssuePage * issuePageSize,
  );

  useEffect(() => {
    setIssuePage(1);
  }, [issueSearch, issueStatusFilter]);

  const handleCreateQuickIssue = async (payload: QuickStockDocumentDraft) => {
    await createStockDocument({
      document_type: payload.documentType,
      warehouse_id: payload.warehouseId,
      partner_name: payload.partnerName,
      issue_scope: payload.issueScope ?? null,
      recipient_name: payload.recipientName ?? null,
      recipient_phone: payload.recipientPhone ?? null,
      destination_address: payload.destinationAddress ?? null,
      delivery_at: payload.deliveryAt ?? null,
      occurred_at: payload.occurredAt,
      reference_type: payload.referenceNo
        ? payload.issueScope === "external"
          ? "external_dispatch"
          : "issue_request"
        : null,
      reference_id: payload.referenceNo,
      reason_code: payload.reasonCode,
      reason: payload.reason,
      note: payload.note,
      created_by: payload.createdBy,
      posted_by: payload.postedBy,
      post_now: true,
      idempotency_key: `issue-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`,
      lines: payload.lines.map((line) => ({
        ingredient_id: line.ingredientId,
        ingredient_name: line.ingredientName ?? null,
        quantity: line.quantity,
        source_unit_id: line.sourceUnitId ?? null,
        source_quantity: line.sourceQuantity ?? null,
        conversion_factor: line.conversionFactor ?? 1,
        unit_cost: null,
        note: line.note || null,
      })),
    });
    setIssueCreationType(null);
    refresh();
  };

  const handlePostIssue = async (request: IssueRequest) => {
    setPostingRequestId(request.documentId);
    try {
      await postStockDocument(request.documentId, {
        posted_by: "Trần B",
      });
      refresh();
    } finally {
      setPostingRequestId(null);
    }
  };

  if (selectedRequest) {
    return (
      <PageShell
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>{`Chi tiết phiếu xuất ${selectedRequest.id}`}</span>
            <span
              className={cn(
                "badge",
                movementStatusMeta(selectedRequest.statusCode).badge,
              )}
            >
              {selectedRequest.status}
            </span>
          </span>
        }
        actions={
          <ActionButton
            onClick={() => setSelectedRequestId(null)}
            variant="danger"
          >
            <ArrowLeft className="h-4 w-4" />
            Trở về
          </ActionButton>
        }
      >
        <IssueRequestDetail
          isPosting={postingRequestId === selectedRequest.documentId}
          onPost={handlePostIssue}
          request={selectedRequest}
          showHeader={false}
        />
      </PageShell>
    );
  }

  if (issueCreationType === "picker") {
    return (
      <IssueCreationTypePicker
        onBack={() => setIssueCreationType(null)}
        onSelect={setIssueCreationType}
      />
    );
  }

  return (
    <PageShell
      title="Xuất kho"
      actions={
        <ActionButton
          onClick={() => setIssueCreationType("picker")}
          variant="primary"
        >
          Tạo phiếu
        </ActionButton>
      }
    >
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniSummary
          label="Yêu cầu chờ xuất"
          value={draftIssueCount}
          tone="warning"
        />
        <MiniSummary
          label="Phiếu xuất đã ghi sổ"
          value={postedIssueCount}
          tone="info"
        />
        <MiniSummary
          label="Thiếu tồn cần xử lý"
          value={stockRiskCount}
          tone="danger"
        />
        <MiniSummary
          label="Tổng phiếu xuất"
          value={issueRequests.length}
          tone="good"
        />
      </section>

      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={issueSearch}
            onChange={setIssueSearch}
            placeholder="Tìm mã phiếu, bộ phận nhận, kho xuất..."
            actions={
              <MovementStatusFilterMenu
                onChange={setIssueStatusFilter}
                onToggle={() => setIsIssueFilterOpen((current) => !current)}
                open={isIssueFilterOpen}
                value={issueStatusFilter}
              />
            }
          />
        </div>
        <div className="px-3 pb-5 pt-3">
          <PaginatedTableShell
            currentPage={currentIssuePage}
            onPageChange={setIssuePage}
            pageCount={issuePageCount}
          >
            <table className="w-full min-w-[980px] text-left">
              <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-bold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-4 py-3">Mã phiếu</th>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Bộ phận / đối tượng nhận</th>
                  <th className="px-4 py-3">Kho xuất</th>
                  <th className="px-4 py-3">Số dòng</th>
                  <th className="px-4 py-3">Giá trị xuất</th>
                  <th className="px-4 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {visibleIssues.map((request) => (
                  <tr
                    aria-label={`Mở chi tiết phiếu xuất ${request.id}`}
                    className="cursor-pointer hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-[-2px]"
                    key={request.id}
                    onClick={() => setSelectedRequestId(request.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedRequestId(request.id);
                      }
                    }}
                    tabIndex={0}
                  >
                    <td className="px-4 py-5 font-bold">{request.id}</td>
                    <td className="px-4 py-3">{request.requestedAt}</td>
                    <td className="px-4 py-3">{request.recipient}</td>
                    <td className="px-4 py-3">{request.warehouse}</td>
                    <td className="px-4 py-3">
                      {request.lines.length} nguyên liệu
                    </td>
                    <td className="px-4 py-3 font-bold">
                      {formatVnd(issueRequestValue(request, ingredients))}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "badge",
                          request.status === "Chờ xuất"
                            ? "badge-warning"
                            : "badge-info",
                        )}
                      >
                        {request.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {visibleIssues.length === 0 && (
                  <tr>
                    <td
                      className="h-48 px-4 py-8 text-center align-middle text-sm text-outline"
                      colSpan={7}
                    >
                      {issueSearch
                        ? "Không có phiếu xuất khớp từ khóa."
                        : "Chưa có phiếu xuất kho."}
                    </td>
                  </tr>
                )}
                {visibleIssues.length > 0 &&
                  visibleIssues.length < issuePageSize && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={7}
                        style={{
                          height: `${Math.min(3, issuePageSize - visibleIssues.length) * 64}px`,
                        }}
                      />
                    </tr>
                  )}
              </tbody>
            </table>
          </PaginatedTableShell>
        </div>
      </Panel>
      <QuickStockDocumentDrawer
        currentUser={currentUser}
        issueType={issueCreationType ?? "internal"}
        mode="issue"
        onClose={() => setIssueCreationType(null)}
        onSubmit={handleCreateQuickIssue}
        open={
          issueCreationType === "internal" || issueCreationType === "external"
        }
      />
    </PageShell>
  );
}

function IssueCreationTypePicker({
  onBack,
  onSelect,
}: {
  onBack: () => void;
  onSelect: (type: IssueCreationType) => void;
}) {
  return (
    <PageShell
      title="Tạo phiếu xuất"
      actions={
        <ActionButton onClick={onBack} variant="danger">
          <ArrowLeft className="h-4 w-4" />
          Trở về
        </ActionButton>
      }
    >
      <Panel>
        <PanelHeader icon={PackageOpen} title="Chọn loại phiếu xuất" />
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <button
            className="group rounded-[6px] border border-outline-variant bg-surface-container-lowest p-5 text-left transition hover:border-primary hover:bg-primary-fixed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            onClick={() => onSelect("internal")}
            type="button"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary-fixed text-primary">
              <ChefHat className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-on-surface">
              Xuất sử dụng nội bộ
            </h3>
            <p className="mt-2 text-sm font-normal leading-6 text-outline">
              Xuất cho bếp, khu sơ chế hoặc bộ phận sử dụng trong nhà hàng.
              Không dùng cho việc chuyển hàng giữa các kho.
            </p>
            <span className="mt-5 inline-flex text-sm font-semibold text-primary">
              Tiếp tục lập phiếu <ChevronRight className="ml-1 h-4 w-4" />
            </span>
          </button>
          <button
            className="group rounded-[6px] border border-outline-variant bg-surface-container-lowest p-5 text-left transition hover:border-primary hover:bg-primary-fixed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            onClick={() => onSelect("external")}
            type="button"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-container">
              <Truck className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-on-surface">
              Xuất giao ra ngoài
            </h3>
            <p className="mt-2 text-sm font-normal leading-6 text-outline">
              Giao cho đối tác, chuỗi bên ngoài hoặc trả hàng nhà cung cấp với
              đầy đủ người nhận, địa chỉ, số điện thoại và thời gian giao.
            </p>
            <span className="mt-5 inline-flex text-sm font-semibold text-primary">
              Tiếp tục lập phiếu <ChevronRight className="ml-1 h-4 w-4" />
            </span>
          </button>
        </div>
      </Panel>
    </PageShell>
  );
}

function QuickStockDocumentDrawer({
  currentUser,
  mode,
  issueType = "internal",
  onClose,
  onSubmit,
  open,
}: {
  currentUser?: AuthUser;
  mode: "receipt" | "issue";
  issueType?: IssueCreationType;
  onClose: () => void;
  onSubmit: (payload: QuickStockDocumentDraft) => Promise<void> | void;
  open: boolean;
}) {
  const { activeWarehouseId, ingredients, warehouses, units } =
    useInventoryData();
  const operatorName = currentUser?.fullName || "Người dùng hiện tại";
  const draftStorageKey = `inventory.quick-stock-draft.${mode}.${issueType}`;
  const [formData, setFormData] = useState<QuickStockFormState>(() =>
    createQuickStockFormState(
      mode,
      issueType,
      operatorName,
      activeWarehouseId ?? "",
    ),
  );
  const [lines, setLines] = useState<QuickStockLineFormState[]>([]);
  const [ingredientCategories, setIngredientCategories] = useState<
    IngredientCategoryDto[]
  >([]);
  const [hydratedDraftKey, setHydratedDraftKey] = useState<string | null>(null);
  const [activeIngredientLineKey, setActiveIngredientLineKey] = useState<
    string | null
  >(null);
  const ingredientInputRefs = useRef<Record<string, HTMLInputElement | null>>(
    {},
  );
  const [suggestionMenu, setSuggestionMenu] = useState<{
    lineKey: string;
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const inputClass =
    "h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-sm font-normal text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-[#9aa0ad] outline-none focus:border-primary";
  const isReceipt = mode === "receipt";
  const isExternalIssue = !isReceipt && issueType === "external";
  const selectedTitle = isReceipt ? "Tạo phiếu nhập kho" : "Tạo phiếu xuất kho";
  const partnerLabel = isReceipt
    ? "Nguồn nhập"
    : isExternalIssue
      ? "Đơn vị / người nhận"
      : "Bộ phận nhận";
  const warehouseLabel = isReceipt ? "Kho nhận" : "Kho xuất";
  const postedByLabel = isReceipt ? "Người nhận / kiểm hàng" : "Người xuất kho";
  const referenceLabel = isReceipt
    ? "Số hóa đơn / phiếu giao"
    : isExternalIssue
      ? "Mã tham chiếu bên ngoài (nếu có)"
      : "Mã yêu cầu / ca";
  const primaryAction = isReceipt
    ? "Lưu nháp phiếu nhập"
    : isExternalIssue
      ? "Ghi sổ phiếu giao ngoài"
      : "Ghi sổ phiếu nội bộ";
  const reasonOptions = isReceipt
    ? [
        {
          code: "purchase_receipt",
          label: "Nhập mua",
          documentType: "receipt" as StockDocumentType,
        },
        {
          code: "kitchen_return",
          label: "Bếp trả kho",
          documentType: "kitchen_return" as StockDocumentType,
        },
        {
          code: "quick_receipt",
          label: "Nhập lẻ / khác",
          documentType: "receipt" as StockDocumentType,
        },
      ]
    : isExternalIssue
      ? [
          {
            code: "external_dispatch",
            label: "Giao cho đơn vị bên ngoài",
            documentType: "issue" as StockDocumentType,
          },
          {
            code: "purchase_return",
            label: "Trả nhà cung cấp",
            documentType: "purchase_return" as StockDocumentType,
          },
        ]
      : [
          {
            code: "kitchen_issue",
            label: "Xuất cho bếp",
            documentType: "kitchen_issue" as StockDocumentType,
          },
          {
            code: "prep_consume",
            label: "Xuất cho sơ chế / sản xuất",
            documentType: "prep_consume" as StockDocumentType,
          },
          {
            code: "internal_issue",
            label: "Xuất dùng nội bộ",
            documentType: "issue" as StockDocumentType,
          },
        ];

  const unitById = (unitId?: string | null) =>
    units.find((unit) => unit.id === unitId);

  const unitBySymbol = (symbol?: string | null) => {
    const normalized = normalizeSearchText(symbol ?? "");
    return units.find(
      (unit) => normalizeSearchText(unit.symbol) === normalized,
    );
  };

  const baseUnitForIngredient = (ingredient: Ingredient) =>
    unitById(ingredient.unitId) ?? unitBySymbol(ingredient.unit);

  const physicalUnits = units.filter((unit) => unit.dimension !== "pack");
  const supplierProductFor = (
    ingredient: Ingredient,
    supplierName = formData.partnerName,
    purchaseUnitId?: string | null,
  ) => {
    const normalizedSupplier = normalizeSearchText(supplierName);
    if (!normalizedSupplier) return undefined;
    return ingredient.supplierProducts.find(
      (product) =>
        normalizeSearchText(product.supplierName) === normalizedSupplier &&
        (!purchaseUnitId || product.purchaseUnitId === purchaseUnitId),
    );
  };

  const unitOptionsForIngredient = (ingredient?: Ingredient) => {
    if (!ingredient) return isReceipt ? units : [];
    const baseUnit = baseUnitForIngredient(ingredient);
    const baseDimension = baseUnit?.dimension ?? "";
    const supplierProduct = supplierProductFor(ingredient);
    const preferredUnitIds = new Set(
      [
        ingredient.unitId,
        ingredient.recipeUnitId,
        baseUnit?.id,
        supplierProduct?.purchaseUnitId,
        ...(!isReceipt
          ? ingredient.purchaseConversions.map(
              (conversion) => conversion.unitId,
            )
          : []),
      ].filter(Boolean) as string[],
    );
    const candidates = [
      ...units.filter((unit) => preferredUnitIds.has(unit.id)),
      ...units.filter(
        (unit) => baseDimension && unit.dimension === baseDimension,
      ),
      ...(isReceipt ? units.filter((unit) => unit.dimension === "pack") : []),
    ];
    const seen = new Set<string>();
    return candidates.filter((unit) => {
      if (seen.has(unit.id)) return false;
      seen.add(unit.id);
      return true;
    });
  };

  const unitLabelForIngredient = (
    ingredient: Ingredient | undefined,
    unit: UnitDto,
  ) =>
    (ingredient
      ? supplierProductFor(ingredient, formData.partnerName, unit.id)?.label
      : undefined) ||
    ingredient?.purchaseConversions.find(
      (conversion) => conversion.unitId === unit.id,
    )?.label ||
    unit.symbol;

  const unitConversionForIngredient = (
    ingredient: Ingredient,
    selectedUnitId: string,
    line?: QuickStockLineFormState,
  ) => {
    const selectedUnit = unitById(selectedUnitId);
    const baseUnit = baseUnitForIngredient(ingredient);
    if (!selectedUnit || !baseUnit) return null;

    if (
      line?.packageUnitsPerPurchase &&
      line?.packageBaseQuantityPerInner &&
      Number(line.packageUnitsPerPurchase) > 0 &&
      Number(line.packageBaseQuantityPerInner) > 0 &&
      (line.unitId === selectedUnit.id || selectedUnit.dimension === "pack")
    ) {
      const unitsPerPurchase = Number(line.packageUnitsPerPurchase);
      const baseQtyPerInner = Number(line.packageBaseQuantityPerInner);
      let factor = unitsPerPurchase * baseQtyPerInner;
      const innerUnit = unitById(line.packageInnerUnitId);
      const targetBase = unitById(line.baseUnitId) ?? baseUnit;
      if (
        innerUnit &&
        targetBase &&
        innerUnit.dimension !== "pack" &&
        targetBase.dimension !== "pack" &&
        innerUnit.dimension === targetBase.dimension
      ) {
        const innerRatio = innerUnit.ratio_to_dimension_base ?? 1;
        const targetRatio = targetBase.ratio_to_dimension_base ?? 1;
        factor *= innerRatio / targetRatio;
      }
      return { factor, unit: selectedUnit };
    }

    if (selectedUnit.id === baseUnit.id) {
      return { factor: 1, unit: selectedUnit };
    }
    const supplierProduct = supplierProductFor(
      ingredient,
      formData.partnerName,
      selectedUnit.id,
    );
    if (supplierProduct) {
      return { factor: supplierProduct.factor, unit: selectedUnit };
    }
    const declaredPack = !isReceipt
      ? ingredient.purchaseConversions.find(
          (conversion) => conversion.unitId === selectedUnit.id,
        )
      : undefined;
    if (declaredPack) {
      return { factor: declaredPack.factor, unit: selectedUnit };
    }
    if (
      selectedUnit.dimension &&
      baseUnit.dimension &&
      selectedUnit.dimension === baseUnit.dimension
    ) {
      const selectedRatio = selectedUnit.ratio_to_dimension_base ?? 1;
      const baseRatio = baseUnit.ratio_to_dimension_base ?? 1;
      const factor = selectedRatio / baseRatio;
      if (Number.isFinite(factor) && factor > 0) {
        return { factor, unit: selectedUnit };
      }
    }
    if (
      !isReceipt &&
      ingredient.purchaseUnitId &&
      selectedUnit.id === ingredient.purchaseUnitId &&
      ingredient.packToBaseFactor > 0
    ) {
      return { factor: ingredient.packToBaseFactor, unit: selectedUnit };
    }
    return null;
  };

  const findIngredientByText = (value: string) => {
    const normalized = normalizeSearchText(value);
    if (!normalized) return undefined;
    return ingredients.find(
      (item) =>
        normalizeSearchText(item.name) === normalized ||
        normalizeSearchText(item.sku) === normalized,
    );
  };

  const ingredientSuggestions = (value: string) => {
    const normalized = normalizeSearchText(value);
    const tokens = normalized.split(" ").filter(Boolean);
    const strictMatches = tokens.length
      ? ingredients.filter((item) => {
          const haystack = normalizeSearchText(
            `${item.name} ${item.sku} ${item.category}`,
          );
          return tokens.every((token) => haystack.includes(token));
        })
      : ingredients;
    const source =
      strictMatches.length > 0 || tokens.length === 0
        ? strictMatches
        : ingredients.filter((item) => {
            const haystack = normalizeSearchText(
              `${item.name} ${item.sku} ${item.category}`,
            );
            return tokens.some((token) => haystack.includes(token));
          });

    return source.slice(0, 6);
  };

  const resolveIngredientForLine = (line: {
    ingredientId: string | null;
    ingredientName: string;
  }) => {
    const selectedIngredient = ingredients.find(
      (item) => item.id === line.ingredientId,
    );
    if (selectedIngredient) return selectedIngredient;

    const exactIngredient = findIngredientByText(line.ingredientName);
    if (exactIngredient) return exactIngredient;

    const normalized = normalizeSearchText(line.ingredientName);
    if (!normalized) return undefined;
    const suggestions = ingredientSuggestions(line.ingredientName);
    const prefixMatches = suggestions.filter(
      (item) =>
        normalizeSearchText(item.name).startsWith(normalized) ||
        normalizeSearchText(item.sku).startsWith(normalized),
    );
    const matches = prefixMatches.length > 0 ? prefixMatches : suggestions;
    return matches.length === 1 ? matches[0] : undefined;
  };

  const createLine = (ingredient?: Ingredient): QuickStockLineFormState => ({
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    ingredientId: ingredient?.id ?? null,
    ingredientName: ingredient?.name ?? "",
    categoryName: "",
    quantity: "",
    unitId: ingredient?.unitId ?? units[0]?.id ?? "",
    unitCost:
      isReceipt && ingredient?.unitCost ? String(ingredient.unitCost) : "",
    baseUnitId: "",
    supplierIngredientId: null,
    packageInnerUnitId: "",
    packageUnitsPerPurchase: "",
    packageBaseQuantityPerInner: "",
    packageLabel: "",
  });

  useEffect(() => {
    if (!open) {
      setHydratedDraftKey(null);
      return;
    }
    if (hydratedDraftKey === draftStorageKey) return;

    let restored = false;
    try {
      const rawDraft = window.localStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const storedDraft = JSON.parse(rawDraft) as {
          formData?: Partial<QuickStockFormState>;
          lines?: Array<Partial<QuickStockLineFormState>>;
        };
        if (storedDraft.formData && Array.isArray(storedDraft.lines)) {
          setFormData((current) => ({
            ...current,
            ...storedDraft.formData,
            warehouseId:
              storedDraft.formData?.warehouseId ||
              activeWarehouseId ||
              warehouses[0]?.id ||
              current.warehouseId,
            createdBy: operatorName,
            postedBy: operatorName,
          }));
          setLines(
            storedDraft.lines.length > 0
              ? storedDraft.lines.map((storedLine) => ({
                  ...createLine(),
                  ...storedLine,
                  key: storedLine.key || createLine().key,
                }))
              : [createLine(), createLine()],
          );
          restored = true;
        }
      }
    } catch {
      window.localStorage.removeItem(draftStorageKey);
    }

    if (!restored) {
      setFormData(
        createQuickStockFormState(
          mode,
          issueType,
          operatorName,
          activeWarehouseId ?? warehouses[0]?.id ?? "",
        ),
      );
      setLines([createLine(), createLine()]);
    }
    setHydratedDraftKey(draftStorageKey);
    setActiveIngredientLineKey(null);
    setSuggestionMenu(null);
    setError(null);
    setIsSaving(false);
  }, [
    activeWarehouseId,
    draftStorageKey,
    hydratedDraftKey,
    issueType,
    mode,
    open,
    operatorName,
    warehouses,
  ]);

  useEffect(() => {
    if (!open || !isReceipt) return;
    void listIngredientCategories()
      .then(setIngredientCategories)
      .catch(() => setIngredientCategories([]));
  }, [isReceipt, open]);

  useEffect(() => {
    if (!open || hydratedDraftKey !== draftStorageKey) return;
    try {
      window.localStorage.setItem(
        draftStorageKey,
        JSON.stringify({ formData, lines }),
      );
    } catch {
      // Draft persistence is best-effort and must not block warehouse work.
    }
  }, [draftStorageKey, formData, hydratedDraftKey, lines, open]);

  const positionSuggestionMenu = (lineKey: string) => {
    const input = ingredientInputRefs.current[lineKey];
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const footerTop =
      document
        .querySelector<HTMLElement>(".inventory-drawer > footer")
        ?.getBoundingClientRect().top ?? window.innerHeight;
    setSuggestionMenu({
      lineKey,
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      // End the list at the actual top edge of the drawer footer.
      maxHeight: Math.max(64, footerTop - rect.bottom - 4),
    });
  };

  useEffect(() => {
    if (!activeIngredientLineKey) {
      setSuggestionMenu(null);
      return undefined;
    }
    const reposition = () => positionSuggestionMenu(activeIngredientLineKey);
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [activeIngredientLineKey]);

  if (!open) return null;

  const updateField = (field: keyof typeof formData, value: string) => {
    setFormData((current) => ({ ...current, [field]: value }));
    setError(null);
  };

  const PACK_CONTAINER_SYMBOLS = ["thùng", "két", "lốc", "carton"];
  const DIRECT_PACKAGE_SYMBOLS = [
    "can",
    "chai",
    "lon",
    "gói",
    "hộp",
    "túi",
    "bao",
    "khay",
  ];
  const NON_PACK_SYMBOLS = [
    "kg",
    "g",
    "tấn",
    "ml",
    "l",
    "cái",
    "quả",
    "trái",
    "con",
    "bó",
    "dĩa",
    "phần",
  ];

  const isDirectPackageUnit = (unit?: UnitDto | null) =>
    Boolean(
      unit &&
        unit.dimension === "pack" &&
        DIRECT_PACKAGE_SYMBOLS.includes(unit.symbol.toLowerCase()),
    );

  const isPackUnit = (
    unit?: UnitDto | null,
    ingredient?: Ingredient | null,
  ) => {
    if (!unit) return false;
    const symbol = unit.symbol.toLowerCase();
    if (
      PACK_CONTAINER_SYMBOLS.includes(symbol) ||
      isDirectPackageUnit(unit)
    ) {
      return true;
    }
    if (NON_PACK_SYMBOLS.includes(symbol)) return false;
    if (ingredient && unit.id === ingredient.unitId) return false;
    return unit.dimension === "pack";
  };

  const isPackRow = (line: QuickStockLineFormState) => {
    const unit = unitById(line.unitId);
    if (!unit) return false;
    const ingredient = resolveIngredientForLine(line);
    return isPackUnit(unit, ingredient);
  };

  const innerUnitOptions = (() => {
    const desiredSymbols = [
      "gói",
      "chai",
      "lon",
      "can",
      "hộp",
      "túi",
      "bao",
      "khay",
      "cái",
    ];
    const matched = units.filter(
      (u) =>
        desiredSymbols.includes(u.symbol.toLowerCase()) ||
        u.dimension === "pack",
    );
    return matched.sort((a, b) => {
      const indexA = desiredSymbols.indexOf(a.symbol.toLowerCase());
      const indexB = desiredSymbols.indexOf(b.symbol.toLowerCase());
      return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB);
    });
  })();

  const baseUnitOptions = (() => {
    const desiredSymbols = ["g", "kg", "ml", "l", "cái"];
    const matched = units.filter(
      (u) =>
        desiredSymbols.includes(u.symbol.toLowerCase()) ||
        u.dimension === "mass" ||
        u.dimension === "volume" ||
        u.dimension === "count",
    );
    return matched.sort((a, b) => {
      const indexA = desiredSymbols.indexOf(a.symbol.toLowerCase());
      const indexB = desiredSymbols.indexOf(b.symbol.toLowerCase());
      return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB);
    });
  })();

  const updateLine = (
    key: string,
    field:
      | "ingredientName"
      | "categoryName"
      | "quantity"
      | "unitId"
      | "unitCost",
    value: string,
  ) => {
    setLines((current) =>
      current.map((line) => {
        if (line.key !== key) return line;
        if (field !== "ingredientName") {
          const updatedLine = { ...line, [field]: value };
          if (field === "unitId" && isReceipt) {
            const selectedUnit = unitById(value);
            const ingredient = resolveIngredientForLine(updatedLine);
            const isPack = isPackUnit(selectedUnit, ingredient);
            if (isPack) {
              const isDirectPackage = isDirectPackageUnit(selectedUnit);
              const isLiquid =
                (ingredient &&
                  (baseUnitForIngredient(ingredient)?.dimension === "volume" ||
                    ingredient.unit === "ml" ||
                    ingredient.unit === "l")) ||
                /dầu|nước|mắm|sốt|tương|bia|rượu|sữa|nước ngọt|chanh|giấm|cồn/i.test(
                  updatedLine.ingredientName,
                );

              const defaultInner = isDirectPackage
                ? selectedUnit
                : isLiquid
                ? (units.find((u) => u.symbol.toLowerCase() === "chai") ??
                   units.find((u) => u.symbol.toLowerCase() === "lon") ??
                   units.find((u) => u.symbol.toLowerCase() === "can") ??
                   innerUnitOptions[0])
                : (units.find((u) => u.symbol.toLowerCase() === "gói") ??
                   units.find((u) => u.symbol.toLowerCase() === "hộp") ??
                   innerUnitOptions[0]);

              const defaultCooking = isLiquid
                ? (units.find((u) => u.symbol === "ml") ??
                   units.find((u) => u.dimension === "volume") ??
                   baseUnitOptions[0])
                : (units.find((u) => u.symbol === "g") ??
                   units.find((u) => u.dimension === "mass") ??
                   baseUnitOptions[0]);

              updatedLine.packageUnitsPerPurchase = isDirectPackage ? "1" : "";
              updatedLine.packageInnerUnitId = defaultInner?.id ?? "";
              updatedLine.packageBaseQuantityPerInner = "";
              updatedLine.baseUnitId = defaultCooking?.id ?? "";
              updatedLine.packageLabel = "";
            } else {
              updatedLine.packageUnitsPerPurchase = "";
              updatedLine.packageInnerUnitId = "";
              updatedLine.packageBaseQuantityPerInner = "";
              updatedLine.baseUnitId = "";
              updatedLine.packageLabel = "";
            }
          }
          return updatedLine;
        }
        const ingredient = findIngredientByText(value);
        const nextUnitId = ingredient?.unitId ?? line.unitId;
        const nextUnit = unitById(nextUnitId);
        const isPack = isReceipt && isPackUnit(nextUnit, ingredient);
        const isDirectPackage = isDirectPackageUnit(nextUnit);
        const isLiquid =
          (ingredient &&
            (baseUnitForIngredient(ingredient)?.dimension === "volume" ||
              ingredient.unit === "ml" ||
              ingredient.unit === "l")) ||
          /dầu|nước|mắm|sốt|tương|bia|rượu|sữa|nước ngọt|chanh|giấm|cồn/i.test(
            value,
          );
        const defaultCooking = isLiquid
          ? (units.find((u) => u.symbol === "ml") ??
             units.find((u) => u.dimension === "volume") ??
             baseUnitOptions[0])
          : (units.find((u) => u.symbol === "g") ??
             units.find((u) => u.dimension === "mass") ??
             baseUnitOptions[0]);
        return {
          ...line,
          ingredientId: ingredient?.id ?? null,
          ingredientName: value,
          categoryName: ingredient ? "" : line.categoryName,
          unitId: nextUnitId,
          unitCost:
            isReceipt && ingredient?.unitCost
              ? String(ingredient.unitCost)
              : "",
          packageUnitsPerPurchase: isPack && isDirectPackage ? "1" : "",
          packageInnerUnitId: isPack && isDirectPackage ? nextUnit?.id ?? "" : "",
          packageBaseQuantityPerInner: "",
          baseUnitId: isPack ? defaultCooking?.id ?? "" : "",
          packageLabel: "",
        };
      }),
    );
    setError(null);
  };

  const updatePackFieldOnLine = (
    key: string,
    field:
      | "packageUnitsPerPurchase"
      | "packageInnerUnitId"
      | "packageBaseQuantityPerInner"
      | "baseUnitId",
    value: string,
  ) => {
    setLines((current) =>
      current.map((line) => {
        if (line.key !== key) return line;
        const updated = { ...line, [field]: value };
        const sourceUnit =
          unitById(updated.unitId) ?? units.find((u) => u.dimension === "pack");
        const isDirectPackage = isDirectPackageUnit(sourceUnit);
        if (sourceUnit && isDirectPackage) {
          updated.packageInnerUnitId = sourceUnit.id;
          updated.packageUnitsPerPurchase = "1";
          if (!updated.baseUnitId) {
            const isLiquid = /dầu|nước|mắm|sốt|tương|bia|rượu|sữa|nước ngọt|chanh|giấm|cồn/i.test(
              updated.ingredientName,
            );
            updated.baseUnitId =
              (isLiquid
                ? (units.find((u) => u.symbol === "ml") ??
                   units.find((u) => u.dimension === "volume"))
                : (units.find((u) => u.symbol === "g") ??
                   units.find((u) => u.dimension === "mass")))?.id ?? "";
          }
        }
        const innerUnit = unitById(updated.packageInnerUnitId);
        const targetBase = unitById(updated.baseUnitId);
        const innerCount = Number(updated.packageUnitsPerPurchase);
        const baseQty = Number(updated.packageBaseQuantityPerInner);

        if (sourceUnit && targetBase && baseQty > 0 && isDirectPackage) {
          updated.packageLabel = `1 ${sourceUnit.symbol} = ${formatNumber(baseQty)} ${targetBase.symbol}`;
        } else if (sourceUnit && innerUnit && targetBase && innerCount > 0 && baseQty > 0) {
          updated.packageLabel = `1 ${sourceUnit.symbol} = ${formatNumber(innerCount)} ${innerUnit.symbol} × ${formatNumber(baseQty)} ${targetBase.symbol}`;
        } else {
          updated.packageLabel = "";
        }
        return updated;
      }),
    );
    setError(null);
  };

  const selectIngredientForLine = (key: string, ingredient: Ingredient) => {
    const supplierProd = supplierProductFor(ingredient);
    const initialUnitId = supplierProd?.purchaseUnitId || ingredient.unitId;
    const selectedUnit = unitById(initialUnitId);
    const isPack = isPackUnit(selectedUnit, ingredient);
    const isDirectPackage = isDirectPackageUnit(selectedUnit);
    const isLiquid =
      baseUnitForIngredient(ingredient)?.dimension === "volume" ||
      ingredient.unit === "ml" ||
      ingredient.unit === "l" ||
      /dầu|nước|mắm|sốt|tương|bia|rượu|sữa|nước ngọt|chanh|giấm|cồn/i.test(
        ingredient.name,
      );

    const defaultInner = isLiquid
      ? (units.find((u) => u.symbol.toLowerCase() === "chai") ??
         units.find((u) => u.symbol.toLowerCase() === "lon") ??
         units.find((u) => u.symbol.toLowerCase() === "can") ??
         innerUnitOptions[0])
      : (units.find((u) => u.symbol.toLowerCase() === "gói") ??
         units.find((u) => u.symbol.toLowerCase() === "hộp") ??
         innerUnitOptions[0]);

    const defaultCooking =
      (ingredient ? baseUnitForIngredient(ingredient) : null) ??
      (isLiquid
        ? (units.find((u) => u.symbol === "ml") ??
           units.find((u) => u.dimension === "volume") ??
           baseUnitOptions[0])
        : (units.find((u) => u.symbol === "g") ??
           units.find((u) => u.dimension === "mass") ??
           baseUnitOptions[0]));

    setLines((current) =>
      current.map((line) =>
        line.key === key
          ? {
              ...line,
              ingredientId: ingredient.id,
              ingredientName: ingredient.name,
              categoryName: "",
              unitId: initialUnitId,
              unitCost:
                isReceipt && ingredient.unitCost
                  ? String(ingredient.unitCost)
                  : "",
              packageUnitsPerPurchase: isPack && isDirectPackage ? "1" : "",
              packageInnerUnitId: isPack
                ? (isDirectPackage ? selectedUnit?.id ?? "" : defaultInner?.id ?? "")
                : "",
              packageBaseQuantityPerInner: "",
              baseUnitId: isPack ? (defaultCooking?.id ?? "") : "",
              packageLabel: "",
            }
          : line,
      ),
    );
    setActiveIngredientLineKey(null);
    setError(null);
  };

  const addLine = () => {
    setLines((current) => [...current, createLine()]);
    setError(null);
  };

  const clearDraft = () => {
    window.localStorage.removeItem(draftStorageKey);
    setFormData(
      createQuickStockFormState(
        mode,
        issueType,
        operatorName,
        activeWarehouseId ?? warehouses[0]?.id ?? "",
      ),
    );
    setLines([createLine(), createLine()]);
    setActiveIngredientLineKey(null);
    setSuggestionMenu(null);
    setError(null);
  };

  const removeLine = (key: string) => {
    setLines((current) =>
      current.length > 1 ? current.filter((line) => line.key !== key) : current,
    );
    setError(null);
  };

  const handleSubmit = async () => {
    const partnerName = formData.partnerName.trim();
    const reason = formData.reason.trim();
    const recipientName = formData.recipientName.trim();
    const recipientPhone = formData.recipientPhone.trim();
    const destinationAddress = formData.destinationAddress.trim();
    const postedBy = formData.postedBy.trim();
    const warehouseId = formData.warehouseId;
    const selectedReason =
      reasonOptions.find((option) => option.code === formData.reasonCode) ??
      reasonOptions[0];
    if (!isReceipt && ingredients.length === 0) {
      setError("Cần tạo nguyên liệu trước khi lập phiếu kho.");
      return;
    }
    if (units.length === 0) {
      setError(
        "Chưa tải được danh mục đơn vị. Kiểm tra API hoặc tải lại dữ liệu trước khi lập phiếu kho.",
      );
      return;
    }
    if (!warehouseId) {
      setError(
        isReceipt ? "Vui lòng chọn kho nhận." : "Vui lòng chọn kho xuất.",
      );
      return;
    }
    if (!partnerName) {
      setError(
        isReceipt
          ? "Vui lòng nhập nguồn nhập."
          : isExternalIssue
            ? "Vui lòng nhập đơn vị hoặc người nhận hàng."
            : "Vui lòng nhập bộ phận nhận hàng.",
      );
      return;
    }
    if (!isReceipt && isExternalIssue) {
      if (!recipientName || !recipientPhone || !destinationAddress) {
        setError(
          "Phiếu giao ngoài cần đủ người liên hệ, số điện thoại và địa chỉ nhận.",
        );
        return;
      }
      if (!formData.deliveryDate || !formData.deliveryTime) {
        setError("Vui lòng nhập thời gian giao hàng.");
        return;
      }
    }
    if (!isReceipt && !reason) {
      setError("Vui lòng nhập lý do xuất kho.");
      return;
    }
    if (!postedBy) {
      setError(
        isReceipt
          ? "Vui lòng nhập người nhận hoặc kiểm hàng."
          : "Vui lòng nhập người xuất kho.",
      );
      return;
    }

    const usedIngredients = new Set<string>();
    const normalizedLines: QuickStockDocumentLineDraft[] = [];
    for (const line of lines) {
      if (
        !line.ingredientName.trim() &&
        !line.quantity.trim() &&
        !line.unitCost.trim()
      ) {
        continue;
      }
      const ingredient = resolveIngredientForLine(line);
      const ingredientName = line.ingredientName.trim();
      const quantity = Number(line.quantity);
      const rawUnitCost = Number(line.unitCost);
      const unitOptions = unitOptionsForIngredient(ingredient);
      const selectedUnitId = unitOptions.some((unit) => unit.id === line.unitId)
        ? line.unitId
        : unitOptions[0]?.id || "";
      const conversion = ingredient
        ? unitConversionForIngredient(ingredient, selectedUnitId, line)
        : null;

      if (!ingredientName) {
        setError("Vui lòng nhập tên nguyên liệu.");
        return;
      }
      if (!ingredient && !isReceipt) {
        setError(
          `Không tìm thấy "${ingredientName}" trong danh mục. Phiếu xuất chỉ được chọn nguyên liệu đang có trong kho.`,
        );
        return;
      }
      const selectedUnit = unitById(selectedUnitId);
      if (!selectedUnit || (ingredient && !conversion)) {
        setError(`Vui lòng chọn đơn vị hợp lệ cho ${ingredientName}.`);
        return;
      }
      const ingredientKey = ingredient
        ? `id:${ingredient.id}`
        : `name:${normalizeSearchText(ingredientName)}`;
      if (usedIngredients.has(ingredientKey)) {
        setError(
          "Một nguyên liệu chỉ nên xuất hiện một lần trong phiếu nhanh.",
        );
        return;
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setError(`Số lượng của ${ingredientName} phải lớn hơn 0.`);
        return;
      }
      if (isReceipt && (!Number.isFinite(rawUnitCost) || rawUnitCost <= 0)) {
        setError(`Đơn giá nhập của ${ingredientName} phải lớn hơn 0.`);
        return;
      }
      const conversionFactor = conversion?.factor ?? 1;
      const baseQuantity = quantity * conversionFactor;
      if (!Number.isFinite(baseQuantity) || baseQuantity <= 0) {
        setError(`Không thể quy đổi số lượng của ${ingredientName}.`);
        return;
      }
      if (
        !isReceipt &&
        ingredient &&
        conversion &&
        baseQuantity > ingredient.availableStock
      ) {
        setError(
          `${ingredient.name} chỉ còn ${formatNumber(ingredient.availableStock)} ${ingredient.unit}, không đủ để xuất ${formatNumber(quantity)} ${conversion.unit.symbol}.`,
        );
        return;
      }

      usedIngredients.add(ingredientKey);
      normalizedLines.push({
        ingredientId: ingredient?.id ?? null,
        ingredientName: ingredient ? null : ingredientName,
        categoryName: ingredient ? null : line.categoryName.trim(),
        quantity: baseQuantity,
        baseUnitId:
          line.baseUnitId ||
          (ingredient?.unitId ??
            (selectedUnit.dimension === "pack"
              ? units.find((u) => u.symbol === "g")?.id ?? null
              : selectedUnit.id)),
        sourceUnitId: selectedUnit.id,
        sourceQuantity: quantity,
        conversionFactor,
        packageInnerUnitId: line.packageInnerUnitId || null,
        packageUnitsPerPurchase: line.packageUnitsPerPurchase
          ? Number(line.packageUnitsPerPurchase)
          : null,
        packageBaseQuantityPerInner: line.packageBaseQuantityPerInner
          ? Number(line.packageBaseQuantityPerInner)
          : null,
        packageLabel: line.packageLabel || null,
        unitCost: isReceipt ? rawUnitCost : null,
      });
    }

    if (normalizedLines.length === 0) {
      setError("Vui lòng nhập ít nhất một nguyên liệu.");
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSubmit({
        documentType: isReceipt
          ? "receipt"
          : (selectedReason.documentType ?? "issue"),
        issueScope: isReceipt
          ? null
          : isExternalIssue
            ? "external"
            : "internal",
        partnerName,
        recipientName: recipientName || null,
        recipientPhone: recipientPhone || null,
        destinationAddress: destinationAddress || null,
        deliveryAt:
          !isReceipt && isExternalIssue
            ? localDateTimeIso(formData.deliveryDate, formData.deliveryTime)
            : null,
        warehouseId,
        occurredAt: localDateTimeIso(
          formData.occurredDate,
          formData.occurredTime,
        ),
        referenceNo: formData.referenceNo.trim() || null,
        reasonCode: selectedReason.code,
        reason: isReceipt ? selectedReason.label : reason,
        note: formData.note.trim() || null,
        createdBy: formData.createdBy.trim() || "Nguyễn A",
        postedBy,
        lines: normalizedLines,
      });
      window.localStorage.removeItem(draftStorageKey);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể ghi sổ phiếu kho.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Drawer
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton onClick={clearDraft} variant="danger">
            <FileX2 className="h-4 w-4" />
            Xóa
          </ActionButton>
          <ActionButton
            disabled={
              isSaving ||
              (!isReceipt && ingredients.length === 0) ||
              warehouses.length === 0 ||
              units.length === 0
            }
            onClick={handleSubmit}
            variant="primary"
          >
            {isSaving ? "Đang lưu..." : primaryAction}
          </ActionButton>
        </div>
      }
      onClose={onClose}
      title={selectedTitle}
    >
      <div className="grid gap-5">
        {!isReceipt && ingredients.length === 0 && (
          <div className="rounded-lg bg-error-container px-4 py-3 text-xs font-bold text-error">
            Chưa có nguyên liệu để lập phiếu kho. Tạo nguyên liệu trước, rồi
            quay lại nhập/xuất kho.
          </div>
        )}
        {warehouses.length === 0 && (
          <div className="rounded-lg bg-error-container px-4 py-3 text-xs font-bold text-error">
            Chưa tải được danh sách kho. Kiểm tra API hoặc tải lại dữ liệu trước
            khi lập phiếu kho.
          </div>
        )}
        {units.length === 0 && (
          <div className="rounded-lg bg-error-container px-4 py-3 text-xs font-bold text-error">
            Chưa tải được danh mục đơn vị. Kiểm tra API để hệ thống quy đổi
            kg/g/l/ml đúng.
          </div>
        )}

        <DrawerSection framed={false} title="1. Thông tin phiếu">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <Field label={warehouseLabel}>
              {isReceipt ? (
                <SelectInput
                  className={inputClass}
                  disabled={warehouses.length === 0}
                  onChange={(event) =>
                    updateField("warehouseId", event.target.value)
                  }
                  value={formData.warehouseId}
                >
                  {warehouses.length === 0 && (
                    <option value="">Chưa có kho</option>
                  )}
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </SelectInput>
              ) : (
                <div
                  className={`${inputClass} flex items-center bg-surface-container-low`}
                >
                  {warehouses.find(
                    (warehouse) => warehouse.id === formData.warehouseId,
                  )?.name || "Chưa chọn kho"}
                </div>
              )}
            </Field>
            <Field label={partnerLabel}>
              <input
                className={inputClass}
                onChange={(event) =>
                  updateField("partnerName", event.target.value)
                }
                placeholder={
                  isReceipt
                    ? "Ví dụ: NCC thịt, chợ đầu mối, mua lẻ..."
                    : isExternalIssue
                      ? "Ví dụ: Nhà hàng ABC, Công ty XYZ..."
                      : "Ví dụ: Bếp nóng, khu sơ chế..."
                }
                value={formData.partnerName}
              />
            </Field>
            {!isReceipt && (
              <Field
                label={
                  isExternalIssue ? "Người liên hệ nhận" : "Người nhận nội bộ"
                }
              >
                <input
                  className={inputClass}
                  onChange={(event) =>
                    updateField("recipientName", event.target.value)
                  }
                  placeholder={
                    isExternalIssue
                      ? "Họ tên người nhận hàng"
                      : "Họ tên người nhận"
                  }
                  value={formData.recipientName}
                />
              </Field>
            )}
            {!isReceipt && isExternalIssue && (
              <>
                <Field label="Số điện thoại nhận hàng">
                  <input
                    className={inputClass}
                    onChange={(event) =>
                      updateField("recipientPhone", event.target.value)
                    }
                    placeholder="Ví dụ: 0901 234 567"
                    type="tel"
                    value={formData.recipientPhone}
                  />
                </Field>
                <Field label="Địa chỉ giao hàng">
                  <input
                    className={inputClass}
                    onChange={(event) =>
                      updateField("destinationAddress", event.target.value)
                    }
                    placeholder="Số nhà, đường, phường/xã, tỉnh/thành"
                    value={formData.destinationAddress}
                  />
                </Field>
                <Field label="Thời gian giao hàng">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      className={inputClass}
                      onChange={(event) =>
                        updateField("deliveryDate", event.target.value)
                      }
                      type="date"
                      value={formData.deliveryDate}
                    />
                    <input
                      className={inputClass}
                      onChange={(event) =>
                        updateField("deliveryTime", event.target.value)
                      }
                      type="time"
                      value={formData.deliveryTime}
                    />
                  </div>
                </Field>
              </>
            )}
            <Field label="Ngày ghi nhận">
              <input
                className={inputClass}
                onChange={(event) =>
                  updateField("occurredDate", event.target.value)
                }
                type="date"
                value={formData.occurredDate}
              />
            </Field>
            <Field label={referenceLabel}>
              <input
                className={inputClass}
                onChange={(event) =>
                  updateField("referenceNo", event.target.value)
                }
                placeholder={
                  isReceipt
                    ? "VD: 6321235 hoặc HD-00021"
                    : "Không bắt buộc · mã phiếu giao/đơn bên ngoài nếu có"
                }
                type="text"
                value={formData.referenceNo}
              />
            </Field>
            <Field label="Lý do">
              {isReceipt ? (
                <SelectInput
                  className={inputClass}
                  onChange={(event) =>
                    updateField("reasonCode", event.target.value)
                  }
                  value={formData.reasonCode}
                >
                  {reasonOptions.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </SelectInput>
              ) : (
                <input
                  className={inputClass}
                  onChange={(event) =>
                    updateField("reason", event.target.value)
                  }
                  placeholder={
                    isExternalIssue
                      ? "Ví dụ: Giao hàng theo đơn đặt hàng ngày 17/11"
                      : "Ví dụ: Xuất nguyên liệu cho ca tối, bếp nóng..."
                  }
                  value={formData.reason}
                />
              )}
            </Field>
            <Field label={postedByLabel}>
              <input
                className={cn(
                  inputClass,
                  !isReceipt && "bg-surface-container-low",
                )}
                readOnly={!isReceipt}
                onChange={(event) =>
                  updateField("postedBy", event.target.value)
                }
                value={formData.postedBy}
              />
            </Field>
          </div>
          <Field label="Phiếu ghi chú">
            <TextAreaInput
              onChange={(event) => updateField("note", event.target.value)}
              placeholder="Ca làm, tình trạng chứng từ, ghi chú..."
              rows={2}
              value={formData.note}
            />
          </Field>
        </DrawerSection>

        <DrawerSection
          action={
            <ActionButton className="text-sm" onClick={addLine}>
              <Plus className="h-4 w-4" />
              Thêm nguyên liệu
            </ActionButton>
          }
          framed={false}
          title="2. Chi tiết phiếu"
        >
          <div className="grid gap-3">
            {lines.map((line, index) => {
              const ingredient = ingredients.find(
                (item) => item.id === line.ingredientId,
              );
              const baseUnit = ingredient
                ? baseUnitForIngredient(ingredient)
                : undefined;
              const unitOptions = unitOptionsForIngredient(ingredient);
              const selectedUnitRecord =
                unitOptions.find((unit) => unit.id === line.unitId) ??
                unitOptions[0] ??
                null;
              const selectedUnit = selectedUnitRecord?.symbol ?? "đơn vị";
              const isLiquid =
                (ingredient &&
                  (baseUnitForIngredient(ingredient)?.dimension === "volume" ||
                    ingredient.unit === "ml" ||
                    ingredient.unit === "l")) ||
                /dầu|nước|mắm|sốt|tương|bia|rượu|sữa|nước ngọt|chanh|giấm|cồn/i.test(
                  line.ingredientName,
                );
              const isPack = isPackRow(line);
              const showPackColumn = isReceipt && isPack;
              const isDirectPackage = isDirectPackageUnit(selectedUnitRecord);
              const conversionPreview =
                ingredient && selectedUnitRecord
                  ? unitConversionForIngredient(
                      ingredient,
                      selectedUnitRecord.id,
                      line,
                    )
                  : null;
              const quantityPreview = Number(line.quantity);
              const suggestions = ingredientSuggestions(line.ingredientName);
              const hasIngredientQuery = line.ingredientName.trim().length > 0;
              const shouldShowSuggestions =
                activeIngredientLineKey === line.key &&
                (suggestions.length > 0 || hasIngredientQuery);
              return (
                <div
                  className="rounded-lg border border-outline-variant p-3 [&_.kf-field-label]:text-[13px]"
                  key={line.key}
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-[13px] font-medium text-outline">
                      Nguyên liệu {index + 1}
                    </p>
                    <IconButton
                      label={`Xóa nguyên liệu ${index + 1}`}
                      onClick={() => removeLine(line.key)}
                      tone="danger"
                      variant="ghost"
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                  <div
                    className={cn(
                      "grid gap-3 items-start",
                      isReceipt
                        ? showPackColumn
                          ? "sm:grid-cols-[minmax(180px,1.2fr)_90px_110px_minmax(280px,360px)_150px]"
                          : "sm:grid-cols-[minmax(220px,1.6fr)_120px_130px_180px]"
                        : "sm:grid-cols-[minmax(0,1fr)_120px_88px]",
                    )}
                  >
                    <Field
                      label="Nguyên liệu"
                      hint={
                        isReceipt && !ingredient && hasIngredientQuery
                          ? "Mặt hàng mới sẽ được lưu ở trạng thái Chưa phân loại; có thể phân loại sau tại mục Nguyên liệu."
                          : undefined
                      }
                    >
                      <div className="relative">
                        <input
                          className={inputClass}
                          disabled={!isReceipt && ingredients.length === 0}
                          ref={(element) => {
                            ingredientInputRefs.current[line.key] = element;
                          }}
                          onBlur={() => {
                            window.setTimeout(() => {
                              setActiveIngredientLineKey(null);
                              setSuggestionMenu(null);
                            }, 120);
                          }}
                          onChange={(event) => {
                            updateLine(
                              line.key,
                              "ingredientName",
                              event.target.value,
                            );
                            setActiveIngredientLineKey(line.key);
                            window.requestAnimationFrame(() =>
                              positionSuggestionMenu(line.key),
                            );
                          }}
                          onFocus={() => {
                            setActiveIngredientLineKey(line.key);
                            positionSuggestionMenu(line.key);
                          }}
                          placeholder="Gõ tên hoặc mã nguyên liệu..."
                          value={line.ingredientName}
                        />
                        {shouldShowSuggestions &&
                          suggestionMenu?.lineKey === line.key &&
                          createPortal(
                            <div
                              className="fixed z-[1000] overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest shadow-(--shadow-level-2)"
                              style={{
                                left: suggestionMenu.left,
                                top: suggestionMenu.top,
                                width: suggestionMenu.width,
                                maxHeight: suggestionMenu.maxHeight,
                              }}
                            >
                              {suggestions.map((item) => (
                                <button
                                  className="grid w-full gap-0.5 px-3 py-2 text-left text-xs font-semibold hover:bg-surface-container-low"
                                  key={item.id}
                                  onMouseDown={(event) => {
                                    event.preventDefault();
                                    selectIngredientForLine(line.key, item);
                                  }}
                                  type="button"
                                >
                                  <span className="text-[13px] font-semibold text-on-surface">
                                    {item.name}
                                  </span>
                                  <span className="text-outline">
                                    {item.sku} · {item.category} · {item.unit}
                                  </span>
                                </button>
                              ))}
                              {suggestions.length === 0 && (
                                <div className="px-3 py-2 text-xs font-semibold text-outline">
                                  {isReceipt
                                    ? "Chưa có trong danh mục. Mặt hàng sẽ được tạo sau khi lưu phiếu và có thể phân loại sau."
                                    : "Không tìm thấy nguyên liệu trong kho."}
                                </div>
                              )}
                            </div>,
                            document.body,
                          )}
                      </div>
                    </Field>
                    <Field label="Số lượng">
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        onChange={(event) =>
                          updateLine(
                            line.key,
                            "quantity",
                            event.target.value
                              .replace(",", ".")
                              .replace(/[^0-9.]/g, "")
                              .replace(/(\..*)\./g, "$1"),
                          )
                        }
                        placeholder="0"
                        type="text"
                        value={line.quantity}
                      />
                    </Field>
                    <Field label={isReceipt ? "Quy cách nhập" : "Đơn vị"}>
                      <SelectInput
                        className={cn(
                          inputClass,
                          "px-2",
                          !ingredient &&
                            line.ingredientName.trim() &&
                            "border-amber-300",
                        )}
                        disabled={unitOptions.length === 0}
                        onChange={(event) =>
                          updateLine(line.key, "unitId", event.target.value)
                        }
                        value={selectedUnitRecord?.id ?? ""}
                      >
                        {!ingredient && unitOptions.length === 0 && (
                          <option value="">Chọn nguyên liệu trước</option>
                        )}
                        {ingredient && unitOptions.length === 0 && (
                          <option value="">Chưa có đơn vị</option>
                        )}
                        {unitOptions.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unitLabelForIngredient(ingredient, unit)}
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                    {showPackColumn && (
                      <Field label="Quy cách đóng gói">
                        <div>
                          {isDirectPackage ? (
                            <div className="flex h-9 items-center gap-1 text-xs">
                              <span className="font-medium text-outline text-[11px] whitespace-nowrap">
                                1 {selectedUnit} =
                              </span>
                              <input
                                className="h-9 w-16 rounded-lg border border-outline-variant bg-surface px-1 text-center text-xs font-medium text-on-surface outline-none focus:border-primary placeholder:text-outline"
                                inputMode="decimal"
                                onChange={(event) =>
                                  updatePackFieldOnLine(
                                    line.key,
                                    "packageBaseQuantityPerInner",
                                    event.target.value.replace(/[^0-9.]/g, ""),
                                  )
                                }
                                placeholder="0"
                                value={line.packageBaseQuantityPerInner}
                              />
                              <SelectInput
                                className="h-9 min-w-[68px] rounded-lg border border-outline-variant bg-surface px-1.5 text-xs font-medium text-on-surface outline-none focus:border-primary"
                                onChange={(event) =>
                                  updatePackFieldOnLine(
                                    line.key,
                                    "baseUnitId",
                                    event.target.value,
                                  )
                                }
                                value={
                                  line.baseUnitId ||
                                  (isLiquid
                                    ? (units.find((unit) => unit.symbol === "ml")?.id ?? baseUnitOptions[0]?.id ?? "")
                                    : (units.find((unit) => unit.symbol === "g")?.id ?? baseUnitOptions[0]?.id ?? ""))
                                }
                              >
                                {baseUnitOptions.map((unit) => (
                                  <option key={unit.id} value={unit.id}>
                                    {unit.symbol}
                                  </option>
                                ))}
                              </SelectInput>
                            </div>
                          ) : (
                            <div className="flex h-9 items-center gap-1 text-xs">
                              <span className="font-medium text-outline text-[11px] whitespace-nowrap">
                                1 {selectedUnit} =
                              </span>
                              <input
                                className="h-9 w-12 rounded-lg border border-outline-variant bg-surface px-1 text-center text-xs font-medium text-on-surface outline-none focus:border-primary placeholder:text-outline"
                                inputMode="decimal"
                                onChange={(event) => updatePackFieldOnLine(line.key, "packageUnitsPerPurchase", event.target.value.replace(/[^0-9.]/g, ""))}
                                placeholder="0"
                                value={line.packageUnitsPerPurchase}
                              />
                              <SelectInput
                                className="h-9 min-w-[72px] rounded-lg border border-outline-variant bg-surface px-1.5 text-xs font-medium text-on-surface outline-none focus:border-primary"
                                onChange={(event) => updatePackFieldOnLine(line.key, "packageInnerUnitId", event.target.value)}
                                value={line.packageInnerUnitId || (isLiquid ? (units.find((unit) => unit.symbol.toLowerCase() === "chai")?.id ?? innerUnitOptions[0]?.id ?? "") : (units.find((unit) => unit.symbol.toLowerCase() === "gói")?.id ?? innerUnitOptions[0]?.id ?? ""))}
                              >
                                {innerUnitOptions.map((unit) => <option key={unit.id} value={unit.id}>{unit.symbol}</option>)}
                              </SelectInput>
                              <span className="font-medium text-outline text-xs px-0.5">×</span>
                              <input
                                className="h-9 w-12 rounded-lg border border-outline-variant bg-surface px-1 text-center text-xs font-medium text-on-surface outline-none focus:border-primary placeholder:text-outline"
                                inputMode="decimal"
                                onChange={(event) => updatePackFieldOnLine(line.key, "packageBaseQuantityPerInner", event.target.value.replace(/[^0-9.]/g, ""))}
                                placeholder="0"
                                value={line.packageBaseQuantityPerInner}
                              />
                              <SelectInput
                                className="h-9 min-w-[64px] rounded-lg border border-outline-variant bg-surface px-1.5 text-xs font-medium text-on-surface outline-none focus:border-primary"
                                onChange={(event) => updatePackFieldOnLine(line.key, "baseUnitId", event.target.value)}
                                value={line.baseUnitId || (isLiquid ? (units.find((unit) => unit.symbol === "ml")?.id ?? baseUnitOptions[0]?.id ?? "") : (units.find((unit) => unit.symbol === "g")?.id ?? baseUnitOptions[0]?.id ?? ""))}
                              >
                                {baseUnitOptions.map((unit) => <option key={unit.id} value={unit.id}>{unit.symbol}</option>)}
                              </SelectInput>
                            </div>
                          )}
                          {Number(line.packageBaseQuantityPerInner) > 0 ? (
                            <span className="mt-1 block text-[11px] font-semibold text-primary truncate">
                              ➜ {isDirectPackage ? formatNumber(Number(line.packageBaseQuantityPerInner)) : formatNumber(Number(line.packageUnitsPerPurchase) * Number(line.packageBaseQuantityPerInner))}{" "}
                              {unitById(line.baseUnitId)?.symbol ?? (isLiquid ? "ml" : "g")} / {selectedUnit}
                            </span>
                          ) : (
                            <span className="mt-1 block text-[11px] font-normal text-outline truncate">
                              {isDirectPackage ? "Nhập quy đổi (VD: 1 can = 5 l)" : "Nhập quy cách đóng gói (VD: 120 gói × 42 g)"}
                            </span>
                          )}
                        </div>
                      </Field>
                    )}
                    {isReceipt && (
                      <Field label="Đơn giá">
                        <div className="relative">
                          <input
                            className={cn(inputClass, "pr-14")}
                            inputMode="numeric"
                            onChange={(event) =>
                              updateLine(
                                line.key,
                                "unitCost",
                                event.target.value.replace(/\D/g, ""),
                              )
                            }
                            placeholder="0"
                            type="text"
                            value={line.unitCost}
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-medium text-outline">
                            /{selectedUnit}
                          </span>
                        </div>
                        {conversionPreview &&
                          Number(line.unitCost) > 0 &&
                          conversionPreview.factor > 0 && (
                            <span className="mt-1 block text-[11px] font-medium text-outline truncate">
                              ≈{" "}
                              {formatVnd(
                                Number(line.unitCost) /
                                  conversionPreview.factor,
                              )}{" "}
                              / {unitById(line.baseUnitId)?.symbol ?? "g"}
                            </span>
                          )}
                      </Field>
                    )}
                  </div>
                  <div className="mt-2.5 grid gap-1">
                    {ingredient && (
                      <p className="text-[13px] font-normal text-outline">
                        Tồn hiện tại: {formatNumber(ingredient.availableStock)}{" "}
                        {ingredient.unit}
                        {isReceipt
                          ? ` · Giá vốn gần nhất ${formatVnd(ingredient.unitCost)}/${ingredient.unit}`
                          : ""}
                        {conversionPreview &&
                        Number.isFinite(quantityPreview) &&
                        quantityPreview > 0 &&
                        conversionPreview.factor !== 1 ? (
                          <span className="font-medium text-on-surface">
                            {" "}
                            · <strong>Quy đổi:</strong>{" "}
                            {formatNumber(quantityPreview)} {selectedUnit} ={" "}
                            <strong className="text-primary">
                              {formatNumber(
                                quantityPreview * conversionPreview.factor,
                              )}{" "}
                              {unitById(line.baseUnitId)?.symbol ??
                                ingredient.unit}
                            </strong>
                            {Number(line.unitCost) > 0
                              ? ` | Giá vốn: ${formatVnd(Number(line.unitCost) / conversionPreview.factor)} / ${unitById(line.baseUnitId)?.symbol ?? ingredient.unit}`
                              : ""}
                          </span>
                        ) : null}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </DrawerSection>

        <Toast message={error} onClose={() => setError(null)} tone="error" />
      </div>
    </Drawer>
  );
}

function IssueRequestDetail({
  isPosting,
  onPost,
  request,
  showHeader = true,
}: {
  isPosting: boolean;
  onPost: (request: IssueRequest) => Promise<void> | void;
  request: IssueRequest;
  showHeader?: boolean;
}) {
  const { ingredients } = useInventoryData();
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(request.lines.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const isPosted = request.statusCode === "posted";
  const canPost = request.statusCode === "draft";
  const paginatedLines = request.lines.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [request.id]);

  const handlePost = async () => {
    try {
      await onPost(request);
    } catch (caughtError) {
      console.error("Could not post stock issue document.", caughtError);
    }
  };

  return (
    <Panel>
      {showHeader && (
        <PanelHeader
          icon={PackageOpen}
          title={`Chi tiết yêu cầu ${request.id}`}
          action={<span className="badge badge-info">{request.status}</span>}
        />
      )}
      <div className="grid gap-5 p-5">
        <div className="grid gap-3 rounded-lg border border-outline-variant p-4 sm:grid-cols-3">
          <InfoTile
            label="Số dòng"
            value={`${request.lines.length} nguyên liệu`}
          />
          <InfoTile
            label="Giá trị xuất dự kiến"
            value={formatVnd(issueRequestValue(request, ingredients))}
          />
          <InfoTile
            label="Phiếu tạo ra"
            value={
              isPosted
                ? "Phiếu xuất ISS đã ghi sổ"
                : "Phiếu xuất ISS sau xác nhận"
            }
          />
        </div>

        <div className="grid gap-3 rounded-lg bg-surface-container-low p-4 sm:grid-cols-2 xl:grid-cols-3">
          <InfoTile
            label="Bộ phận / đối tượng nhận"
            value={request.recipient}
          />
          <InfoTile label="Người yêu cầu" value={request.requester} />
          <InfoTile label="Thời gian yêu cầu" value={request.requestedAt} />
          <InfoTile label="Kho xuất" value={request.warehouse} />
          <InfoTile label="Lý do xuất" value={request.reason} />
          <InfoTile label="Ưu tiên" value={request.priority} />
          {request.issueScope === "external" && (
            <>
              <InfoTile
                label="Người liên hệ"
                value={request.recipientName || "—"}
              />
              <InfoTile
                label="Số điện thoại"
                value={request.recipientPhone || "—"}
              />
              <InfoTile
                label="Địa chỉ giao hàng"
                value={request.destinationAddress || "—"}
              />
              <InfoTile
                label="Thời gian giao"
                value={
                  request.deliveryAt ? formatDateTime(request.deliveryAt) : "—"
                }
              />
            </>
          )}
        </div>

        <PaginatedTableShell
          className="rounded-lg"
          currentPage={currentPage}
          onPageChange={setPage}
          pageCount={pageCount}
        >
          <table className="w-full min-w-[820px] text-left">
            <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-4 py-3">Nguyên liệu</th>
                <th className="px-4 py-3">Yêu cầu</th>
                <th className="px-4 py-3">Duyệt xuất</th>
                <th className="px-4 py-3">Tồn khả dụng</th>
                <th className="px-4 py-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {paginatedLines.map((line) => {
                const isEnoughStock = line.approvedQty <= line.availableStock;
                return (
                  <tr key={line.ingredient}>
                    <td className="px-4 py-3 font-semibold">
                      {line.ingredient}
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(line.requestedQty)} {line.unit}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        className={cn(
                          "h-8 w-20 rounded-lg border border-outline-variant px-2.5 text-[13px] font-bold",
                          isPosted
                            ? "bg-surface-container-low text-on-surface"
                            : "bg-surface-container-lowest",
                        )}
                        defaultValue={formatNumber(line.approvedQty)}
                        readOnly
                      />{" "}
                      <span className="text-xs text-outline">{line.unit}</span>
                    </td>
                    <td className="px-4 py-3">
                      {formatNumber(line.availableStock)} {line.unit}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "badge",
                          isEnoughStock ? "badge-success" : "badge-destructive",
                        )}
                      >
                        {isEnoughStock ? "Đủ tồn" : "Thiếu tồn"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PaginatedTableShell>

        {canPost && (
          <div className="flex flex-wrap justify-end gap-2">
            <ActionButton
              disabled={isPosting}
              onClick={handlePost}
              variant="primary"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isPosting ? "Đang xác nhận..." : "Xác nhận xuất kho"}
            </ActionButton>
          </div>
        )}
      </div>
    </Panel>
  );
}

function PurchaseOrderDetail({
  isDeletingDraft,
  isPosting,
  isReversing,
  isUpdatingDraft,
  onDeleteDraft,
  onPost,
  onReopenDraft,
  onUpdateDraft,
  order,
  showHeader = true,
}: {
  isDeletingDraft: boolean;
  isPosting: boolean;
  isReversing: boolean;
  isUpdatingDraft: boolean;
  onDeleteDraft: (order: PurchaseOrder) => Promise<void> | void;
  onPost: (order: PurchaseOrder) => Promise<void> | void;
  onReopenDraft: (order: PurchaseOrder) => Promise<void> | void;
  onUpdateDraft: (
    order: PurchaseOrder,
    lines: PurchaseOrderLine[],
  ) => Promise<void> | void;
  order: PurchaseOrder;
  showHeader?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [isReopenConfirmOpen, setIsReopenConfirmOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [draftLines, setDraftLines] = useState<PurchaseOrderLine[]>(
    order.lines,
  );
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(order.lines.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const statusMeta = movementStatusMeta(order.statusCode);
  const isPosted = order.statusCode === "posted";
  const canPost = order.statusCode === "draft";
  const paginatedLines = order.lines.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
    setDraftLines(order.lines);
  }, [order.id, order.lines]);

  const handlePost = async () => {
    try {
      await onPost(order);
    } catch (caughtError) {
      console.error("Could not post stock receipt document.", caughtError);
    }
  };

  const handleReopen = async () => {
    try {
      await onReopenDraft(order);
      setIsReopenConfirmOpen(false);
    } catch (caughtError) {
      console.error("Could not reopen stock receipt to draft.", caughtError);
    }
  };

  const updateDraftLine = (
    ingredientId: string,
    field: "receivedQty" | "unitCost",
    value: string,
  ) => {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) return;
    setDraftLines((current) =>
      current.map((line) =>
        line.ingredientId === ingredientId
          ? { ...line, [field]: number }
          : line,
      ),
    );
  };

  const handleUpdateDraft = async () => {
    if (draftLines.some((line) => line.receivedQty <= 0 || line.unitCost < 0)) {
      toast.error("Vui lòng nhập số lượng thực tế lớn hơn 0 và đơn giá hợp lệ.");
      return;
    }
    try {
      await onUpdateDraft(order, draftLines);
    } catch (caughtError) {
      console.error("Could not update draft stock receipt.", caughtError);
    }
  };

  const handleDeleteDraft = async () => {
    try {
      await onDeleteDraft(order);
      setIsDeleteConfirmOpen(false);
    } catch (caughtError) {
      console.error("Could not delete draft stock receipt.", caughtError);
    }
  };

  return (
    <Panel>
      {showHeader && (
        <PanelHeader
          icon={PackagePlus}
          title={`Chi tiết đơn giao ${order.id}`}
          action={
            <span className={cn("badge", statusMeta.badge)}>
              {order.status}
            </span>
          }
        />
      )}
      <div className="grid gap-5 p-5">
        <div className="grid gap-3 rounded-lg border border-outline-variant p-4 sm:grid-cols-3">
          <InfoTile
            label="Tổng dự kiến"
            value={formatVnd(purchaseOrderTotal(order))}
          />
          <InfoTile
            label="Tổng thực nhận"
            value={formatVnd(receivedOrderTotal(order))}
          />
          <InfoTile
            label="Phiếu tạo ra"
            value={isPosted ? "Phiếu GRN đã ghi sổ" : "Phiếu GRN sau xác nhận"}
          />
        </div>

        <div className="grid gap-3 rounded-lg bg-surface-container-low p-4 sm:grid-cols-2 xl:grid-cols-3">
          <InfoTile label="Nguồn nhập" value={order.supplier} />
          <InfoTile
            label="Ngày giờ giao"
            value={`${order.expectedDate} · ${order.expectedTime}`}
          />
          <InfoTile label="Kho nhận" value={order.warehouse} />
          <InfoTile label="Số hóa đơn" value={order.invoiceNo} />
          <InfoTile label="Người giao" value={order.deliveryPerson} />
          <InfoTile label="Người nhận kho" value={order.receiver} />
        </div>

        <PaginatedTableShell
          className="rounded-lg"
          currentPage={currentPage}
          onPageChange={setPage}
          pageCount={pageCount}
        >
          <table className="w-full min-w-[860px] text-left">
            <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-4 py-3">Nguyên liệu</th>
                <th className="px-4 py-3">Đặt</th>
                <th className="px-4 py-3">Số lượng thực tế</th>
                <th className="px-4 py-3">Đơn giá</th>
                <th className="px-4 py-3">Thành tiền</th>
                <th className="px-4 py-3">Kiểm hàng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {paginatedLines.map((line) => {
                const editableLine =
                  draftLines.find(
                    (draftLine) => draftLine.ingredientId === line.ingredientId,
                  ) ?? line;
                const diff = editableLine.receivedQty - line.orderedQty;
                const factor = line.conversionFactor ?? 1;
                const hasConversion =
                  factor > 1 && line.baseUnit && line.baseUnit !== line.unit;
                const baseReceivedQty = editableLine.receivedQty * factor;

                return (
                  <tr key={line.ingredient}>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{line.ingredient}</span>
                      {line.packageLabel && (
                        <span className="mt-0.5 block text-xs font-normal text-primary">
                          📦 {line.packageLabel}
                        </span>
                      )}
                      {line.note && (
                        <span className="mt-1 block text-xs font-semibold text-outline">
                          {line.note}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <span>
                          {formatNumber(line.orderedQty)} {line.unit}
                        </span>
                        {hasConversion && (
                          <span className="block text-[11px] font-normal text-outline">
                            = {formatNumber(line.orderedQty * factor)}{" "}
                            {line.baseUnit}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            className={cn(
                              "h-8 w-20 rounded-lg border border-outline-variant px-2.5 text-[13px] font-bold",
                              isPosted
                                ? "bg-surface-container-low text-on-surface"
                                : "bg-surface-container-lowest",
                            )}
                            value={
                              isPosted
                                ? formatNumber(line.receivedQty)
                                : editableLine.receivedQty
                            }
                            onChange={(event) =>
                              updateDraftLine(
                                line.ingredientId,
                                "receivedQty",
                                event.target.value,
                              )
                            }
                            readOnly={isPosted}
                          />{" "}
                          <span className="text-xs text-outline font-medium">
                            {line.unit}
                          </span>
                        </div>
                        {hasConversion && (
                          <span className="text-[11px] font-normal text-outline">
                            = {formatNumber(baseReceivedQty)} {line.baseUnit}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        {isPosted ? (
                          <span>
                            {formatVnd(line.unitCost)}/{line.unit}
                          </span>
                        ) : (
                          <div className="flex items-center gap-1">
                            <input
                              className="h-8 w-28 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-[13px] font-bold text-on-surface"
                              min="0"
                              onChange={(event) =>
                                updateDraftLine(
                                  line.ingredientId,
                                  "unitCost",
                                  event.target.value,
                                )
                              }
                              type="number"
                              value={editableLine.unitCost}
                            />
                            <span className="text-xs text-outline font-medium">
                              đ/{line.unit}
                            </span>
                          </div>
                        )}
                        {hasConversion && (
                          <span className="text-[11px] font-normal text-outline">
                            ≈{" "}
                            {formatVnd(
                              Math.round(editableLine.unitCost / factor),
                            )}
                            /{line.baseUnit}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {formatVnd(
                        editableLine.receivedQty * editableLine.unitCost,
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span
                          className={cn(
                            "badge",
                            line.quality === "Cần kiểm"
                              ? "badge-warning"
                              : "badge-success",
                          )}
                        >
                          {line.quality}
                        </span>
                        {diff !== 0 && (
                          <span className="text-xs font-bold text-error">
                            Lệch {formatNumber(diff)} {line.unit}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PaginatedTableShell>

        {canPost && (
          <div className="flex flex-wrap justify-end gap-2">
            <ActionButton
              disabled={isUpdatingDraft || isDeletingDraft}
              onClick={() => setIsDeleteConfirmOpen(true)}
              variant="danger"
            >
              <Trash2 className="h-4 w-4" />
              Xóa phiếu nháp
            </ActionButton>
            <ActionButton
              disabled={isUpdatingDraft || isDeletingDraft}
              onClick={() => void handleUpdateDraft()}
              variant="secondary"
            >
              <Pencil className="h-4 w-4" />
              {isUpdatingDraft ? "Đang lưu..." : "Lưu chỉnh sửa"}
            </ActionButton>
            <ActionButton
              disabled={isPosting || isUpdatingDraft || isDeletingDraft}
              onClick={handlePost}
              variant="primary"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isPosting ? "Đang xác nhận..." : "Xác nhận nhập kho"}
            </ActionButton>
          </div>
        )}
        {isPosted && (
          <div className="flex flex-wrap justify-end gap-2">
            <ActionButton
              disabled={isReversing}
              onClick={() => setIsReopenConfirmOpen(true)}
              variant="secondary"
            >
              <RotateCcw className="h-4 w-4" />
              Thu hồi về nháp để sửa
            </ActionButton>
          </div>
        )}
      </div>
      <Modal
        open={isReopenConfirmOpen}
        title={`Thu hồi phiếu nhập ${order.id} về trạng thái nháp`}
        onClose={() => setIsReopenConfirmOpen(false)}
        closeDisabled={isReversing}
        footer={
          <>
            <ActionButton
              disabled={isReversing}
              onClick={() => setIsReopenConfirmOpen(false)}
              variant="secondary"
            >
              Hủy
            </ActionButton>
            <ActionButton
              disabled={isReversing}
              onClick={() => void handleReopen()}
              variant="primary"
            >
              <RotateCcw className="h-4 w-4" />
              {isReversing
                ? "Đang thu hồi..."
                : "Xác nhận thu hồi về nháp"}
            </ActionButton>
          </>
        }
      >
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Phiếu <strong>{order.id}</strong> sẽ được chuyển từ trạng thái <strong>Hoàn tất</strong> về <strong>Nháp</strong>.
          Hệ thống sẽ tự động trừ trả lại số lượng của <strong>{order.lines.length} nguyên liệu</strong> khỏi kho <strong>{order.warehouse}</strong> để bạn chỉnh sửa lại số lượng, đơn giá và xác nhận nhập lại khi chính xác.
        </div>
      </Modal>
      <Modal
        open={isDeleteConfirmOpen}
        title="Xóa phiếu nhập nháp"
        onClose={() => setIsDeleteConfirmOpen(false)}
        closeDisabled={isDeletingDraft}
        footer={
          <>
            <ActionButton
              disabled={isDeletingDraft}
              onClick={() => setIsDeleteConfirmOpen(false)}
              variant="secondary"
            >
              Hủy
            </ActionButton>
            <ActionButton
              disabled={isDeletingDraft}
              onClick={() => void handleDeleteDraft()}
              variant="danger"
            >
              <Trash2 className="h-4 w-4" />
              {isDeletingDraft ? "Đang xóa..." : "Xóa phiếu nháp"}
            </ActionButton>
          </>
        }
      >
        <p className="rounded-lg border border-error/30 bg-error-container px-4 py-3 text-sm text-error">
          Bạn có chắc muốn xóa phiếu nháp <strong>{order.id}</strong>?
        </p>
      </Modal>
    </Panel>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-outline">
        {label}
      </p>
      <p className="mt-1 text-[13px] font-semibold text-on-surface">{value}</p>
    </div>
  );
}

function EmptyDetailPanel({ title }: { title: string }) {
  return (
    <Panel>
      <div className="flex min-h-64 items-center justify-center p-6 text-center">
        <div>
          <p className="text-sm font-semibold text-on-surface">{title}</p>
          <p className="mt-1 text-xs font-semibold text-outline">
            Chọn PO hoặc phiếu kho để xem chi tiết.
          </p>
        </div>
      </div>
    </Panel>
  );
}

function MovementTable({
  compact = false,
  documentType = "all",
  pageSize = 15,
  paginated = false,
  showToolbar = false,
}: {
  compact?: boolean;
  documentType?: MovementDocument["type"] | "all";
  pageSize?: number;
  paginated?: boolean;
  showToolbar?: boolean;
}) {
  const { isLoading, movementDocuments, inventoryMovements } = useInventoryData();
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [selectedDoc, setSelectedDoc] = useState<MovementDocument | null>(null);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase("vi-VN");
  const filteredDocuments = movementDocuments.filter((doc) => {
    if (documentType !== "all" && doc.type !== documentType) return false;
    const matchesQuery =
      !normalizedQuery ||
      doc.id.toLocaleLowerCase("vi-VN").includes(normalizedQuery) ||
      doc.partner.toLocaleLowerCase("vi-VN").includes(normalizedQuery) ||
      doc.createdBy.toLocaleLowerCase("vi-VN").includes(normalizedQuery);
    let matchesDate = true;
    if (dateRange.from || dateRange.to) {
      const createdMs = new Date(doc.createdAtIso).getTime();
      if (Number.isFinite(createdMs)) {
        if (dateRange.from) {
          const fromMs = new Date(`${dateRange.from}T00:00:00`).getTime();
          if (createdMs < fromMs) matchesDate = false;
        }
        if (matchesDate && dateRange.to) {
          const toMs = new Date(`${dateRange.to}T23:59:59.999`).getTime();
          if (createdMs > toMs) matchesDate = false;
        }
      }
    }
    return matchesQuery && matchesDate;
  });

  const pageCount = Math.max(1, Math.ceil(filteredDocuments.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleDocuments = paginated
    ? filteredDocuments.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize,
      )
    : filteredDocuments;

  useEffect(() => {
    setPage(1);
  }, [documentType, pageSize, paginated, searchQuery, dateRange.from, dateRange.to]);

  const detailMovements = selectedDoc
    ? inventoryMovements.filter(
        (movement) => movement.reference_code === selectedDoc.id,
      )
    : [];

  return (
    <>
      {showToolbar && (
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Tìm mã phiếu, đối tác..."
            actions={
              <DateRangePicker value={dateRange} onChange={setDateRange} />
            }
          />
        </div>
      )}
      <div className={showToolbar ? "px-3 pb-5 pt-3" : ""}>
        <div className="overflow-hidden rounded-[6px] border border-outline-variant">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
            <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-3.5">Mã phiếu</th>
                <th className="px-5 py-3.5">Thời gian</th>
                <th className="px-5 py-3.5">Loại</th>
                <th className="px-5 py-3.5">Đối tác / Khu vực</th>
                <th className="px-5 py-3.5">Số lượng</th>
                {!compact && <th className="px-5 py-3.5">Tổng lượng</th>}
                <th className="px-5 py-3.5">Tổng giá trị</th>
                {!compact && <th className="px-5 py-3.5">Người tạo</th>}
                <th className="px-5 py-3.5">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {isLoading && visibleDocuments.length === 0 && (
                <tr>
                  <td
                    className="px-5 py-8 text-center text-sm font-semibold text-outline"
                    colSpan={compact ? 6 : 8}
                  >
                    Đang tải dữ liệu phiếu kho...
                  </td>
                </tr>
              )}
              {visibleDocuments.map((doc) => {
                const status = movementStatusMeta(doc.status);
                return (
                  <tr
                    key={doc.id}
                    onClick={() => setSelectedDoc(doc)}
                    className="cursor-pointer bg-surface-container-lowest transition-colors hover:bg-surface-container-low/70"
                  >
                    <td className="px-5 py-3.5 font-semibold">{doc.id}</td>
                    <td className="px-5 py-3.5">{doc.createdAt}</td>
                    <td className="px-5 py-3.5">
                      <span className="badge badge-info">
                        {movementTypeLabel(doc.type)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">{doc.partner}</td>
                    <td className="px-5 py-3.5">{doc.lineCount} nguyên liệu</td>
                    {!compact && <td className="px-5 py-3.5">{doc.totalQty}</td>}
                    <td className="px-5 py-3.5">{formatVnd(doc.totalValue)}</td>
                    {!compact && <td className="px-5 py-3.5">{doc.createdBy}</td>}
                    <td className="px-5 py-3.5">
                      <span className={cn("badge", status.badge)}>
                        {status.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!isLoading && visibleDocuments.length === 0 && (
                <tr>
                  <td
                    className="px-5 py-8 text-center text-sm font-semibold text-outline"
                    colSpan={compact ? 6 : 8}
                  >
                    Chưa có phiếu kho phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
          {paginated && (
            <TablePagination
              currentPage={currentPage}
              onPageChange={setPage}
              pageCount={pageCount}
            />
          )}
        </div>
      </div>

      {selectedDoc && (
        <Modal
          open={Boolean(selectedDoc)}
          onClose={() => setSelectedDoc(null)}
          title={`Chi tiết phiếu kho ${selectedDoc.id}`}
          size="sm"
          footer={
            <ActionButton onClick={() => setSelectedDoc(null)}>
              Đóng
            </ActionButton>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-[6px] border border-outline-variant bg-surface-container-low p-3 text-xs">
              <div>
                <span className="text-outline">Thời gian: </span>
                <strong className="text-on-surface">{selectedDoc.createdAt}</strong>
              </div>
              <div>
                <span className="text-outline">Loại: </span>
                <strong className="text-on-surface">
                  {movementTypeLabel(selectedDoc.type)}
                </strong>
              </div>
              <div>
                <span className="text-outline">Đối tác / Kho: </span>
                <strong className="text-on-surface">{selectedDoc.partner}</strong>
              </div>
              <div>
                <span className="text-outline">Người tạo: </span>
                <strong className="text-on-surface">{selectedDoc.createdBy}</strong>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto rounded-[6px] border border-outline-variant">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-outline-variant bg-surface-container-low text-outline">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Nguyên liệu</th>
                    <th className="px-2 py-2 text-right font-semibold">SL</th>
                    <th className="px-3 py-2 text-right font-semibold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {detailMovements.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-outline">
                        Phiếu gồm {selectedDoc.lineCount} nguyên liệu ({selectedDoc.totalQty}).
                      </td>
                    </tr>
                  ) : (
                    detailMovements.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 font-medium text-on-surface">
                          {item.ingredient_name}
                        </td>
                        <td className="px-2 py-2 text-right font-semibold">
                          {item.signed_quantity > 0 ? "+" : ""}
                          {formatNumber(item.signed_quantity)} {item.unit_symbol}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatVnd(item.total_cost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between rounded-[6px] border border-outline-variant bg-surface-container-low p-3 text-sm font-bold">
              <span>Tổng giá trị phiếu:</span>
              <span className="text-primary">{formatVnd(selectedDoc.totalValue)}</span>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
function TablePagination({
  currentPage,
  onPageChange,
  pageCount,
}: {
  currentPage: number;
  onPageChange: (page: number) => void;
  pageCount: number;
}) {
  return (
    <Pagination
      page={currentPage}
      totalPages={pageCount}
      onPageChange={onPageChange}
    />
  );
}

function PaginatedTableShell({
  children,
  className,
  currentPage,
  onPageChange,
  pageCount,
}: {
  children: ReactNode;
  className?: string;
  currentPage: number;
  onPageChange: (page: number) => void;
  pageCount: number;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[6px] border border-outline-variant",
        className,
      )}
    >
      <div className="overflow-x-auto">{children}</div>
      <TablePagination
        currentPage={currentPage}
        onPageChange={onPageChange}
        pageCount={pageCount}
      />
    </div>
  );
}

type StockCountLineFilter = "all" | StockCountLineStatus | "cold" | "dry";
type StockCountSessionFilter = "all" | "active" | "completed" | "variance";

function stockCountProgress(session: StockCountSession) {
  return Math.round((session.countedItems / session.totalItems) * 100);
}

function isCompletedStockCount(session: StockCountSession) {
  return session.status === "Hoàn tất";
}

function StockCountScreen() {
  const { refresh, stockCountSessions } = useInventoryData();
  const [activeSession, setActiveSession] = useState<StockCountSession | null>(
    null,
  );
  const [lineFilter, setLineFilter] = useState<StockCountLineFilter>("all");

  const openSession = (sessionId: string) => {
    const session = stockCountSessions.find((item) => item.id === sessionId);
    if (!session) return;
    setActiveSession(session);
    setLineFilter("all");
  };

  const openCreatedSession = (session: StockCountSessionDto) => {
    setActiveSession(mapApiStockCountSession(session));
    setLineFilter("all");
  };

  const closeSession = () => {
    setActiveSession(null);
    refresh();
  };

  return (
    <>
      <StockCountSessionsPage
        onOpenSession={openSession}
        onSessionCreated={openCreatedSession}
      />
      {activeSession && (
        <StockCountDetail
          filter={lineFilter}
          onBack={closeSession}
          onFilterChange={setLineFilter}
          session={activeSession}
        />
      )}
    </>
  );
}

function StockCountSessionsPage({
  onSessionCreated,
  onOpenSession,
}: {
  onOpenSession: (sessionId: string) => void;
  onSessionCreated: (session: StockCountSessionDto) => void;
}) {
  const { activeWarehouseId, refresh, stockCountSessions, warehouses } =
    useInventoryData();
  const [query, setQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [statusFilter, setStatusFilter] =
    useState<StockCountSessionFilter>("all");
  const [page, setPage] = useState(1);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingSession, setDeletingSession] =
    useState<StockCountSession | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const totalItems = stockCountSessions.reduce(
    (sum, session) => sum + session.totalItems,
    0,
  );
  const countedItems = stockCountSessions.reduce(
    (sum, session) => sum + session.countedItems,
    0,
  );
  const totalVariance = stockCountSessions.reduce(
    (sum, session) => sum + session.varianceValue,
    0,
  );
  const filterOptions: Array<{
    id: StockCountSessionFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "Tất cả", count: stockCountSessions.length },
    {
      id: "active",
      label: "Đang kiểm",
      count: stockCountSessions.filter(
        (session) => !isCompletedStockCount(session),
      ).length,
    },
    {
      id: "completed",
      label: "Hoàn tất",
      count: stockCountSessions.filter(isCompletedStockCount).length,
    },
    {
      id: "variance",
      label: "Có lệch",
      count: stockCountSessions.filter(
        (session) => Math.abs(session.varianceValue) > 0,
      ).length,
    },
  ];
  const activeFilterLabel =
    filterOptions.find((option) => option.id === statusFilter)?.label ??
    "Tất cả";
  const filteredSessions = stockCountSessions.filter((session) => {
    const haystack = [
      session.id,
      session.warehouse,
      session.area,
      session.assignee,
      session.method,
      session.status,
      session.date,
    ]
      .join(" ")
      .toLowerCase();
    const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && !isCompletedStockCount(session)) ||
      (statusFilter === "completed" && isCompletedStockCount(session)) ||
      (statusFilter === "variance" && Math.abs(session.varianceValue) > 0);
    return matchesQuery && matchesStatus;
  });
  // The inventory plan uses 10 records per page. Keeping this page size stable
  // prevents the session list from turning a normal set of sessions into a
  // five-page wizard and keeps the panel height predictable while refreshing.
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(filteredSessions.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paginatedSessions = filteredSessions.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [normalizedQuery, statusFilter]);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  const handleCreateSession = async () => {
    setIsCreating(true);
    setError(null);
    try {
      const session = await createStockCountSession({
        warehouse_id: activeWarehouseId ?? warehouses[0]?.id ?? null,
        area: "Tất cả khu",
        method: "Theo kệ + quét mã",
        assignee: "Nguyễn A",
        created_by: "Nguyễn A",
      });
      // Open the API response directly. Refreshing all inventory data here
      // replaces the table while the click is still settling and makes the
      // create button/drawer visibly jump. The normal refresh happens when
      // the detail drawer closes.
      onSessionCreated(session);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tạo phiên kiểm kê.",
      );
    } finally {
      setIsCreating(false);
    }
  };

  const confirmDeleteSession = async () => {
    if (!deletingSession) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteStockCountSession(deletingSession.sessionId);
      setDeletingSession(null);
      refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể xóa phiên kiểm kê.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <PageShell
        title="Kiểm kê kho"
        actions={
          <ActionButton
            className="min-w-24 justify-center"
            disabled={isCreating || warehouses.length === 0}
            onClick={handleCreateSession}
            variant="primary"
          >
            {isCreating ? "Đang tạo..." : "Tạo phiên"}
          </ActionButton>
        }
      >
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MiniSummary label="Tổng phiên" value={stockCountSessions.length} />
          <MiniSummary
            label="Đang kiểm"
            value={
              stockCountSessions.filter(
                (session) => !isCompletedStockCount(session),
              ).length
            }
            tone="warning"
          />
          <MiniSummary
            label="Đã kiểm"
            value={`${countedItems}/${totalItems}`}
            tone="info"
          />
          <MiniSummary
            label="Giá trị lệch"
            value={formatVnd(totalVariance)}
            tone={totalVariance < 0 ? "danger" : "good"}
          />
        </section>

        <Panel>
          {error && (
            <div className="mx-5 mt-5 rounded-lg bg-error-container px-4 py-3 text-xs font-bold text-error">
              {error}
            </div>
          )}
          <div className="border-b border-outline-variant">
            <ListToolbar
              value={query}
              onChange={setQuery}
              placeholder="Tìm phiên, kho, khu vực, người phụ trách..."
              actions={
                <div className="relative w-full sm:w-auto">
                  <IconButton
                    aria-expanded={isFilterOpen}
                    aria-haspopup="menu"
                    className={
                      statusFilter !== "all" ? "text-primary" : undefined
                    }
                    label={
                      statusFilter !== "all"
                        ? `Bộ lọc: ${activeFilterLabel}`
                        : "Bộ lọc"
                    }
                    onClick={() => setIsFilterOpen((current) => !current)}
                    variant="ghost"
                  >
                    <Filter className="h-4 w-4" />
                  </IconButton>
                  {isFilterOpen && (
                    <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-max min-w-[148px] overflow-hidden rounded-[6px] border border-outline-variant bg-surface-container-lowest py-1 shadow-(--shadow-level-2)">
                      {filterOptions.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            setStatusFilter(option.id);
                            setIsFilterOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-xs font-semibold transition-colors hover:bg-surface-container-low",
                            statusFilter === option.id
                              ? "bg-sidebar-active-bg text-sidebar-active-text"
                              : "text-on-surface",
                          )}
                        >
                          <span>{option.label}</span>
                          <span className="rounded-[4px] bg-surface-container-low px-1.5 py-0.5 text-[11px] font-medium text-outline">
                            {option.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              }
            />
          </div>

          <div className="px-3 pb-5 pt-3">
            <PaginatedTableShell
              currentPage={currentPage}
              onPageChange={setPage}
              pageCount={pageCount}
            >
              <table className="w-full min-w-[1120px] text-left">
                <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
                  <tr>
                    <th className="px-5 py-4">Phiên</th>
                    <th className="px-5 py-4">Phụ trách</th>
                    <th className="px-5 py-4">Phạm vi</th>
                    <th className="px-5 py-4">Tiến độ</th>
                    <th className="px-5 py-4">Dòng lệch</th>
                    <th className="px-5 py-4">Giá trị lệch</th>
                    <th className="px-5 py-4">Trạng thái</th>
                    <th className="px-5 py-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                  {filteredSessions.length === 0 ? (
                    <tr>
                      <td
                        className="px-5 py-10 text-center text-sm font-semibold text-outline"
                        colSpan={8}
                      >
                        Không có phiên kiểm kê khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    paginatedSessions.map((session) => (
                      <StockCountSessionRow
                        key={session.id}
                        onDelete={() => setDeletingSession(session)}
                        onOpen={() => onOpenSession(session.id)}
                        session={session}
                      />
                    ))
                  )}
                </tbody>
              </table>
            </PaginatedTableShell>
          </div>
        </Panel>
      </PageShell>
      <Modal
        open={Boolean(deletingSession)}
        title="Xóa phiên kiểm kê"
        onClose={() => setDeletingSession(null)}
        closeDisabled={isDeleting}
        footer={
          <>
            <ActionButton
              disabled={isDeleting}
              onClick={() => setDeletingSession(null)}
            >
              Hủy
            </ActionButton>
            <ActionButton
              disabled={isDeleting}
              onClick={() => void confirmDeleteSession()}
              variant="danger"
            >
              <Trash2 className="h-4 w-4" />
              {isDeleting ? "Đang xóa..." : "Xóa phiên"}
            </ActionButton>
          </>
        }
      >
        <div className="rounded-lg border border-error/30 bg-error-container px-4 py-3 text-sm text-error">
          Bạn có chắc muốn xóa phiên <strong>{deletingSession?.id}</strong>? Các
          dòng kiểm kê chưa ghi nhận sẽ bị xóa khỏi danh sách.
        </div>
      </Modal>
    </>
  );
}

function StockCountSessionRow({
  onDelete,
  onOpen,
  session,
}: {
  onDelete: () => void;
  onOpen: () => void;
  session: StockCountSession;
}) {
  const progress = stockCountProgress(session);
  const varianceLines = session.lines.filter(
    (line) => line.status === "variance",
  );
  const pendingLines = session.lines.filter(
    (line) => line.status === "pending",
  );

  return (
    <tr
      className="cursor-pointer bg-surface-container-lowest transition-colors hover:bg-surface-container-low"
      onClick={onOpen}
    >
      <td className="px-5 py-4">
        <p className="font-semibold text-on-surface">{session.id}</p>
        <p className="mt-1 text-xs font-semibold text-outline">
          {session.date} · {session.warehouse}
        </p>
      </td>
      <td className="px-5 py-4">
        <p className="text-on-surface">{session.assignee}</p>
        <p className="mt-1 text-xs text-outline">{session.method}</p>
      </td>
      <td className="px-5 py-4">
        <p>{session.area}</p>
        <p className="mt-1 text-xs text-outline">
          {pendingLines.length} chưa kiểm
        </p>
      </td>
      <td className="px-5 py-4">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span>
            {session.countedItems}/{session.totalItems} NVL
          </span>
          <strong>{progress}%</strong>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-high">
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${progress}%` }}
          />
        </div>
      </td>
      <td className="px-5 py-4">
        <span
          className={cn(
            "badge",
            varianceLines.length ? "badge-destructive" : "badge-success",
          )}
        >
          {varianceLines.length}
        </span>
      </td>
      <td
        className={cn(
          "px-5 py-4 font-semibold",
          session.varianceValue < 0 ? "text-error" : "text-success",
        )}
      >
        {formatVnd(session.varianceValue)}
      </td>
      <td className="px-5 py-4">
        <span
          className={cn(
            "badge",
            isCompletedStockCount(session) ? "badge-success" : "badge-warning",
          )}
        >
          {session.status}
        </span>
      </td>
      <td className="px-5 py-4">
        <div className="flex justify-end gap-1">
          <IconButton
            label={`Sửa phiên ${session.id}`}
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
            variant="ghost"
          >
            <Pencil className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={`Xóa phiên ${session.id}`}
            disabled={isCompletedStockCount(session)}
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            tone="danger"
            variant="ghost"
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </td>
    </tr>
  );
}

function StockCountDetail({
  filter,
  onBack,
  onFilterChange,
  session,
}: {
  filter: StockCountLineFilter;
  onBack: () => void;
  onFilterChange: (filter: StockCountLineFilter) => void;
  session: StockCountSession;
}) {
  const { ingredients } = useInventoryData();
  const [draftSession, setDraftSession] = useState(session);
  const [lineQuery, setLineQuery] = useState("");
  const [isLineFilterOpen, setIsLineFilterOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  // Keep the opened session stable while the background data source refreshes.
  // Otherwise every line update replaces the drawer's object and makes the
  // detail form briefly re-measure and jump.
  useEffect(() => {
    setDraftSession(session);
  }, [session.sessionId]);

  const progress = stockCountProgress(draftSession);
  const isPosted = isCompletedStockCount(draftSession);
  const varianceLines = draftSession.lines.filter(
    (line) => line.status === "variance",
  );
  const pendingLines = draftSession.lines.filter(
    (line) => line.status === "pending",
  );
  const normalizedQuery = lineQuery.trim().toLowerCase();
  const lineFilterOptions: Array<{
    id: StockCountLineFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "Tất cả", count: draftSession.lines.length },
    { id: "pending", label: "Chưa kiểm", count: pendingLines.length },
    { id: "variance", label: "Có lệch", count: varianceLines.length },
    {
      id: "cold",
      label: "Kho lạnh",
      count: draftSession.lines.filter((line) =>
        line.location.includes("Kho lạnh"),
      ).length,
    },
    {
      id: "dry",
      label: "Kho khô",
      count: draftSession.lines.filter((line) =>
        line.location.includes("Kho khô"),
      ).length,
    },
  ];
  const activeLineFilterLabel =
    lineFilterOptions.find((option) => option.id === filter)?.label ?? "Tất cả";
  const visibleLines = draftSession.lines.filter((line) => {
    const ingredient = ingredients.find(
      (item) => item.id === line.ingredientId,
    );
    const haystack = [
      ingredient?.name,
      ingredient?.sku,
      ingredient?.category,
      line.location,
      line.note,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
    const matchesFilter =
      filter === "all" ||
      (filter === "cold" && line.location.includes("Kho lạnh")) ||
      (filter === "dry" && line.location.includes("Kho khô")) ||
      line.status === filter;
    return matchesQuery && matchesFilter;
  });

  const handleCountLine = async (
    line: StockCountLine,
    countedQty: number | null,
    note: string | null,
  ) => {
    setError(null);
    try {
      const updated = await updateStockCountLine(
        draftSession.sessionId,
        line.id,
        {
          counted_qty: countedQty,
          note,
        },
      );
      const updatedSession = mapApiStockCountSession(updated);
      setDraftSession((currentSession) => ({
        ...updatedSession,
        // The API may return lines in a different order after a status update.
        // Keep the operator's current row order stable and only update the
        // changed row's state.
        lines: currentSession.lines.map(
          (currentLine) =>
            updatedSession.lines.find(
              (updatedLine) => updatedLine.id === currentLine.id,
            ) ?? currentLine,
        ),
      }));
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể cập nhật dòng kiểm kê.",
      );
      throw caughtError;
    }
  };

  const handleMatchVisibleLines = async () => {
    setIsBulkSaving(true);
    setError(null);
    try {
      let updated: StockCountSessionDto | null = null;
      // A line with a stored actual quantity has already been confirmed by
      // the operator. Bulk matching must never overwrite that decision (in
      // particular, it must not turn a manually entered variance into the
      // expected quantity).
      for (const line of visibleLines.filter(
        (item) => !isPosted && item.actualQty === null,
      )) {
        updated = await updateStockCountLine(draftSession.sessionId, line.id, {
          counted_qty: line.expectedQty,
          note: null,
        });
      }
      if (updated) {
        const updatedSession = mapApiStockCountSession(updated);
        setDraftSession((currentSession) => ({
          ...updatedSession,
          lines: currentSession.lines.map(
            (currentLine) =>
              updatedSession.lines.find(
                (updatedLine) => updatedLine.id === currentLine.id,
              ) ?? currentLine,
          ),
        }));
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể cập nhật đúng tồn hàng loạt.",
      );
    } finally {
      setIsBulkSaving(false);
    }
  };

  const handlePostSession = async () => {
    setIsPosting(true);
    setError(null);
    try {
      await postStockCountSession(draftSession.sessionId, {
        posted_by: "Nguyễn A",
        reason: "Điều chỉnh sau kiểm kê",
      });
      onBack();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể xác nhận kiểm kê.",
      );
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <Drawer
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton
            aria-busy={isPosting}
            className="min-w-40 justify-center"
            disabled={isPosted || isPosting || pendingLines.length > 0}
            onClick={handlePostSession}
            variant="primary"
          >
            {isPosting ? "Đang xác nhận..." : "Xác nhận kiểm kê"}
          </ActionButton>
        </div>
      }
      onClose={onBack}
      title={
        <span className="flex flex-wrap items-center gap-3">
          <span className="text-lg font-bold tracking-tight text-on-surface">
            {`${draftSession.id} · ${draftSession.warehouse}`}
          </span>
          <span
            className={cn(
              "badge",
              isCompletedStockCount(session)
                ? "badge-success"
                : "badge-warning",
            )}
          >
            {draftSession.status}
          </span>
        </span>
      }
      wrapContent={false}
    >
      <div className="grid gap-5">
        <Panel>
          <PanelHeader icon={ClipboardCheck} title="Tổng quan phiên kiểm kê" />
          <div className="grid gap-5 p-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MiniSummary
                label="Đã kiểm"
                value={`${draftSession.countedItems}/${draftSession.totalItems}`}
              />
              <MiniSummary
                label="Có lệch"
                value={varianceLines.length}
                tone="danger"
              />
              <MiniSummary
                label="Chưa kiểm"
                value={pendingLines.length}
                tone="warning"
              />
              <MiniSummary
                label="Giá trị lệch"
                value={formatVnd(draftSession.varianceValue)}
                tone="info"
              />
            </div>

            <div className="rounded-lg bg-surface-container-low p-4">
              <div className="flex items-center justify-between text-[13px] font-bold">
                <span>Tiến độ phiên</span>
                <span>{progress}%</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-4">
              <InfoBlock
                title="Phạm vi"
                rows={[
                  ["Kho", draftSession.warehouse],
                  ["Khu vực", draftSession.area],
                ]}
              />
              <InfoBlock
                title="Nhân sự"
                rows={[
                  ["Phụ trách", draftSession.assignee],
                  ["Ngày kiểm", draftSession.date],
                ]}
              />
              <InfoBlock
                title="Phương pháp"
                rows={[
                  ["Cách kiểm", draftSession.method],
                  ["Tổng dòng", `${draftSession.totalItems} NVL`],
                ]}
              />
              <InfoBlock
                title="Điều chỉnh"
                rows={[
                  ["Dòng lệch", `${varianceLines.length}`],
                  ["Tạm tính", formatVnd(draftSession.varianceValue)],
                ]}
              />
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Dòng kiểm kê"
            action={
              <ActionButton
                aria-busy={isBulkSaving}
                className="min-w-44 justify-center"
                disabled={
                  isPosted ||
                  isBulkSaving ||
                  visibleLines.length === 0 ||
                  visibleLines.every((line) => line.actualQty !== null)
                }
                onClick={handleMatchVisibleLines}
              >
                <CheckCircle2 className="h-4 w-4" />
                {isBulkSaving ? "Đang lưu..." : "Đúng tồn tất cả"}
              </ActionButton>
            }
          />
          <div className="grid gap-4 p-5">
            {error && (
              <div className="rounded-lg bg-error-container px-4 py-3 text-xs font-bold text-error">
                {error}
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex h-10 w-full items-center gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 sm:max-w-[50%]">
                <Search className="h-4 w-4 shrink-0 text-outline" />
                <input
                  value={lineQuery}
                  onChange={(event) => setLineQuery(event.target.value)}
                  className="h-full min-w-0 flex-1 bg-transparent text-sm font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline"
                  placeholder="Quét/gõ mã hàng, tên nguyên liệu, vị trí kệ..."
                />
              </div>
              <div className="relative w-full sm:w-auto">
                <IconButton
                  aria-expanded={isLineFilterOpen}
                  aria-haspopup="menu"
                  className={filter !== "all" ? "text-primary" : undefined}
                  label={
                    filter !== "all"
                      ? `Bộ lọc: ${activeLineFilterLabel}`
                      : "Bộ lọc"
                  }
                  onClick={() => setIsLineFilterOpen((current) => !current)}
                  variant="ghost"
                >
                  <Filter className="h-4 w-4" />
                </IconButton>
                {isLineFilterOpen && (
                  <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-max min-w-[148px] overflow-hidden rounded-[6px] border border-outline-variant bg-surface-container-lowest py-1 shadow-(--shadow-level-2)">
                    {lineFilterOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          onFilterChange(option.id);
                          setIsLineFilterOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-xs font-semibold transition-colors hover:bg-surface-container-low",
                          filter === option.id
                            ? "bg-sidebar-active-bg text-sidebar-active-text"
                            : "text-on-surface",
                        )}
                      >
                        <span>{option.label}</span>
                        <span className="rounded-[4px] bg-surface-container-low px-1.5 py-0.5 text-[11px] font-medium text-outline">
                          {option.count}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <StockCountLinesTable
              disabled={isPosted}
              lines={visibleLines}
              onCountLine={handleCountLine}
              sessionId={draftSession.id}
            />
          </div>
        </Panel>
      </div>
    </Drawer>
  );
}

function StockCountLinesTable({
  disabled,
  lines,
  onCountLine,
  sessionId,
}: {
  disabled: boolean;
  lines: StockCountLine[];
  onCountLine: (
    line: StockCountLine,
    countedQty: number | null,
    note: string | null,
  ) => Promise<void>;
  sessionId: string;
}) {
  const [page, setPage] = useState(1);
  const linesPageKey = lines
    // A status update must not reset the user's current detail page. The
    // identity/location key only changes when the visible line set changes.
    .map((line) => `${line.ingredientId}:${line.location}`)
    .join("|");
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(lines.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paginatedLines = lines.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [linesPageKey, sessionId]);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount));
  }, [pageCount]);

  return (
    <PaginatedTableShell
      currentPage={currentPage}
      onPageChange={setPage}
      pageCount={pageCount}
    >
      <table className="w-full table-fixed text-left">
        <colgroup>
          <col className="w-[18%]" />
          <col className="w-[12%]" />
          <col className="w-[12%]" />
          <col className="w-[14%]" />
          <col className="w-[12%]" />
          <col className="w-[21%]" />
          <col className="w-[11%]" />
        </colgroup>
        <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
          <tr>
            <th className="px-3 py-4">Nguyên liệu</th>
            <th className="px-3 py-4">Vị trí</th>
            <th className="px-3 py-4">Tồn hệ thống</th>
            <th className="px-3 py-4">Thực tế</th>
            <th className="px-3 py-4">Chênh lệch</th>
            <th className="px-3 py-4">Ghi chú</th>
            <th className="px-3 py-4 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
          {paginatedLines.map((line) => (
            <StockCountLineTableRow
              disabled={disabled}
              key={`${sessionId}-${line.ingredientId}`}
              line={line}
              onCountLine={onCountLine}
            />
          ))}
        </tbody>
      </table>
    </PaginatedTableShell>
  );
}

function StockCountLineTableRow({
  disabled,
  line,
  onCountLine,
}: {
  disabled: boolean;
  line: StockCountLine;
  onCountLine: (
    line: StockCountLine,
    countedQty: number | null,
    note: string | null,
  ) => Promise<void>;
}) {
  const { ingredients } = useInventoryData();
  const [actualValue, setActualValue] = useState(
    line.actualQty === null ? "" : String(line.actualQty),
  );
  const [noteValue, setNoteValue] = useState(line.note);
  const [isSaving, setIsSaving] = useState(false);
  const [lineError, setLineError] = useState<string | null>(null);
  const ingredient = ingredients.find((item) => item.id === line.ingredientId);
  useEffect(() => {
    setActualValue(line.actualQty === null ? "" : String(line.actualQty));
    setNoteValue(line.note);
    setLineError(null);
  }, [line.actualQty, line.id, line.note]);
  if (!ingredient) return null;

  const hasStoredCount = line.actualQty !== null;
  const draftText = actualValue.trim();
  const draftQty = draftText ? parseQuantityInput(actualValue) : null;
  const draftIsValid =
    draftQty !== null && Number.isFinite(draftQty) && draftQty >= 0;
  const isQuantityDirty = hasStoredCount
    ? !draftIsValid || Math.abs(draftQty! - line.actualQty!) > 0.001
    : draftText.length > 0;
  const isNoteDirty = noteValue.trim() !== line.note.trim();
  const isDraftDirty = isQuantityDirty || isNoteDirty;
  const actionMode: "match" | "confirm" | "cancel" = isDraftDirty
    ? "confirm"
    : hasStoredCount
      ? "cancel"
      : "match";

  const variance =
    draftIsValid && isQuantityDirty
      ? draftQty! - line.expectedQty
      : line.actualQty === null
        ? null
        : line.actualQty - line.expectedQty;
  const isVariance = variance !== null && Math.abs(variance) > 0.001;
  const hasPreviewCount = draftIsValid && (isDraftDirty || hasStoredCount);

  const saveCount = async (value: number | null, note: string | null) => {
    if (disabled) return;
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      setLineError("Số đếm phải >= 0");
      return;
    }
    if (
      value !== null &&
      Math.abs(value - line.expectedQty) > 0.001 &&
      !note?.trim()
    ) {
      setLineError("Vui lòng ghi chú nguyên nhân chênh lệch");
      return;
    }
    const normalizedNote = note?.trim() || null;
    const currentNote = line.note.trim() || null;
    if (
      ((value === null && line.actualQty === null) ||
        (value !== null &&
          line.actualQty !== null &&
          Math.abs(value - line.actualQty) <= 0.001)) &&
      normalizedNote === currentNote
    ) {
      return;
    }
    setIsSaving(true);
    setLineError(null);
    try {
      await onCountLine(line, value, normalizedNote);
    } catch {
      setLineError("Không lưu được");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <tr className="bg-surface-container-lowest hover:bg-surface-container-low/70">
      <td className="min-w-0 px-3 py-4">
        <p className="truncate text-sm font-semibold text-on-surface">
          {ingredient.name}
        </p>
        <p className="mt-1 truncate text-xs text-outline">
          {ingredient.category || "Chưa phân nhóm"}
        </p>
      </td>
      <td className="min-w-0 px-3 py-4">
        <span className="inline-flex items-center gap-1 text-on-surface">
          <MapPin className="h-3.5 w-3.5 text-outline" />
          {line.location}
        </span>
      </td>
      <td className="min-w-0 px-3 py-4">
        {formatNumber(line.expectedQty)} {ingredient.unit}
      </td>
      <td className="min-w-0 px-3 py-4">
        <div className="flex items-center gap-1">
          <input
            className="h-9 w-16 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-bold"
            disabled={disabled || isSaving}
            onChange={(event) => setActualValue(event.target.value)}
            placeholder="..."
            value={actualValue}
          />
          <span className="inline-block w-10 text-xs font-semibold text-on-surface">
            {isSaving ? "Đang lưu" : ingredient.unit}
          </span>
        </div>
        {lineError && (
          <p className="mt-1 text-[11px] font-bold text-error">{lineError}</p>
        )}
      </td>
      <td className="px-3 py-4">
        <span
          className={cn(
            "badge",
            !hasPreviewCount
              ? "badge-secondary"
              : isVariance
                ? "badge-destructive"
                : "badge-success",
          )}
        >
          {!hasPreviewCount
            ? "Chưa kiểm"
            : isVariance
              ? `${variance! > 0 ? "+" : ""}${formatNumber(variance!)} ${ingredient.unit}`
              : "Khớp"}
        </span>
      </td>
      <td className="min-w-0 px-3 py-4">
        <input
          aria-label={`Ghi chú cho ${ingredient.name}`}
          className="h-9 w-full min-w-0 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-[#9aa0ad]"
          disabled={disabled || isSaving}
          onChange={(event) => {
            setNoteValue(event.target.value);
            setLineError(null);
          }}
          placeholder="Ví dụ: rớt, vỡ, hư..."
          value={noteValue}
        />
      </td>
      <td className="whitespace-nowrap px-3 py-4">
        <div className="flex justify-end">
          <ActionButton
            className={cn(
              "h-9 min-w-[96px] justify-center whitespace-nowrap px-2",
              actionMode === "cancel"
                ? "border border-primary bg-surface-container-lowest text-primary hover:bg-primary-fixed"
                : "",
            )}
            disabled={disabled || isSaving}
            onClick={() => {
              if (actionMode === "confirm") {
                void saveCount(
                  draftText ? draftQty : null,
                  noteValue.trim() || null,
                );
                return;
              }
              void saveCount(
                actionMode === "cancel" ? null : line.expectedQty,
                actionMode === "cancel" ? null : noteValue.trim() || null,
              );
            }}
            variant={actionMode === "cancel" ? undefined : "primary"}
          >
            {actionMode === "cancel" ? (
              <X className="h-4 w-4 text-primary" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {actionMode === "confirm"
              ? "Xác nhận"
              : actionMode === "cancel"
                ? "Hủy"
                : "Khớp"}
          </ActionButton>
        </div>
      </td>
    </tr>
  );
}

function SuppliersScreen({
  onCreateSupplier,
  suppliers,
}: {
  onCreateSupplier: (data: CreateSupplierPayload) => Promise<void> | void;
  suppliers: Supplier[];
}) {
  const [activeSupplierId, setActiveSupplierId] = useState<string | null>(null);
  const [isCreatingSupplier, setIsCreatingSupplier] = useState(false);
  const activeSupplier =
    suppliers.find((supplier) => supplier.id === activeSupplierId) ?? null;

  if (isCreatingSupplier) {
    return (
      <CreateSupplierPage
        onBack={() => setIsCreatingSupplier(false)}
        onSubmit={onCreateSupplier}
      />
    );
  }

  if (activeSupplier) {
    return (
      <SupplierDetailPage
        supplier={activeSupplier}
        onBack={() => setActiveSupplierId(null)}
      />
    );
  }

  return (
    <SuppliersListPage
      suppliers={suppliers}
      onAddSupplier={() => setIsCreatingSupplier(true)}
      onOpenSupplier={(supplierId) => setActiveSupplierId(supplierId)}
    />
  );
}

function SuppliersListPage({
  suppliers,
  onAddSupplier,
  onOpenSupplier,
}: {
  suppliers: Supplier[];
  onAddSupplier: () => void;
  onOpenSupplier: (supplierId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "Đang cung cấp" | "Theo dõi giá" | "Tạm ngưng"
  >("all");

  const normalizedQuery = query.trim().toLowerCase();

  const totalSuppliers = suppliers.length;
  const activeCount = suppliers.filter(
    (s) => s.status === "Đang cung cấp",
  ).length;
  const watchCount = suppliers.filter(
    (s) => s.status === "Theo dõi giá",
  ).length;
  const pausedCount = suppliers.filter((s) => s.status === "Tạm ngưng").length;
  const totalRecentValue = suppliers.reduce(
    (sum, s) => sum + (s.recentValue || 0),
    0,
  );

  const filterOptions = [
    { id: "all" as const, label: "Tất cả", count: totalSuppliers },
    {
      id: "Đang cung cấp" as const,
      label: "Đang cung cấp",
      count: activeCount,
    },
    { id: "Theo dõi giá" as const, label: "Theo dõi giá", count: watchCount },
    { id: "Tạm ngưng" as const, label: "Tạm ngưng", count: pausedCount },
  ];

  const activeFilterLabel =
    filterOptions.find((opt) => opt.id === statusFilter)?.label ?? "Tất cả";

  const filteredSuppliers = suppliers.filter((supplier) => {
    const haystack = [
      supplier.name,
      supplier.code,
      supplier.phone,
      supplier.email,
      supplier.contactPerson,
      supplier.category,
      supplier.address,
      supplier.taxCode,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);
    const matchesStatus =
      statusFilter === "all" || supplier.status === statusFilter;

    return matchesQuery && matchesStatus;
  });
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(filteredSuppliers.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paginatedSuppliers = filteredSuppliers.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [normalizedQuery, statusFilter, suppliers.length]);

  return (
    <PageShell
      title="Nhà cung cấp"
      actions={
        <ActionButton onClick={onAddSupplier} variant="primary">
          <Plus className="h-4 w-4" />
          Thêm NCC
        </ActionButton>
      }
    >
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniSummary label="Tổng nhà cung cấp" value={totalSuppliers} />
        <MiniSummary label="Đang giao dịch" value={activeCount} tone="good" />
        <MiniSummary label="Theo dõi giá" value={watchCount} tone="warning" />
        <MiniSummary
          label="Giá trị nhập gần đây"
          value={formatVnd(totalRecentValue)}
          tone="info"
        />
      </section>

      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={setQuery}
            placeholder="Tìm nhà cung cấp, liên hệ, người phụ trách..."
            actions={
              <div className="relative w-full sm:w-auto">
                <IconButton
                  aria-expanded={isFilterOpen}
                  aria-haspopup="menu"
                  className={
                    statusFilter !== "all" ? "text-primary" : undefined
                  }
                  label={
                    statusFilter !== "all"
                      ? `Bộ lọc: ${activeFilterLabel}`
                      : "Bộ lọc"
                  }
                  onClick={() => setIsFilterOpen((current) => !current)}
                  variant="ghost"
                >
                  <Filter className="h-4 w-4" />
                </IconButton>
                {isFilterOpen && (
                  <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-max min-w-[148px] overflow-hidden rounded-[6px] border border-outline-variant bg-surface-container-lowest py-1 shadow-(--shadow-level-2)">
                    {filterOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(option.id);
                          setIsFilterOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-xs font-semibold transition-colors hover:bg-surface-container-low",
                          statusFilter === option.id
                            ? "bg-sidebar-active-bg text-sidebar-active-text"
                            : "text-on-surface",
                        )}
                      >
                        <span>{option.label}</span>
                        <span className="rounded-[4px] bg-surface-container-low px-1.5 py-0.5 text-[11px] font-medium text-outline">
                          {option.count}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            }
          />
        </div>

        <div className="px-3 pb-5 pt-3">
          <PaginatedTableShell
            currentPage={currentPage}
            onPageChange={setPage}
            pageCount={pageCount}
          >
            <table className="w-full min-w-[1040px] text-left">
              <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-5 py-4">Nhà cung cấp</th>
                  <th className="px-5 py-4">Liên hệ</th>
                  <th className="px-5 py-4">Số NVL</th>
                  <th className="px-5 py-4">Giá trị nhập gần đây</th>
                  <th className="px-5 py-4">Trạng thái</th>
                  <th className="px-5 py-4 text-right">Mở</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {filteredSuppliers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-outline"
                    >
                      <p className="text-sm font-bold text-on-surface">
                        Không tìm thấy nhà cung cấp nào
                      </p>
                      <p className="mt-1 text-xs">
                        Thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedSuppliers.map((supplier) => (
                    <tr
                      key={supplier.id}
                      className="hover:bg-surface-container-low/70"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-on-surface">
                          {supplier.name}
                        </p>
                        <p className="mt-1 text-xs text-outline">
                          {supplier.code || "NCC"} ·{" "}
                          {supplier.address || "Chi nhánh chính"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-bold text-on-surface">
                          {supplier.contactPerson || supplier.phone}
                        </p>
                        <p className="mt-1 text-xs text-outline">
                          {supplier.phone} · {supplier.email}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-bold text-on-surface">
                          {supplier.ingredientCount} NVL
                        </p>
                        <p className="mt-1 text-xs text-outline">
                          {supplier.category || "Hàng hóa"}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-bold text-on-surface">
                        <p className="font-bold text-on-surface">
                          {formatVnd(supplier.recentValue)}
                        </p>
                        <p className="mt-1 text-xs text-outline">
                          {supplier.paymentTerms || "Chưa thiết lập"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={cn(
                            "badge",
                            supplier.status === "Đang cung cấp"
                              ? "badge-success"
                              : supplier.status === "Theo dõi giá"
                                ? "badge-warning"
                                : "badge-secondary",
                          )}
                        >
                          {supplier.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenSupplier(supplier.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container-low"
                        >
                          Detail
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </PaginatedTableShell>
        </div>
      </Panel>
    </PageShell>
  );
}

function SupplierDetailPage({
  supplier,
  onBack,
}: {
  supplier: Supplier;
  onBack: () => void;
}) {
  const { ingredients, purchaseOrders } = useInventoryData();
  const [ingredientPage, setIngredientPage] = useState(1);
  const [orderPage, setOrderPage] = useState(1);
  const supplierIngredients = ingredients.filter(
    (item) =>
      item.supplier.toLowerCase().includes(supplier.name.toLowerCase()) ||
      supplier.name.toLowerCase().includes(item.supplier.toLowerCase()),
  );

  const supplierReceipts = purchaseOrders.filter(
    (po) =>
      po.supplier.toLowerCase().includes(supplier.name.toLowerCase()) ||
      supplier.name.toLowerCase().includes(po.supplier.toLowerCase()),
  );
  const ingredientPageSize = 4;
  const ingredientPageCount = Math.max(
    1,
    Math.ceil(supplierIngredients.length / ingredientPageSize),
  );
  const currentIngredientPage = Math.min(ingredientPage, ingredientPageCount);
  const paginatedSupplierIngredients = supplierIngredients.slice(
    (currentIngredientPage - 1) * ingredientPageSize,
    currentIngredientPage * ingredientPageSize,
  );
  const orderPageSize = 3;
  const orderPageCount = Math.max(
    1,
    Math.ceil(supplierReceipts.length / orderPageSize),
  );
  const currentOrderPage = Math.min(orderPage, orderPageCount);
  const paginatedSupplierReceipts = supplierReceipts.slice(
    (currentOrderPage - 1) * orderPageSize,
    currentOrderPage * orderPageSize,
  );

  useEffect(() => {
    setIngredientPage(1);
    setOrderPage(1);
  }, [supplier.id, supplierIngredients.length, supplierReceipts.length]);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ActionButton variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Nhà cung cấp
        </ActionButton>
        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton>
            <FileBarChart className="h-4 w-4" />
            Sao kê nhập hàng
          </ActionButton>
        </div>
      </div>

      <Panel>
        <PanelHeader
          icon={Building2}
          title={`${supplier.name} ${supplier.code ? `· ${supplier.code}` : ""}`}
          action={
            <span
              className={cn(
                "badge",
                supplier.status === "Đang cung cấp"
                  ? "badge-success"
                  : supplier.status === "Theo dõi giá"
                    ? "badge-warning"
                    : "badge-secondary",
              )}
            >
              {supplier.status}
            </span>
          }
        />
        <div className="grid gap-5 p-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniSummary
              label="Số nguyên liệu"
              value={`${supplier.ingredientCount || supplierIngredients.length} mặt hàng`}
            />
            <MiniSummary
              label="Giá trị nhập gần đây"
              value={formatVnd(supplier.recentValue)}
              tone="info"
            />
            <MiniSummary
              label="Điều khoản thanh toán"
              value={supplier.paymentTerms || "Công nợ 30 ngày"}
              tone="good"
            />
            <MiniSummary
              label="Mã số thuế"
              value={supplier.taxCode || "0314567890"}
            />
          </div>

          <div className="grid gap-3 lg:grid-cols-4">
            <InfoBlock
              title="Thông tin liên hệ"
              rows={[
                ["Người phụ trách", supplier.contactPerson || "Chưa cập nhật"],
                ["Số điện thoại", supplier.phone],
              ]}
            />
            <InfoBlock
              title="Kênh giao dịch"
              rows={[
                ["Email đặt hàng", supplier.email || "Chưa cập nhật"],
                ["Địa chỉ kho", supplier.address || "Chưa cập nhật"],
              ]}
            />
            <InfoBlock
              title="Tài chính & Pháp lý"
              rows={[
                ["Mã số thuế", supplier.taxCode || "Chưa cập nhật"],
                ["Điều khoản", supplier.paymentTerms || "Chưa thiết lập"],
              ]}
            />
            <InfoBlock
              title="Chính sách & Nhóm"
              rows={[
                ["Nhóm hàng", supplier.category || "Hàng hóa"],
                ["Trạng thái", supplier.status],
              ]}
            />
          </div>

          {supplier.notes && (
            <div className="rounded-lg bg-surface-container-low p-4 text-xs font-semibold leading-5 text-on-surface">
              <span className="font-bold text-outline uppercase tracking-wider block mb-1">
                Ghi chú giao hàng:
              </span>
              {supplier.notes}
            </div>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          icon={Boxes}
          title="Danh sách nguyên liệu cung cấp"
          action={
            <ActionButton>
              <Plus className="h-4 w-4" />
              Gán nguyên liệu
            </ActionButton>
          }
        />
        <PaginatedTableShell
          className="m-5"
          currentPage={currentIngredientPage}
          onPageChange={setIngredientPage}
          pageCount={ingredientPageCount}
        >
          <table className="w-full min-w-[760px] text-left">
            <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
              <tr>
                <th className="px-5 py-4">Nguyên liệu</th>
                <th className="px-5 py-4">Mã hàng</th>
                <th className="px-5 py-4">Nhóm</th>
                <th className="px-5 py-4">Tồn hiện tại</th>
                <th className="px-5 py-4">Giá vốn / đơn vị</th>
                <th className="px-5 py-4">Vị trí kho</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
              {supplierIngredients.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-outline"
                  >
                    Chưa có nguyên liệu nào được liên kết với nhà cung cấp này
                  </td>
                </tr>
              ) : (
                paginatedSupplierIngredients.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-container-low/70"
                  >
                    <td className="px-5 py-4 font-semibold text-on-surface">
                      {item.name}
                    </td>
                    <td className="px-5 py-4 text-outline">{item.sku}</td>
                    <td className="px-5 py-4">{item.category}</td>
                    <td className="px-5 py-4 font-bold">
                      {formatNumber(item.currentStock)} {item.unit}
                    </td>
                    <td className="px-5 py-4 font-bold text-on-surface">
                      {formatVnd(item.unitCost)} / {item.unit}
                    </td>
                    <td className="px-5 py-4 text-outline">{item.location}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </PaginatedTableShell>
      </Panel>

      {supplierReceipts.length > 0 && (
        <Panel>
          <PanelHeader icon={History} title="Phiếu nhập gần đây" />
          <PaginatedTableShell
            className="m-5"
            currentPage={currentOrderPage}
            onPageChange={setOrderPage}
            pageCount={orderPageCount}
          >
            <table className="w-full min-w-[760px] text-left">
              <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-5 py-4">Mã phiếu</th>
                  <th className="px-5 py-4">Ngày giao</th>
                  <th className="px-5 py-4">Kho nhận</th>
                  <th className="px-5 py-4">Số dòng</th>
                  <th className="px-5 py-4">Người giao</th>
                  <th className="px-5 py-4">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {paginatedSupplierReceipts.map((po) => (
                  <tr key={po.id} className="hover:bg-surface-container-low/70">
                    <td className="px-5 py-4 font-semibold text-on-surface">
                      {po.id}
                    </td>
                    <td className="px-5 py-4 text-outline">
                      {po.expectedDate} {po.expectedTime}
                    </td>
                    <td className="px-5 py-4">{po.warehouse}</td>
                    <td className="px-5 py-4 font-bold">
                      {po.lines.length} mặt hàng
                    </td>
                    <td className="px-5 py-4 text-outline">
                      {po.deliveryPerson}
                    </td>
                    <td className="px-5 py-4">
                      <span className="badge badge-success">{po.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PaginatedTableShell>
        </Panel>
      )}
    </div>
  );
}

function StockLedgerScreen() {
  const { inventoryMovements } = useInventoryData();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [page, setPage] = useState(1);
  const normalizedQuery = query.trim().toLocaleLowerCase("vi-VN");
  const filteredMovements = inventoryMovements.filter((movement) => {
    const matchesQuery =
      !normalizedQuery ||
      movement.ingredient_name
        .toLocaleLowerCase("vi-VN")
        .includes(normalizedQuery) ||
      (movement.reference_code || "")
        .toLocaleLowerCase("vi-VN")
        .includes(normalizedQuery);
    const matchesType =
      typeFilter === "all" || movement.movement_type === typeFilter;

    let matchesDate = true;
    if (dateRange.from || dateRange.to) {
      const createdTime = new Date(movement.created_at).getTime();
      if (Number.isFinite(createdTime)) {
        if (dateRange.from) {
          const fromStart = new Date(`${dateRange.from}T00:00:00`).getTime();
          if (createdTime < fromStart) matchesDate = false;
        }
        if (matchesDate && dateRange.to) {
          const toEnd = new Date(`${dateRange.to}T23:59:59.999`).getTime();
          if (createdTime > toEnd) matchesDate = false;
        }
      }
    }

    return matchesQuery && matchesType && matchesDate;
  });
  const pageSize = 15;
  const totalPages = Math.max(
    1,
    Math.ceil(filteredMovements.length / pageSize),
  );
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredMovements.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => setPage(1), [query, typeFilter, dateRange.from, dateRange.to]);

  const handleExportLedger = () => {
    const rows = [
      [
        "Thời gian",
        "Mã phiếu",
        "Nguyên liệu",
        "Loại giao dịch",
        "Số lượng",
        "Đơn vị",
        "Giá vốn",
        "Thành tiền",
        "Kho",
      ],
      ...filteredMovements.map((movement) => [
        formatMovementDate(movement.created_at),
        movement.reference_code || "—",
        movement.ingredient_name,
        movement.is_reversal
          ? "Hoàn tác phiếu nhập"
          : movementTypeLabel(movement.movement_type as StockDocumentType),
        movement.signed_quantity,
        movement.unit_symbol,
        movement.unit_cost,
        movement.total_cost,
        movement.warehouse_name || "Kho chính",
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lich-su-kho-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageShell
      className="w-full max-w-none p-4 flex flex-col gap-4"
      title="Lịch sử kho"
      actions={
        <ActionButton tone="primary" onClick={handleExportLedger}>
          <Download className="h-4 w-4" />
          Xuất file
        </ActionButton>
      }
    >
      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={setQuery}
            placeholder="Tìm nguyên liệu hoặc mã chứng từ..."
            actions={
              <div className="flex flex-nowrap items-center gap-2">
                <SelectInput
                  aria-label="Lọc loại giao dịch"
                  className="w-auto min-w-[165px]"
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                >
                  <option value="all">Tất cả giao dịch</option>
                  <option value="receipt">Nhập kho</option>
                  <option value="issue">Xuất kho</option>
                  <option value="waste">Hao hụt</option>
                  <option value="adjustment">Điều chỉnh</option>
                  <option value="stocktake_gain">Kiểm kê tăng</option>
                  <option value="stocktake_loss">Kiểm kê giảm</option>
                </SelectInput>
                <DateRangePicker value={dateRange} onChange={setDateRange} />
              </div>
            }
          />
        </div>
        <div className="px-3 pb-5 pt-3">
          <DataTableFrame>
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-surface-container-low text-xs uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-4 py-3 font-semibold">Thời gian</th>
                  <th className="px-4 py-3 font-semibold">Mã phiếu</th>
                  <th className="px-4 py-3 font-semibold">Nguyên liệu</th>
                  <th className="px-4 py-3 font-semibold">Loại</th>
                  <th className="px-4 py-3 text-right font-semibold">Số lượng</th>
                  <th className="px-4 py-3 text-right font-semibold">Giá vốn</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Thành tiền
                  </th>
                  <th className="px-4 py-3 font-semibold">Kho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {pageRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-outline"
                    >
                      Chưa có giao dịch kho phù hợp.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((movement) => (
                    <tr
                      key={movement.id}
                      className="hover:bg-surface-container-low/60"
                    >
                      <td className="px-4 py-3 text-outline">
                        {formatMovementDate(movement.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-on-surface">
                        {movement.reference_code || "—"}
                      </td>
                      <td className="px-4 py-3 font-semibold text-on-surface">
                        {movement.ingredient_name}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            movement.direction === "in" ? "success" : "warning"
                          }
                        >
                          {movement.is_reversal
                            ? "Hoàn tác phiếu nhập"
                            : movementTypeLabel(
                                movement.movement_type as StockDocumentType,
                              )}
                        </StatusBadge>
                      </td>
                      <td
                        className={cn(
                          "px-4 py-3 text-right font-semibold",
                          movement.direction === "in"
                            ? "text-success"
                            : "text-error",
                        )}
                      >
                        {movement.signed_quantity > 0 ? "+" : ""}
                        {formatNumber(movement.signed_quantity)}{" "}
                        {movement.unit_symbol}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatVnd(movement.unit_cost)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatVnd(movement.total_cost)}
                      </td>
                      <td className="px-4 py-3 text-outline">
                        {movement.warehouse_name || "Kho chính"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </DataTableFrame>
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      </Panel>
    </PageShell>
  );
}

/*
function WasteScreen() {
  const { ingredients, refresh, wasteRecords, wasteSignals } =
    useInventoryData();
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isCreateWasteOpen, setIsCreateWasteOpen] = useState(false);
  const [recordFilter, setRecordFilter] = useState<WasteRecordFilter>("all");
  const [page, setPage] = useState(1);
  const wasteRecordList = wasteRecords;
  const totalWaste = wasteRecordList.reduce((sum, item) => sum + item.value, 0);
  const postedWaste = wasteRecordList.filter(
    (item) => item.status === "posted",
  );
  const waitingWaste = wasteRecordList.filter(
    (item) => item.status === "waiting_approval",
  );
  const draftWaste = wasteRecordList.filter((item) => item.status === "draft");
  const postedValue = postedWaste.reduce((sum, item) => sum + item.value, 0);
  const waitingValue = waitingWaste.reduce((sum, item) => sum + item.value, 0);
  const pendingWorkCount =
    waitingWaste.length + draftWaste.length + wasteSignals.length;
  const highestRecord = wasteRecordList.reduce<WasteRecord | null>(
    (highest, item) =>
      highest === null || item.value > highest.value ? item : highest,
    null,
  );
  const filterOptions: Array<{ id: WasteRecordFilter; label: string }> = [
    { id: "all", label: "Tất cả phiếu" },
    { id: "waiting_approval", label: "Chờ duyệt" },
    { id: "draft", label: "Nháp" },
    { id: "posted", label: "Đã trừ tồn" },
  ];
  const activeFilterLabel =
    filterOptions.find((option) => option.id === recordFilter)?.label ??
    "Tất cả phiếu";
  const visibleWasteRecords = wasteRecordList.filter(
    (record) => recordFilter === "all" || record.status === recordFilter,
  );
  const pageSize = 15;
  const pageCount = Math.max(
    1,
    Math.ceil(visibleWasteRecords.length / pageSize),
  );
  const currentPage = Math.min(page, pageCount);
  const paginatedWasteRecords = visibleWasteRecords.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [recordFilter, wasteRecordList.length]);

  const handleCreateWasteRecord = async (draft: WasteRecordDraft) => {
    const ingredient = ingredients.find(
      (item) => item.name === draft.ingredient,
    );
    if (!ingredient) return;
    const quantity = Number(draft.quantity.replace(/[^\d.-]/g, "")) || 0;
    await createWasteRecord({
      ingredient_id: ingredient.id,
      quantity,
      reason: draft.reason,
      station: draft.station,
      note: draft.linkedDoc,
    });
    setRecordFilter("all");
    setIsCreateWasteOpen(false);
    refresh();
  };
  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={Trash2}
          label="Giá trị hao hụt kho"
          value={formatVnd(totalWaste)}
          helper={`${wasteRecordList.length} phiếu phát sinh`}
          tone="warning"
        />
        <MetricCard
          icon={CheckCircle2}
          label="Đã trừ tồn"
          value={formatVnd(postedValue)}
          helper={`${postedWaste.length} phiếu đã ghi sổ`}
          tone="good"
        />
        <MetricCard
          icon={Target}
          label="Chờ xác minh"
          value={`${pendingWorkCount} mục`}
          helper={`${waitingWaste.length + draftWaste.length} phiếu + ${wasteSignals.length} gợi ý`}
          tone="info"
        />
        <MetricCard
          icon={Calculator}
          label="Nguyên nhân lớn nhất"
          value={highestRecord ? wasteTypeLabel(highestRecord.type) : "Chưa có"}
          helper={highestRecord ? formatVnd(highestRecord.value) : formatVnd(0)}
          tone="danger"
        />
      </section>

      <Panel>
        <PanelHeader icon={AlertTriangle} title="Phát hiện cần xác minh" />
        <div className="grid gap-3 p-5 lg:grid-cols-3">
          {wasteSignals.map((signal) => (
            <WasteSignalCard key={signal.id} signal={signal} />
          ))}
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          icon={Trash2}
          title="Phiếu hao hụt kho"
          action={
            <div className="flex flex-wrap justify-end gap-2">
              <ActionButton
                onClick={() => setIsCreateWasteOpen(true)}
                variant="primary"
              >
                <Plus className="h-4 w-4" />
                Ghi nhận thủ công
              </ActionButton>
              <div className="relative">
                <IconButton
                  aria-expanded={isFilterOpen}
                  aria-haspopup="menu"
                  className={
                    recordFilter !== "all"
                      ? "text-primary"
                      : undefined
                  }
                  label={
                    recordFilter !== "all"
                      ? `Bộ lọc: ${activeFilterLabel}`
                      : "Bộ lọc"
                  }
                  onClick={() => setIsFilterOpen((current) => !current)}
                  variant="ghost"
                >
                  <Filter className="h-4 w-4" />
                </IconButton>
                {isFilterOpen && (
                  <div className="absolute right-0 top-11 z-20 w-max min-w-[148px] overflow-hidden rounded-[6px] border border-outline-variant bg-surface-container-lowest py-1 shadow-(--shadow-level-2)">
                    {filterOptions.map((option) => (
                      <button
                        className={cn(
                          "flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-xs font-semibold transition-colors hover:bg-surface-container-low",
                          recordFilter === option.id
                            ? "text-primary"
                            : "text-on-surface",
                        )}
                        key={option.id}
                        onClick={() => {
                          setRecordFilter(option.id);
                          setIsFilterOpen(false);
                        }}
                        type="button"
                      >
                        {option.label}
                        {recordFilter === option.id && (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          }
        />
        <div className="grid gap-4 p-5">
          <PaginatedTableShell
            currentPage={currentPage}
            onPageChange={setPage}
            pageCount={pageCount}
          >
            <table className="w-full min-w-[1120px] text-left">
              <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-5 py-4">Phiếu</th>
                  <th className="px-5 py-4">Nguồn phát sinh</th>
                  <th className="px-5 py-4">Nguyên liệu</th>
                  <th className="px-5 py-4">Loại / lý do</th>
                  <th className="px-5 py-4">Số lượng</th>
                  <th className="px-5 py-4">Giá trị</th>
                  <th className="px-5 py-4">Tồn kho</th>
                  <th className="px-5 py-4">Trạng thái</th>
                  <th className="px-5 py-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-[13px] font-semibold">
                {paginatedWasteRecords.map((record) => {
                  const status = wasteStatusMeta(record.status);
                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-surface-container-low/70"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-on-surface">
                          {record.id}
                        </p>
                        <p className="mt-1 text-xs text-outline">
                          {record.createdAt} · {record.createdBy}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-bold">{record.source}</p>
                        <p className="mt-1 text-xs text-outline">
                          {record.station}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold">{record.ingredient}</p>
                        <p className="mt-1 text-xs text-outline">
                          {record.warehouse} / {record.location}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="badge badge-secondary">
                          {wasteTypeLabel(record.type)}
                        </span>
                        <p className="mt-2 text-xs text-outline">
                          {record.reason}
                        </p>
                      </td>
                      <td className="px-5 py-4">{record.quantity}</td>
                      <td className="px-5 py-4 font-semibold">
                        {formatVnd(record.value)}
                      </td>
                      <td className="px-5 py-4">
                        <p className={cn("font-bold", status.tone)}>
                          {record.stockEffect}
                        </p>
                        <p className="mt-1 text-xs text-outline">
                          {record.linkedDoc}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className={cn("badge", status.badge)}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        {record.status === "waiting_approval" ? (
                          <ActionButton className="h-8 px-3">
                            <CheckCircle2 className="h-4 w-4" />
                            Duyệt trừ tồn
                          </ActionButton>
                        ) : (
                          <ActionButton className="h-8 px-3">
                            Xem phiếu
                          </ActionButton>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {visibleWasteRecords.length === 0 && (
                  <tr>
                    <td
                      className="px-5 py-8 text-center text-sm font-semibold text-outline"
                      colSpan={9}
                    >
                      Không có phiếu hao hụt khớp bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </PaginatedTableShell>
        </div>
      </Panel>
      <CreateWasteDrawer
        onClose={() => setIsCreateWasteOpen(false)}
        onSubmit={handleCreateWasteRecord}
        open={isCreateWasteOpen}
      />
    </>
  );
}

function CreateWasteDrawer({
  onClose,
  onSubmit,
  open,
}: {
  onClose: () => void;
  onSubmit: (draft: WasteRecordDraft) => void;
  open: boolean;
}) {
  const { ingredients } = useInventoryData();
  const [formData, setFormData] = useState({
    ingredient: ingredients[0]?.name ?? "",
    warehouse: "Kho mát",
    location: "Kệ R2",
    station: "Kho",
    source: "Ghi nhận thủ công",
    type: "damaged" as WasteType,
    quantity: "0.3 kg",
    value: "36000",
    linkedDoc: "Ảnh/chứng từ",
    reason: "",
  });

  useEffect(() => {
    if (!open || formData.ingredient || !ingredients[0]) return;
    setFormData((current) => ({
      ...current,
      ingredient: ingredients[0].name,
      quantity: `0.1 ${ingredients[0].unit}`,
    }));
  }, [formData.ingredient, ingredients, open]);

  if (!open) return null;

  const inputClass =
    "h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-[#9aa0ad] outline-none focus:border-primary";
  const textareaClass =
    "w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-[#9aa0ad] outline-none focus:border-primary resize-none";

  const updateField = (field: keyof typeof formData, value: string) => {
    setFormData((current) => ({ ...current, [field]: value }));
  };

  const handleIngredientChange = (ingredientName: string) => {
    const ingredient = ingredients.find((item) => item.name === ingredientName);
    const [warehouse = formData.warehouse, location = formData.location] =
      ingredient?.location.split(" / ") ?? [];

    setFormData((current) => ({
      ...current,
      ingredient: ingredientName,
      warehouse,
      location,
      quantity: ingredient ? `0.1 ${ingredient.unit}` : current.quantity,
    }));
  };

  const handleSubmit = (status: WasteRecordDraft["status"]) => {
    const value = Number(formData.value.replace(/[^\d.-]/g, "")) || 0;
    onSubmit({
      ingredient: formData.ingredient,
      warehouse: formData.warehouse,
      location: formData.location,
      station: formData.station,
      source: formData.source,
      reason: formData.reason.trim() || "Ghi nhận thủ công",
      type: formData.type,
      quantity: formData.quantity,
      value,
      linkedDoc: formData.linkedDoc.trim() || "Chưa có chứng từ",
      status,
    });
  };

  return (
    <Drawer
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <ActionButton onClick={onClose}>Hủy</ActionButton>
          <ActionButton onClick={() => handleSubmit("draft")}>
            Lưu nháp
          </ActionButton>
          <ActionButton
            onClick={() => handleSubmit("waiting_approval")}
            variant="primary"
          >
            Gửi duyệt
          </ActionButton>
        </div>
      }
      onClose={onClose}
      title="Ghi nhận hao hụt kho"
    >
      <div className="grid gap-5">
        <DrawerSection title="1. Hàng hóa hao hụt">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nguyên liệu">
              <SelectInput
                className={inputClass}
                value={formData.ingredient}
                onChange={(event) => handleIngredientChange(event.target.value)}
              >
                {ingredients.map((item) => (
                  <option key={item.id} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Loại hao hụt">
              <SelectInput
                className={inputClass}
                value={formData.type}
                onChange={(event) =>
                  updateField("type", event.target.value as WasteType)
                }
              >
                <option value="damaged">Hư hỏng</option>
                <option value="expired">Hết hạn</option>
                <option value="lost">Mất mát</option>
                <option value="prep_loss">Hao hụt sơ chế</option>
              </SelectInput>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Số lượng hao hụt">
              <input
                className={inputClass}
                value={formData.quantity}
                onChange={(event) =>
                  updateField("quantity", event.target.value)
                }
                placeholder="VD: 0.5 kg"
              />
            </Field>
            <Field label="Giá trị tạm tính">
              <input
                className={inputClass}
                inputMode="numeric"
                value={formData.value}
                onChange={(event) => updateField("value", event.target.value)}
                placeholder="VD: 36000"
              />
            </Field>
          </div>
        </DrawerSection>

        <DrawerSection title="2. Kho, vị trí và nguồn phát sinh">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kho">
              <SelectInput
                className={inputClass}
                value={formData.warehouse}
                onChange={(event) =>
                  updateField("warehouse", event.target.value)
                }
              >
                <option>Kho mát</option>
                <option>Kho lạnh</option>
                <option>Kho khô</option>
                <option>Kho chính</option>
              </SelectInput>
            </Field>
            <Field label="Vị trí">
              <input
                className={inputClass}
                value={formData.location}
                onChange={(event) =>
                  updateField("location", event.target.value)
                }
                placeholder="VD: Kệ R2"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Khu vực phát sinh">
              <SelectInput
                className={inputClass}
                value={formData.station}
                onChange={(event) => updateField("station", event.target.value)}
              >
                <option>Kho</option>
                <option>Sơ chế</option>
                <option>Bar</option>
                <option>Pastry</option>
                <option>Bếp nóng</option>
              </SelectInput>
            </Field>
            <Field label="Nguồn phát sinh">
              <SelectInput
                className={inputClass}
                value={formData.source}
                onChange={(event) => updateField("source", event.target.value)}
              >
                <option>Ghi nhận thủ công</option>
                <option>Kiểm kê phát hiện lệch</option>
                <option>Hàng hư trong ca</option>
                <option>Hết hạn sử dụng</option>
                <option>Sơ chế tại bếp trung tâm</option>
                <option>Bên nhận báo thiếu</option>
              </SelectInput>
            </Field>
          </div>
        </DrawerSection>

        <DrawerSection title="3. Lý do và chứng từ">
          <Field label="Lý do chi tiết">
            <textarea
              className={textareaClass}
              onChange={(event) => updateField("reason", event.target.value)}
              placeholder="VD: Héo lá sau kiểm ca sáng, có ảnh đính kèm"
              rows={3}
              value={formData.reason}
            />
          </Field>
          <Field label="Chứng từ liên quan">
            <input
              className={inputClass}
              value={formData.linkedDoc}
              onChange={(event) => updateField("linkedDoc", event.target.value)}
              placeholder="VD: Ảnh kiểm hàng, SC-0032, ISS-00142"
            />
          </Field>
        </DrawerSection>
      </div>
    </Drawer>
  );
}

function WasteSignalCard({ signal }: { signal: WasteSignal }) {
  return (
    <article className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4">
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
            signal.severity === "danger" && "bg-error-container text-error",
            signal.severity === "warning" && "bg-amber-50 text-amber-600",
            signal.severity === "info" && "bg-primary-fixed text-primary",
          )}
        >
          <AlertTriangle className="h-5 w-5" />
        </span>
        <span className="badge badge-secondary">{signal.id}</span>
      </div>
      <div className="mt-4">
        <h3 className="text-sm font-semibold">{signal.title}</h3>
        <p className="mt-1 text-xs font-semibold leading-5 text-outline">
          {signal.reason}
        </p>
      </div>
      <div className="mt-4 grid gap-2 text-xs font-semibold">
        <div className="flex justify-between gap-3">
          <span className="text-outline">Nguồn</span>
          <span className="text-right font-bold">{signal.source}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-outline">Nguyên liệu</span>
          <span className="text-right font-bold">{signal.ingredient}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-outline">Kho/vị trí</span>
          <span className="text-right font-bold">{signal.warehouse}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-outline">Lệch dự kiến</span>
          <span className="text-right font-bold">
            {signal.quantity} · {formatVnd(signal.estimatedValue)}
          </span>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-outline">
          {signal.detectedAt}
        </span>
        <ActionButton className="h-8 px-3">{signal.action}</ActionButton>
      </div>
    </article>
  );
}

*/

/* Legacy waste UI retained only for historical compatibility; it is not
 * reachable from the product navigation. Stocktake is the source of truth
 * for new loss/variance records.
function WasteScreen() {
  const { activeWarehouseId, ingredients, refresh, wasteRecords } =
    useInventoryData();
  const [isCreateWasteOpen, setIsCreateWasteOpen] = useState(false);
  const [recordFilter, setRecordFilter] = useState<WasteRecordFilter>("all");
  const [page, setPage] = useState(1);
  const visibleWasteRecords = wasteRecords.filter(
    (record) => recordFilter === "all" || record.sourceType === recordFilter,
  );
  const totalValue = visibleWasteRecords.reduce(
    (sum, record) => sum + record.value,
    0,
  );
  const directRecords = wasteRecords.filter(
    (record) => record.sourceType === "direct",
  );
  const stockCountRecords = wasteRecords.filter(
    (record) => record.sourceType === "stock_count",
  );
  const pageSize = 15;
  const pageCount = Math.max(
    1,
    Math.ceil(visibleWasteRecords.length / pageSize),
  );
  const currentPage = Math.min(page, pageCount);
  const pageRows = visibleWasteRecords.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  useEffect(() => setPage(1), [recordFilter, wasteRecords.length]);

  const handleCreateWasteRecord = async (draft: WasteRecordDraft) => {
    const ingredient = ingredients.find(
      (item) => item.id === draft.ingredient,
    );
    const quantity = Number(draft.quantity.replace(",", "."));
    if (!ingredient || !Number.isFinite(quantity) || quantity <= 0) return;
    await createWasteRecord({
      ingredient_id: ingredient.id,
      quantity,
      reason: draft.reason.trim() || "Hao hụt trực tiếp",
      station: draft.station.trim() || null,
      note: null,
      warehouse_id: activeWarehouseId,
    });
    setIsCreateWasteOpen(false);
    setRecordFilter("all");
    refresh();
  };

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={Trash2}
          label="Tổng giá trị hao hụt"
          value={formatVnd(totalValue)}
          helper={`${visibleWasteRecords.length} dòng theo bộ lọc`}
          tone="warning"
        />
        <MetricCard
          icon={Trash2}
          label="Hao hụt trực tiếp"
          value={formatVnd(
            directRecords.reduce((sum, record) => sum + record.value, 0),
          )}
          helper={`${directRecords.length} dòng ghi nhận trực tiếp`}
          tone="info"
        />
        <MetricCard
          icon={CheckCircle2}
          label="Từ kiểm kê kho"
          value={formatVnd(
            stockCountRecords.reduce((sum, record) => sum + record.value, 0),
          )}
          helper={`${stockCountRecords.length} dòng chênh lệch âm`}
          tone="danger"
        />
        <MetricCard
          icon={Calculator}
          label="Tồn đã điều chỉnh"
          value={`${wasteRecords.length} dòng`}
          helper="Tất cả đã trừ tồn qua chứng từ"
          tone="good"
        />
      </section>

      <Panel>
        <PanelHeader
          icon={Trash2}
          title="Hao hụt kho"
          action={
            <div className="flex flex-wrap justify-end gap-2">
              <ActionButton
                onClick={() => setIsCreateWasteOpen(true)}
                variant="primary"
              >
                <Plus className="h-4 w-4" />
                Ghi nhận trực tiếp
              </ActionButton>
              <SelectInput
                aria-label="Lọc nguồn hao hụt"
                value={recordFilter}
                onChange={(event) => setRecordFilter(event.target.value as WasteRecordFilter)}
              >
                <option value="all">Tất cả nguồn</option>
                <option value="direct">Ghi nhận trực tiếp</option>
                <option value="stock_count">Từ kiểm kê kho</option>
              </SelectInput>
            </div>
          }
        />
        <div className="p-5">
          <PaginatedTableShell
            currentPage={currentPage}
            onPageChange={setPage}
            pageCount={pageCount}
          >
            <table className="w-full min-w-[980px] table-fixed text-left">
              <colgroup>
                <col className="w-[15%]" />
                <col className="w-[15%]" />
                <col className="w-[19%]" />
                <col className="w-[25%]" />
                <col className="w-[10%]" />
                <col className="w-[10%]" />
                <col className="w-[6%]" />
              </colgroup>
              <thead className="border-b border-outline-variant bg-surface-container-low text-[11px] font-semibold uppercase tracking-wide text-outline">
                <tr>
                  <th className="px-4 py-3">Chứng từ</th>
                  <th className="px-4 py-3">Nguồn phát sinh</th>
                  <th className="px-4 py-3">Nguyên liệu / kho</th>
                  <th className="px-4 py-3">Lý do</th>
                  <th className="px-4 py-3 text-right">Số lượng</th>
                  <th className="px-4 py-3 text-right">Giá trị</th>
                  <th className="px-4 py-3 text-right">Tồn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-sm">
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-outline">
                      Chưa có hao hụt phù hợp.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((record) => (
                    <tr key={`${record.sourceType}-${record.id}`} className="hover:bg-surface-container-low/60">
                      <td className="truncate px-4 py-4 font-semibold" title={record.linkedDoc}>
                        {record.linkedDoc}
                        <p className="mt-1 truncate text-xs font-normal text-outline">
                          {record.createdAt} · {record.createdBy}
                        </p>
                      </td>
                      <td className="truncate px-4 py-4" title={record.source}>
                        <StatusBadge tone={record.sourceType === "stock_count" ? "primary" : "warning"}>
                          {record.sourceType === "stock_count" ? "Từ kiểm kê" : "Trực tiếp"}
                        </StatusBadge>
                        <p className="mt-1 truncate text-xs text-outline">{record.station}</p>
                      </td>
                      <td className="truncate px-4 py-4" title={`${record.ingredient} · ${record.warehouse}`}>
                        <p className="truncate font-semibold">{record.ingredient}</p>
                        <p className="mt-1 truncate text-xs text-outline">{record.warehouse}</p>
                      </td>
                      <td className="truncate px-4 py-4 text-outline" title={record.reason}>
                        {record.reason}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right font-semibold">
                        {record.quantity}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right font-semibold">
                        {formatVnd(record.value)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right">
                        <StatusBadge tone="danger">Đã trừ</StatusBadge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </PaginatedTableShell>
        </div>
      </Panel>
      <CreateWasteDrawer
        onClose={() => setIsCreateWasteOpen(false)}
        onSubmit={handleCreateWasteRecord}
        open={isCreateWasteOpen}
      />
    </>
  );
}

function CreateWasteDrawer({
  onClose,
  onSubmit,
  open,
}: {
  onClose: () => void;
  onSubmit: (draft: WasteRecordDraft) => void;
  open: boolean;
}) {
  const { ingredients } = useInventoryData();
  const [formData, setFormData] = useState<WasteRecordDraft>({
    ingredient: "",
    station: "Kho",
    reason: "",
    quantity: "",
  });

  useEffect(() => {
    if (open) {
      setFormData({ ingredient: "", station: "Kho", reason: "", quantity: "" });
    }
  }, [open]);

  if (!open) return null;

  return (
    <Drawer
      footer={
        <div className="flex justify-end gap-2">
          <ActionButton onClick={onClose}>Hủy</ActionButton>
          <ActionButton onClick={() => onSubmit(formData)} variant="primary">
            Ghi nhận hao hụt
          </ActionButton>
        </div>
      }
      onClose={onClose}
      title="Ghi nhận hao hụt trực tiếp"
    >
      <div className="grid gap-4">
        <Field label="Nguyên liệu">
          <SelectInput
            value={formData.ingredient}
            onChange={(event) =>
              setFormData((current) => ({ ...current, ingredient: event.target.value }))
            }
          >
            <option value="">Chọn nguyên liệu</option>
            {ingredients.map((ingredient) => (
              <option key={ingredient.id} value={ingredient.id}>
                {ingredient.name} · {ingredient.unit}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Số lượng hao hụt">
            <TextInput
              inputMode="decimal"
              placeholder="VD: 1.5"
              value={formData.quantity}
              onChange={(event) =>
                setFormData((current) => ({ ...current, quantity: event.target.value }))
              }
            />
          </Field>
          <Field label="Khu vực phát sinh">
            <TextInput
              placeholder="VD: Kho, sơ chế, bếp"
              value={formData.station}
              onChange={(event) =>
                setFormData((current) => ({ ...current, station: event.target.value }))
              }
            />
          </Field>
        </div>
        <Field label="Lý do / ghi chú">
          <TextAreaInput
            placeholder="VD: Rơi vỡ khi lấy hàng, hư do bảo quản..."
            rows={4}
            value={formData.reason}
            onChange={(event) =>
              setFormData((current) => ({ ...current, reason: event.target.value }))
            }
          />
        </Field>
        <p className="text-xs text-outline">
          Hao hụt trực tiếp sẽ được ghi sổ và trừ tồn ngay. Chênh lệch âm từ kiểm kê được đồng bộ tự động, không tạo phiếu thủ công lần nữa.
        </p>
      </div>
    </Drawer>
  );
}

*/

function IngredientDetailDrawer({
  initialAction,
  ingredient,
  onClose,
  onDelete,
  onOpenAdjustment,
  onOpenReceipt,
  onUpdate,
}: {
  initialAction?: "edit" | "delete" | null;
  ingredient: Ingredient | null;
  onClose: () => void;
  onDelete: (ingredientId: string) => Promise<void>;
  onOpenAdjustment: () => void;
  onOpenReceipt: () => void;
  onUpdate: (
    ingredientId: string,
    payload: {
      name: string;
      category: string;
      unitId: string;
      minStock: number;
      warehouseId: string;
    },
  ) => Promise<void>;
}) {
  const { activeWarehouseId, inventoryMovements, units } = useInventoryData();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isActionSaving, setIsActionSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    category: "",
    unitId: "",
    minStock: "0",
  });
  const [ingredientCategories, setIngredientCategories] = useState<
    IngredientCategoryDto[]
  >([]);
  const [isCategoryCreateOpen, setIsCategoryCreateOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [isCategorySaving, setIsCategorySaving] = useState(false);
  const [ingredientLots, setIngredientLots] = useState<IngredientLotDto[]>([]);
  const createCategoryOptionValue = "__create_ingredient_category__";

  useEffect(() => {
    if (!ingredient) return;
    setEditForm({
      name: ingredient.name,
      category: ingredient.category,
      unitId: ingredient.unitId,
      minStock: String(ingredient.minStock),
    });
    setActionError(null);
    void listIngredientLots(ingredient.id)
      .then(setIngredientLots)
      .catch(() => setIngredientLots([]));
  }, [ingredient]);

  useEffect(() => {
    if (!ingredient || !initialAction) return;
    setActionError(null);
    if (initialAction === "edit") {
      setIsEditOpen(true);
      setIsDeleteOpen(false);
    } else {
      setIsDeleteOpen(true);
      setIsEditOpen(false);
    }
  }, [ingredient, initialAction]);

  useEffect(() => {
    if (!isEditOpen) return;
    void listIngredientCategories()
      .then(setIngredientCategories)
      .catch(() => setIngredientCategories([]));
  }, [isEditOpen]);

  if (!ingredient) return null;

  const status = stockStatus(ingredient);
  const meta = stockStatusMeta(status);
  const recentMovements = inventoryMovements
    .filter((movement) => movement.ingredient_id === ingredient.id)
    .slice(0, 8);
  const hasOnHandStock = Math.abs(ingredient.currentStock) > 1e-9;
  const stockBaseUnits = units.filter(isStockBaseUnit);
  const hasPackaging = Boolean(
    ingredient.packToBaseFactor > 1 &&
      ingredient.purchaseUnit &&
      ingredient.purchaseUnit !== ingredient.unit,
  );
  const displayUnit = hasPackaging ? ingredient.purchaseUnit : ingredient.unit;
  const displayUnitCost = hasPackaging
    ? ingredient.purchaseUnitCost
    : ingredient.unitCost;
  const displayLastCost = hasPackaging
    ? ingredient.purchaseLastCost
    : ingredient.lastPurchaseCost;

  const priceRows: Array<[string, string]> = [
    [
      "Giá vốn theo đơn vị nhập",
      `${formatVnd(displayUnitCost)} / ${displayUnit}`,
    ],
    ...(hasPackaging
      ? [
          [
            "Giá vốn quy đổi (bếp)",
            `${formatVnd(Math.round(ingredient.unitCost))} / ${ingredient.unit}`,
          ] as [string, string],
        ]
      : []),
    [
      "Giá nhập gần nhất",
      `${formatVnd(displayLastCost)} / ${displayUnit}`,
    ],
  ];
  if (ingredient.previousPurchaseCost !== null) {
    const prevCost = hasPackaging
      ? ingredient.previousPurchaseCost * ingredient.packToBaseFactor
      : ingredient.previousPurchaseCost;
    priceRows.push([
      "Giá nhập trước đó",
      `${formatVnd(prevCost)} / ${displayUnit}`,
    ]);
  }

  const updateEditField = (field: keyof typeof editForm, value: string) => {
    setEditForm((current) => ({ ...current, [field]: value }));
    setActionError(null);
  };

  const closeAction = () => {
    setIsEditOpen(false);
    setIsDeleteOpen(false);
    onClose();
  };

  const submitEdit = async () => {
    const name = editForm.name.trim();
    const category = editForm.category.trim();
    const minStock = Number(editForm.minStock);
    if (!name || !category || !editForm.unitId) {
      setActionError("Vui lòng nhập tên, nhóm và đơn vị nguyên liệu.");
      return;
    }
    if (!Number.isFinite(minStock) || minStock < 0) {
      setActionError("Mức tồn tối thiểu không được âm.");
      return;
    }
    setIsActionSaving(true);
    setActionError(null);
    try {
      await onUpdate(ingredient.id, {
        name,
        category,
        unitId: editForm.unitId,
        minStock,
        warehouseId: activeWarehouseId ?? "",
      });
      setIsEditOpen(false);
      onClose();
    } catch (caughtError) {
      setActionError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể cập nhật nguyên liệu.",
      );
    } finally {
      setIsActionSaving(false);
    }
  };

  const createCategoryForIngredient = async () => {
    const name = newCategoryName.trim();
    if (!name) {
      setCategoryError("Nhập tên nhóm nguyên liệu.");
      return;
    }
    setIsCategorySaving(true);
    setCategoryError(null);
    try {
      const created = await createIngredientCategory(name);
      setIngredientCategories((current) =>
        [
          ...current.filter((category) => category.id !== created.id),
          created,
        ].sort((left, right) => left.name.localeCompare(right.name, "vi")),
      );
      updateEditField("category", created.name);
      setNewCategoryName("");
      setIsCategoryCreateOpen(false);
    } catch (caughtError) {
      setCategoryError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tạo nhóm nguyên liệu.",
      );
    } finally {
      setIsCategorySaving(false);
    }
  };

  const confirmDelete = async () => {
    setIsActionSaving(true);
    setActionError(null);
    try {
      await onDelete(ingredient.id);
      setIsDeleteOpen(false);
      onClose();
    } catch (caughtError) {
      setActionError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể xóa nguyên liệu.",
      );
    } finally {
      setIsActionSaving(false);
    }
  };

  return (
    <>
      {!initialAction && (
        <Drawer
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <ActionButton onClick={onOpenReceipt} variant="primary">
                <PackagePlus className="h-4 w-4" />
                Nhập kho
              </ActionButton>
              <ActionButton onClick={onOpenAdjustment}>Điều chỉnh</ActionButton>
            </div>
          }
          onClose={onClose}
          title={
            <>
              <h2 className="text-xl font-bold leading-tight text-on-surface">
                {ingredient.name}
              </h2>
              <p className="mt-1 text-xs font-semibold text-outline">
                {ingredient.sku} · {ingredient.category}
              </p>
            </>
          }
          wrapContent={false}
        >
          <Panel className="p-5">
            <div className="grid gap-5">
              <div className="grid gap-4 lg:grid-cols-[1.4fr_1.2fr_0.8fr_0.8fr]">
                <section className="rounded-lg border border-outline-variant p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold">Tồn kho</h3>
                    <span className={cn("badge", meta.badge)}>
                      {meta.label}
                    </span>
                  </div>
                  <StockLevel ingredient={ingredient} />
                </section>
                <InfoBlock title="Giá" rows={priceRows} />
                <InfoBlock
                  title="Đơn vị & Quy cách"
                  rows={[
                    ["Đơn vị nhập mua", ingredient.purchaseUnit],
                    ...(hasPackaging
                      ? [
                          [
                            "Quy cách đóng gói",
                            ingredient.packageLabel || ingredient.conversion,
                          ],
                          [
                            "Đơn vị chế biến (bếp)",
                            ingredient.unit,
                          ],
                        ] as Array<[string, string]>
                      : [["Đơn vị lưu kho", ingredient.unit] as [string, string]]),
                  ]}
                />
                <InfoBlock
                  title="Vị trí lưu kho"
                  rows={[["Vị trí", ingredient.location]]}
                />
              </div>
              <section>
                <h3 className="mb-3 text-sm font-bold">
                  Nguồn hàng &amp; Lô nhập kho
                </h3>
                <DataTableFrame>
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead className="bg-surface-container-low uppercase tracking-wide text-outline">
                      <tr>
                        <th className="px-4 py-3 font-semibold">
                          Nhà cung cấp
                        </th>
                        <th className="px-4 py-3 font-semibold">Chứng từ</th>
                        <th className="px-4 py-3 font-semibold">Quy cách</th>
                        <th className="px-4 py-3 !text-right font-semibold">
                          Đã nhập
                        </th>
                        <th className="px-4 py-3 !text-right font-semibold">
                          Giá nhập
                        </th>
                        <th className="px-4 py-3 !text-right font-semibold">
                          Ngày nhập
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {ingredientLots.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-outline"
                          >
                            Chưa có lô nhập kho nào cho nguyên liệu này.
                          </td>
                        </tr>
                      ) : (
                        ingredientLots.map((lot) => (
                          <tr
                            key={lot.id}
                            className="hover:bg-surface-container-low/60"
                          >
                            <td className="px-4 py-3 font-medium text-on-surface">
                              {lot.supplier_name}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-outline">
                              {lot.document_number}
                            </td>
                            <td className="px-4 py-3 text-outline">
                              {lot.package_label}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 !text-right font-medium text-on-surface">
                              {formatNumber(lot.quantity)} {lot.unit_symbol}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 !text-right font-medium text-on-surface">
                              {formatVnd(lot.unit_cost)}
                              {lot.unit_symbol ? (
                                <span className="text-[11px] font-normal text-outline">
                                  /{lot.unit_symbol}
                                </span>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 !text-right text-outline">
                              {lot.received_at
                                ? formatMovementDate(lot.received_at)
                                : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </DataTableFrame>
              </section>
              <section>
                <h3 className="mb-3 text-sm font-bold">
                  Lịch sử nhập xuất gần đây
                </h3>
                <DataTableFrame>
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead className="bg-surface-container-low uppercase tracking-wide text-outline">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Thời gian</th>
                        <th className="px-4 py-3 font-semibold">Chứng từ</th>
                        <th className="px-4 py-3 font-semibold">Loại</th>
                        <th className="px-4 py-3 !text-right font-semibold">
                          Số lượng
                        </th>
                        <th className="px-4 py-3 !text-right font-semibold">
                          Đơn giá
                        </th>
                        <th className="px-4 py-3 !text-right font-semibold">
                          Thành tiền
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {recentMovements.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-10 text-center text-outline"
                          >
                            Chưa có giao dịch kho cho nguyên liệu này.
                          </td>
                        </tr>
                      ) : (
                        recentMovements.map((movement) => (
                          <tr
                            key={movement.id}
                            className="hover:bg-surface-container-low/60"
                          >
                            <td className="whitespace-nowrap px-4 py-3 text-outline">
                              {formatMovementDate(movement.created_at)}
                            </td>
                            <td className="px-4 py-3 font-medium text-on-surface">
                              {movement.reference_code || "—"}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                tone={
                                  movement.direction === "in"
                                    ? "success"
                                    : "warning"
                                }
                              >
                                {movementTypeLabel(
                                  movement.movement_type as StockDocumentType,
                                )}
                              </StatusBadge>
                            </td>
                            <td
                              className={cn(
                                "whitespace-nowrap px-4 py-3 text-right font-semibold",
                                movement.direction === "in"
                                  ? "text-success"
                                  : "text-error",
                              )}
                            >
                              {movement.signed_quantity > 0 ? "+" : ""}
                              {formatNumber(movement.signed_quantity)}{" "}
                              {movement.unit_symbol}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {movement.unit_cost > 0
                                ? formatVnd(movement.unit_cost)
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                              {movement.total_cost > 0
                                ? formatVnd(movement.total_cost)
                                : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </DataTableFrame>
              </section>
            </div>
          </Panel>
        </Drawer>
      )}
      <Modal
        open={isEditOpen}
        title="Sửa nguyên liệu"
        onClose={closeAction}
        closeDisabled={isActionSaving}
        onSubmit={(event) => {
          event.preventDefault();
          void submitEdit();
        }}
        footer={
          <>
            <ActionButton disabled={isActionSaving} onClick={closeAction}>
              Hủy
            </ActionButton>
            <ActionButton
              disabled={isActionSaving}
              type="submit"
              variant="primary"
            >
              {isActionSaving ? "Đang lưu..." : "Lưu thay đổi"}
            </ActionButton>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên nguyên liệu">
            <TextInput
              value={editForm.name}
              onChange={(event) => updateEditField("name", event.target.value)}
            />
          </Field>
          <Field label="Nhóm nguyên liệu">
            <SelectInput
              onChange={(event) => {
                if (event.target.value === createCategoryOptionValue) {
                  setCategoryError(null);
                  setNewCategoryName("");
                  setIsCategoryCreateOpen(true);
                  return;
                }
                updateEditField("category", event.target.value);
              }}
              value={editForm.category}
            >
              <option value={createCategoryOptionValue}>
                + Thêm nhóm nguyên liệu
              </option>
              {!ingredientCategories.some(
                (category) => category.name === editForm.category,
              ) &&
                editForm.category && (
                  <option value={editForm.category}>
                    {editForm.category} (cần phân loại)
                  </option>
                )}
              <option value="">Chọn nhóm</option>
              {ingredientCategories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Đơn vị quản lý kho">
            <SelectInput
              aria-describedby={
                hasOnHandStock ? "ingredient-unit-lock-note" : undefined
              }
              disabled={hasOnHandStock}
              onChange={(event) =>
                updateEditField("unitId", event.target.value)
              }
              value={editForm.unitId}
            >
              {(hasOnHandStock
                ? units.filter((unit) => unit.id === ingredient.unitId)
                : stockBaseUnits
              ).map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name} ({unit.symbol})
                </option>
              ))}
            </SelectInput>
            {!hasOnHandStock && (
              <p className="mt-2 text-xs leading-5 text-outline">
                Quản lý tồn bằng đơn vị gốc (g, kg, ml, l hoặc cái). Đơn vị bao
                bì được chọn khi nhập kho và quy đổi về đơn vị này.
              </p>
            )}
            {hasOnHandStock && (
              <p
                id="ingredient-unit-lock-note"
                className="mt-2 text-xs leading-5 text-outline"
              >
                Đơn vị đã khóa vì còn tồn{" "}
                {formatNumber(ingredient.currentStock)} {ingredient.unit}. Nếu
                nhập sai, hãy hoàn tác hoặc điều chỉnh tồn về 0, đổi đơn vị rồi
                nhập lại.
              </p>
            )}
          </Field>
          <Field label="Mức tồn tối thiểu">
            <TextInput
              inputMode="decimal"
              type="number"
              value={editForm.minStock}
              onChange={(event) =>
                updateEditField("minStock", event.target.value)
              }
            />
          </Field>
          {actionError && (
            <p className="sm:col-span-2 text-sm font-semibold text-error">
              {actionError}
            </p>
          )}
        </div>
      </Modal>
      <Modal
        closeDisabled={isCategorySaving}
        footer={
          <>
            <ActionButton
              disabled={isCategorySaving}
              onClick={() => setIsCategoryCreateOpen(false)}
            >
              Hủy
            </ActionButton>
            <ActionButton
              disabled={isCategorySaving}
              type="submit"
              variant="primary"
            >
              {isCategorySaving ? "Đang tạo..." : "Tạo nhóm"}
            </ActionButton>
          </>
        }
        onClose={() => setIsCategoryCreateOpen(false)}
        onSubmit={(event) => {
          event.preventDefault();
          void createCategoryForIngredient();
        }}
        open={isCategoryCreateOpen}
        size="sm"
        title="Thêm nhóm nguyên liệu"
      >
        <Field label="Tên nhóm">
          <TextInput
            autoFocus
            onChange={(event) => setNewCategoryName(event.target.value)}
            placeholder="Ví dụ: Gia vị khô"
            value={newCategoryName}
          />
        </Field>
        {categoryError && (
          <p className="mt-3 text-sm font-semibold text-error">
            {categoryError}
          </p>
        )}
      </Modal>
      <Modal
        open={isDeleteOpen}
        title="Xóa nguyên liệu"
        onClose={closeAction}
        closeDisabled={isActionSaving}
        footer={
          <>
            <ActionButton disabled={isActionSaving} onClick={closeAction}>
              Hủy
            </ActionButton>
            <ActionButton
              disabled={isActionSaving}
              onClick={() => void confirmDelete()}
              variant="danger"
            >
              <FileX2 className="h-4 w-4" />
              {isActionSaving ? "Đang xóa..." : "Xóa nguyên liệu"}
            </ActionButton>
          </>
        }
      >
        <div className="rounded-lg border border-error/30 bg-error-container px-4 py-3 text-sm text-error">
          Bạn có chắc muốn ngừng sử dụng nguyên liệu{" "}
          <strong>{ingredient.name}</strong>?
        </div>
        {actionError && (
          <p className="mt-3 text-sm font-semibold text-error">{actionError}</p>
        )}
      </Modal>
    </>
  );
}

function CreateIngredientPage({
  onBack,
  onSubmit,
}: {
  onBack: () => void;
  onSubmit: (payload: CreateIngredientPayload) => Promise<void> | void;
}) {
  const { units, ingredients } = useInventoryData();
  const [formData, setFormData] = useState({
    name: "",
    sku: "",
    category: "",
    unitId: "",
    openingQty: "0",
    minStock: "0",
    unitCost: "0",
  });
  const [isAutoSku, setIsAutoSku] = useState(true);
  const [isGeneratingSku, setIsGeneratingSku] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isLowStockAlertEnabled, setIsLowStockAlertEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [categories, setCategories] = useState<IngredientCategoryDto[]>([]);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [isCategorySaving, setIsCategorySaving] = useState(false);
  const optionsPopoverRef = useRef<HTMLDivElement>(null);
  const stockBaseUnits = units.filter(isStockBaseUnit);
  const selectedUnit = units.find((unit) => unit.id === formData.unitId);
  const openingCostUnit = selectedUnit?.symbol ?? "đơn vị";

  useEffect(() => {
    if (!isOptionsOpen) return undefined;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        optionsPopoverRef.current &&
        !optionsPopoverRef.current.contains(event.target as Node)
      ) {
        setIsOptionsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOptionsOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOptionsOpen]);

  const loadCategories = async (includeInactive = false) => {
    try {
      const rows = await listIngredientCategories(includeInactive);
      setCategories(rows);
      return true;
    } catch (caughtError) {
      const fallbackCategories = Array.from(
        new Set(
          ingredients.map((ingredient) => ingredient.category).filter(Boolean),
        ),
      )
        .sort((left, right) => left.localeCompare(right, "vi"))
        .map((name) => ({
          id: `legacy-${name}`,
          name,
          active: true,
          item_count: ingredients.filter(
            (ingredient) => ingredient.category === name,
          ).length,
        }));
      setCategories(fallbackCategories);
      const message =
        caughtError instanceof InventoryApiError && caughtError.status === 404
          ? "API nhóm nguyên liệu chưa được tải. Hãy khởi động lại backend."
          : caughtError instanceof Error
            ? caughtError.message
            : "Không thể tải nhóm nguyên liệu.";
      if (includeInactive) setCategoryError(message);
      else setError(message);
      return false;
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  useEffect(() => {
    if (formData.unitId || !stockBaseUnits[0]) return;
    setFormData((current) => ({
      ...current,
      unitId: stockBaseUnits[0].id,
    }));
  }, [formData.unitId, stockBaseUnits]);

  useEffect(() => {
    const name = formData.name.trim();
    const category = formData.category.trim();
    if (!isAutoSku || !name || !category) {
      if (isAutoSku && formData.sku) {
        setFormData((current) => ({ ...current, sku: "" }));
      }
      setIsGeneratingSku(false);
      return undefined;
    }

    let cancelled = false;
    setIsGeneratingSku(true);
    const timeoutId = window.setTimeout(() => {
      void generateIngredientSku({ name, category })
        .then(({ sku }) => {
          if (!cancelled) {
            setFormData((current) => ({ ...current, sku }));
            setError(null);
          }
        })
        .catch((caughtError) => {
          if (!cancelled) {
            setFormData((current) => ({ ...current, sku: "" }));
            setError(
              caughtError instanceof Error
                ? caughtError.message
                : "Không thể tạo mã nguyên liệu.",
            );
          }
        })
        .finally(() => {
          if (!cancelled) setIsGeneratingSku(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [formData.category, formData.name, isAutoSku]);

  const updateField = (field: keyof typeof formData, value: string) => {
    setFormData((current) => ({ ...current, [field]: value }));
    setError(null);
  };

  const handleSubmit = async () => {
    const name = formData.name.trim();
    const sku = formData.sku.trim().toUpperCase();
    const category = formData.category.trim();
    if (!name || !category || !formData.unitId) {
      setError("Vui lòng nhập tên, nhóm và đơn vị quản lý kho.");
      return;
    }
    if (!isAutoSku && !sku) {
      setError("Nhập mã nguyên liệu hoặc bật chế độ tạo mã tự động.");
      return;
    }
    if (!isAutoSku && !/^#\d{6}$/.test(sku)) {
      setError("Mã nguyên liệu phải gồm dấu # và 6 chữ số.");
      return;
    }
    if (isAutoSku && (!sku || isGeneratingSku)) {
      setError("Đang tạo mã nguyên liệu, vui lòng chờ trong giây lát.");
      return;
    }
    const minStock = isLowStockAlertEnabled
      ? Number(formData.minStock) || 0
      : 0;
    if (minStock < 0) {
      setError("Mức cảnh báo tồn không được âm.");
      return;
    }
    const openingQty = Number(formData.openingQty) || 0;
    const unitCost = openingQty > 0 ? Number(formData.unitCost) || 0 : null;
    if (openingQty < 0) {
      setError("Số lượng tồn đầu không được âm.");
      return;
    }
    if (openingQty > 0 && (unitCost === null || unitCost <= 0)) {
      setError("Nhập giá cho tồn đầu lớn hơn 0.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onSubmit({
        name,
        sku,
        category,
        unitId: formData.unitId,
        openingQty,
        minStock,
        unitCost,
      });
      setFormData({
        name: "",
        sku: "",
        category: "",
        unitId: stockBaseUnits[0]?.id ?? "",
        openingQty: "0",
        minStock: "0",
        unitCost: "0",
      });
      setIsLowStockAlertEnabled(false);
      onBack();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể lưu nguyên liệu.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const openCategoryManager = async () => {
    setIsCategoryManagerOpen(true);
    setCategoryError(null);
    try {
      await loadCategories(true);
    } catch (caughtError) {
      setCategoryError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tải nhóm nguyên liệu.",
      );
    }
  };

  const saveCategory = async () => {
    const name = categoryName.trim();
    if (!name) {
      setCategoryError("Nhập tên nhóm nguyên liệu.");
      return;
    }
    setIsCategorySaving(true);
    setCategoryError(null);
    try {
      const saved = editingCategoryId
        ? await updateIngredientCategory(editingCategoryId, { name })
        : await createIngredientCategory(name);
      setFormData((current) => ({ ...current, category: saved.name }));
      setCategoryName("");
      setEditingCategoryId(null);
      await loadCategories(true);
    } catch (caughtError) {
      setCategoryError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể lưu nhóm nguyên liệu.",
      );
    } finally {
      setIsCategorySaving(false);
    }
  };

  const toggleCategory = async (category: IngredientCategoryDto) => {
    setCategoryError(null);
    try {
      await updateIngredientCategory(category.id, { active: !category.active });
      if (category.active && formData.category === category.name) {
        setFormData((current) => ({ ...current, category: "" }));
      }
      await loadCategories(true);
    } catch (caughtError) {
      setCategoryError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể cập nhật nhóm.",
      );
    }
  };

  const removeCategory = async (category: IngredientCategoryDto) => {
    if (!window.confirm(`Xóa nhóm “${category.name}”?`)) return;
    setCategoryError(null);
    try {
      await deleteIngredientCategory(category.id);
      if (formData.category === category.name) {
        setFormData((current) => ({ ...current, category: "" }));
      }
      await loadCategories(true);
    } catch (caughtError) {
      setCategoryError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể xóa nhóm.",
      );
    }
  };

  return (
    <>
      <div className="inventory-editor-shell">
        <div className="inventory-editor-scroll">
          <PageShell
            className="inventory-editor-page"
            title="Thêm nguyên liệu"
            actions={
              <ActionButton onClick={onBack} variant="danger">
                <ArrowLeft className="h-4 w-4" />
                Trở về
              </ActionButton>
            }
          >
            <div className="inventory-ingredient-form-layout">
              <Panel className="p-5">
                <div className="grid gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
                    <h2 className="text-base font-bold">1. Thông tin cơ bản</h2>
                    <div className="relative" ref={optionsPopoverRef}>
                      <ActionButton
                        aria-controls="ingredient-options-popover"
                        aria-expanded={isOptionsOpen}
                        aria-haspopup="true"
                        onClick={() => setIsOptionsOpen((current) => !current)}
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                        Tùy chọn
                      </ActionButton>
                      {isOptionsOpen && (
                        <div
                          className="absolute right-0 top-[calc(100%+8px)] z-50 grid w-64 gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest p-3 shadow-(--shadow-level-2)"
                          id="ingredient-options-popover"
                        >
                          <div className="flex h-10 items-center justify-between gap-3 px-1">
                            <span className="text-xs font-semibold text-on-surface">
                              Mã tự động
                            </span>
                            <Switch
                              checked={isAutoSku}
                              label="Tạo mã nguyên liệu tự động"
                              onCheckedChange={(checked) => {
                                setIsAutoSku(checked);
                                setFormData((current) => ({
                                  ...current,
                                  sku: "",
                                }));
                                setError(null);
                              }}
                            />
                          </div>
                          <div className="flex h-10 items-center justify-between gap-3 px-1">
                            <span className="text-xs font-semibold text-on-surface">
                              Cảnh báo tồn thấp
                            </span>
                            <Switch
                              checked={isLowStockAlertEnabled}
                              label="Bật cảnh báo tồn thấp"
                              onCheckedChange={(checked) => {
                                setIsLowStockAlertEnabled(checked);
                                if (!checked) {
                                  setFormData((current) => ({
                                    ...current,
                                    minStock: "0",
                                  }));
                                }
                                setError(null);
                              }}
                            />
                          </div>
                          <ActionButton
                            className="w-full justify-start"
                            onClick={() => {
                              setIsOptionsOpen(false);
                              void openCategoryManager();
                            }}
                          >
                            <Boxes className="h-4 w-4" />
                            Quản lý nhóm nguyên liệu
                          </ActionButton>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Field label="Tên nguyên liệu">
                      <TextInput
                        onChange={(event) =>
                          updateField("name", event.target.value)
                        }
                        placeholder="Ví dụ: Cá hồi phi lê"
                        value={formData.name}
                      />
                    </Field>
                    <Field label="Mã hàng">
                      <TextInput
                        disabled={isAutoSku}
                        onChange={(event) =>
                          updateField("sku", event.target.value)
                        }
                        placeholder={isAutoSku ? "" : "VD: #123456"}
                        value={formData.sku}
                      />
                    </Field>
                    <Field label="Nhóm nguyên liệu">
                      <SelectInput
                        onChange={(event) =>
                          updateField("category", event.target.value)
                        }
                        value={formData.category}
                      >
                        <option value="">Chọn nhóm</option>
                        {categories
                          .filter((category) => category.active)
                          .map((category) => (
                            <option key={category.id} value={category.name}>
                              {category.name}
                            </option>
                          ))}
                      </SelectInput>
                    </Field>
                    <Field label="Đơn vị quản lý kho">
                      <SelectInput
                        disabled={units.filter(isStockBaseUnit).length === 0}
                        onChange={(event) =>
                          updateField("unitId", event.target.value)
                        }
                        value={formData.unitId}
                      >
                        {units.filter(isStockBaseUnit).length === 0 && (
                          <option value="">Chưa có đơn vị</option>
                        )}
                        {units.filter(isStockBaseUnit).map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.name} ({unit.symbol})
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  </div>
                  <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
                    <Field label="Số lượng tồn đầu">
                      <TextInput
                        inputMode="decimal"
                        onChange={(event) =>
                          updateField("openingQty", event.target.value)
                        }
                        value={formData.openingQty}
                      />
                    </Field>
                    <Field label="Giá nhập tồn đầu">
                      <div className="relative">
                        <TextInput
                          aria-label={`Giá nhập tồn đầu mỗi ${openingCostUnit}`}
                          className="pr-20"
                          inputMode="numeric"
                          onChange={(event) =>
                            updateField("unitCost", event.target.value)
                          }
                          value={formData.unitCost}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-on-surface">
                          / {openingCostUnit}
                        </span>
                      </div>
                    </Field>
                  </div>

                  {isLowStockAlertEnabled && (
                    <section className="grid gap-3 border-t border-outline-variant pt-4">
                      <h3 className="text-sm font-bold">2. Cảnh báo tồn kho</h3>
                      <Field className="max-w-md" label="Cảnh báo khi tồn dưới">
                        <TextInput
                          inputMode="decimal"
                          onChange={(event) =>
                            updateField("minStock", event.target.value)
                          }
                          value={formData.minStock}
                        />
                      </Field>
                    </section>
                  )}
                </div>
              </Panel>
            </div>
          </PageShell>
        </div>
        <footer className="inventory-editor-footer">
          {error ? (
            <p className="mr-auto text-xs font-semibold text-error">{error}</p>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ActionButton
              disabled={isSaving || isGeneratingSku || units.length === 0}
              onClick={() => void handleSubmit()}
              variant="primary"
            >
              {isSaving ? "Đang lưu..." : "Lưu nguyên liệu"}
            </ActionButton>
          </div>
        </footer>
      </div>
      <Modal
        open={isCategoryManagerOpen}
        title="Nhóm nguyên liệu"
        onClose={() => {
          setIsCategoryManagerOpen(false);
          setCategoryName("");
          setEditingCategoryId(null);
          void loadCategories();
        }}
        size="md"
        footer={
          <ActionButton
            onClick={() => {
              setIsCategoryManagerOpen(false);
              setCategoryName("");
              setEditingCategoryId(null);
              void loadCategories();
            }}
          >
            Đóng
          </ActionButton>
        }
      >
        <div className="grid gap-4">
          <div className="flex gap-2">
            <TextInput
              onChange={(event) => {
                setCategoryName(event.target.value);
                setCategoryError(null);
              }}
              placeholder="Ví dụ: Hải sản đông lạnh"
              value={categoryName}
            />
            <ActionButton
              disabled={isCategorySaving}
              onClick={() => void saveCategory()}
              variant="primary"
            >
              {editingCategoryId ? "Lưu" : "Thêm"}
            </ActionButton>
          </div>
          {categoryError && (
            <div className="rounded-lg bg-error-container px-3 py-2 text-xs font-semibold text-error">
              {categoryError}
            </div>
          )}
          <DataTableFrame>
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3">Nhóm</th>
                  <th className="px-4 py-3">Số nguyên liệu</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr
                    className="border-t border-outline-variant"
                    key={category.id}
                  >
                    <td className="px-4 py-3 font-semibold">{category.name}</td>
                    <td className="px-4 py-3">{category.item_count}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        tone={category.active ? "success" : "neutral"}
                      >
                        {category.active ? "Đang dùng" : "Ngừng dùng"}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <IconButton
                          label={`Sửa nhóm ${category.name}`}
                          onClick={() => {
                            setEditingCategoryId(category.id);
                            setCategoryName(category.name);
                          }}
                          tone="primary"
                          variant="ghost"
                        >
                          <Pencil aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          label={`${category.active ? "Ngừng dùng" : "Mở lại"} nhóm ${category.name}`}
                          onClick={() => void toggleCategory(category)}
                          tone="warning"
                          variant="ghost"
                        >
                          {category.active ? (
                            <PowerOff aria-hidden="true" />
                          ) : (
                            <Power aria-hidden="true" />
                          )}
                        </IconButton>
                        <IconButton
                          label={`Xóa nhóm ${category.name}`}
                          onClick={() => void removeCategory(category)}
                          tone="danger"
                          variant="ghost"
                        >
                          <Trash2 aria-hidden="true" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTableFrame>
        </div>
      </Modal>
    </>
  );
}
function CreateSupplierPage({
  onBack,
  onSubmit,
}: {
  onBack: () => void;
  onSubmit: (data: CreateSupplierPayload) => Promise<void> | void;
}) {
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    category: "",
    status: "active",
    contactPerson: "",
    phone: "",
    email: "",
    address: "",
    taxCode: "",
    paymentTerms: "Công nợ 30 ngày",
    notes: "",
  });

  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = (
    field: keyof typeof formData,
    value: string | boolean,
  ) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      return next;
    });
    setSubmitError(null);
    if (errors[field as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const newErrors: {
      name?: string;
      phone?: string;
    } = {};

    if (!formData.name.trim()) {
      newErrors.name = "Vui lòng nhập tên nhà cung cấp";
    }
    if (!formData.phone.trim()) {
      newErrors.phone = "Vui lòng nhập số điện thoại liên hệ";
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSaving(true);
    setSubmitError(null);
    try {
      await onSubmit({
        name: formData.name.trim(),
        code: formData.code.trim() || undefined,
        category: formData.category.trim() || undefined,
        status: formData.status,
        contactPerson: formData.contactPerson.trim() || undefined,
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        address: formData.address.trim() || undefined,
        taxCode: formData.taxCode.trim() || undefined,
        paymentTerms: formData.paymentTerms,
        notes: formData.notes.trim() || undefined,
      });

      setFormData({
        name: "",
        code: "",
        category: "",
        status: "active",
        contactPerson: "",
        phone: "",
        email: "",
        address: "",
        taxCode: "",
        paymentTerms: "Công nợ 30 ngày",
        notes: "",
      });
      setErrors({});
      onBack();
    } catch (caughtError) {
      setSubmitError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể lưu nhà cung cấp.",
      );
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ActionButton variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Nhà cung cấp
        </ActionButton>
        <div className="flex justify-end gap-2">
          <ActionButton onClick={onBack}>Hủy</ActionButton>
          <ActionButton
            disabled={isSaving}
            onClick={() => void handleSubmit()}
            variant="primary"
          >
            <Plus className="h-4 w-4" />
            {isSaving ? "Đang lưu..." : "Lưu nhà cung cấp"}
          </ActionButton>
        </div>
      </div>

      <Panel>
        <PanelHeader icon={Building2} title="Thêm nhà cung cấp mới" />
        <form onSubmit={handleSubmit} className="grid gap-5 p-5">
          <DrawerSection title="1. Thông tin doanh nghiệp & Phân nhóm">
            <Field label="Tên nhà cung cấp *">
              <input
                type="text"
                value={formData.name}
                onChange={(e) => handleChange("name", e.target.value)}
                placeholder="VD: Công ty TNHH Rau Sạch DalatFarm"
                className={cn(
                  "h-9 w-full rounded-[6px] border bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none transition-colors",
                  errors.name
                    ? "border-error focus:ring-1 focus:ring-error"
                    : "border-outline-variant focus:border-primary",
                )}
              />
              {errors.name && (
                <span className="text-[11px] font-bold text-error">
                  {errors.name}
                </span>
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Mã ký hiệu / Viết tắt">
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => handleChange("code", e.target.value)}
                  placeholder="VD: DLF-01"
                  className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary"
                />
              </Field>

              <Field label="Trạng thái hợp tác">
                <SelectInput
                  value={formData.status}
                  onChange={(e) => handleChange("status", e.target.value)}
                  className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface outline-none focus:border-primary"
                >
                  <option value="active">Đang cung cấp</option>
                  <option value="price_watch">Theo dõi giá</option>
                  <option value="paused">Tạm ngưng</option>
                </SelectInput>
              </Field>
            </div>

            <Field label="Mặt hàng / nhóm hàng NCC cung cấp">
              <input
                type="text"
                value={formData.category}
                onChange={(e) => handleChange("category", e.target.value)}
                placeholder="VD: thịt beefsteak, thăn ngoại bò, sữa TH, rau Đà Lạt..."
                className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary"
              />
            </Field>
          </DrawerSection>

          <DrawerSection title="2. Thông tin liên hệ & Địa chỉ">
            <Field label="Người phụ trách / Đại diện kinh doanh">
              <input
                type="text"
                value={formData.contactPerson}
                onChange={(e) => handleChange("contactPerson", e.target.value)}
                placeholder="VD: Chị Lan (Sales Manager)"
                className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Số điện thoại liên hệ *">
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleChange("phone", e.target.value)}
                  placeholder="VD: 090 112 2334"
                  className={cn(
                    "h-9 w-full rounded-[6px] border bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none transition-colors",
                    errors.phone
                      ? "border-error focus:ring-1 focus:ring-error"
                      : "border-outline-variant focus:border-primary",
                  )}
                />
                {errors.phone && (
                  <span className="text-[11px] font-bold text-error">
                    {errors.phone}
                  </span>
                )}
              </Field>

              <Field label="Email nhận đơn hàng">
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  placeholder="VD: sales@freshfarm.vn"
                  className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary"
                />
              </Field>
            </div>

            <Field label="Địa chỉ kho / Trụ sở giao hàng">
              <input
                type="text"
                value={formData.address}
                onChange={(e) => handleChange("address", e.target.value)}
                placeholder="VD: Khu Nông nghiệp Công nghệ cao Củ Chi, TP.HCM"
                className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary"
              />
            </Field>
          </DrawerSection>

          <DrawerSection title="3. Tài chính & Điều khoản công nợ">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Mã số thuế NCC">
                <input
                  type="text"
                  value={formData.taxCode}
                  onChange={(e) => handleChange("taxCode", e.target.value)}
                  placeholder="VD: 0314567890"
                  className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary"
                />
              </Field>

              <Field label="Điều khoản thanh toán">
                <SelectInput
                  value={formData.paymentTerms}
                  onChange={(e) => handleChange("paymentTerms", e.target.value)}
                  className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 text-[13px] font-semibold text-on-surface outline-none focus:border-primary"
                >
                  <option value="Thanh toán ngay khi giao (COD)">
                    Thanh toán ngay (COD)
                  </option>
                  <option value="Công nợ 7 ngày">Công nợ 7 ngày</option>
                  <option value="Công nợ 15 ngày">Công nợ 15 ngày</option>
                  <option value="Công nợ 30 ngày">Công nợ 30 ngày</option>
                  <option value="Gối đầu theo đơn">Gối đầu theo đơn</option>
                </SelectInput>
              </Field>
            </div>

            <Field label="Ghi chú giao hàng & Cam kết chất lượng">
              <textarea
                rows={3}
                value={formData.notes}
                onChange={(e) => handleChange("notes", e.target.value)}
                placeholder="VD: Giao hàng trước 09:00 sáng; yêu cầu kèm chứng nhận VietGAP và bảo quản mát < 8°C..."
                className="w-full rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3 text-[13px] font-semibold text-on-surface placeholder:text-xs placeholder:font-normal placeholder:text-outline outline-none focus:border-primary resize-none"
              />
            </Field>
          </DrawerSection>

          {submitError && (
            <div className="rounded-[6px] bg-error-container px-4 py-3 text-xs font-bold text-error">
              {submitError}
            </div>
          )}
        </form>
      </Panel>
    </div>
  );
}

function Drawer({
  children,
  footer,
  headerActions,
  onClose,
  showHeading = true,
  title,
  wrapContent = true,
}: {
  children: ReactNode;
  footer?: ReactNode;
  headerActions?: ReactNode;
  onClose: () => void;
  showHeading?: boolean;
  title: ReactNode;
  wrapContent?: boolean;
}) {
  return (
    <div className="inventory-drawer z-40 flex min-h-0 flex-col overflow-hidden bg-background text-on-surface">
      <main className="min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="flex w-full flex-col gap-4 p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            {showHeading ? (
              <div className="min-w-0">
                {typeof title === "string" ? (
                  <h2 className="text-xl font-bold leading-tight text-on-surface">
                    {title}
                  </h2>
                ) : (
                  title
                )}
              </div>
            ) : (
              <span aria-hidden="true" />
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {headerActions}
              <ActionButton onClick={onClose} variant="danger">
                <ArrowLeft className="h-4 w-4" />
                Trở về
              </ActionButton>
            </div>
          </div>
          {wrapContent ? <Panel className="p-5">{children}</Panel> : children}
        </div>
      </main>
      {footer && (
        <footer className="shrink-0 border-t border-outline-variant bg-surface-container-lowest shadow-[0_-8px_24px_rgba(15,23,42,0.04)]">
          <div className="w-full px-4 py-3">
            {footer}
          </div>
        </footer>
      )}
    </div>
  );
}

function InfoBlock({
  rows,
  title,
}: {
  rows: Array<[string, string]>;
  title: string;
}) {
  return (
    <section className="rounded-[6px] border border-outline-variant p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="grid gap-2">
        {rows.map(([label, value]) => (
          <div className="flex justify-between gap-4 text-xs" key={label}>
            <span className="font-semibold text-outline">{label}</span>
            <span className="text-right font-bold">{value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function DrawerSection({
  action,
  children,
  framed = true,
  title,
}: {
  action?: ReactNode;
  children: ReactNode;
  framed?: boolean;
  title: string;
}) {
  return (
    <section
      className={cn(
        "grid gap-3",
        framed && "rounded-[6px] border border-outline-variant p-4",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-bold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
