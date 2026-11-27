import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  Bell,
  CircleDollarSign,
  Clock3,
  Flame,
  PackageCheck,
  Scale,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
} from "lucide-react";

export type KitchenRole =
  | "admin"
  | "branch_manager"
  | "warehouse_manager"
  | "kitchen_staff"
  | "head_chef"
  | "cashier"
  | "server";

export type OperationalStatus =
  | "waiting"
  | "queued"
  | "preparing"
  | "cooking"
  | "plating"
  | "ready"
  | "served"
  | "delayed"
  | "cancelled"
  | "remake"
  | "waste"
  | "normal"
  | "low"
  | "critical"
  | "expired"
  | "healthy"
  | "warning"
  | "high_cost"
  | "loss";

export const statusMeta: Record<
  OperationalStatus,
  { label: string; color: string; background: string }
> = {
  waiting: { label: "Đang chờ", color: "#64748B", background: "#F1F5F9" },
  queued: { label: "Đã xếp hàng", color: "#2563EB", background: "#DBEAFE" },
  preparing: { label: "Sơ chế", color: "#D97706", background: "#FEF3C7" },
  cooking: { label: "Đang nấu", color: "#EA580C", background: "#FFEDD5" },
  plating: { label: "Ra món", color: "#7C3AED", background: "#EDE9FE" },
  ready: { label: "Sẵn sàng", color: "#059669", background: "#D1FAE5" },
  served: { label: "Đã phục vụ", color: "#047857", background: "#CCFBF1" },
  delayed: { label: "Bị trễ", color: "#DC2626", background: "#FEE2E2" },
  cancelled: { label: "Đã hủy", color: "#475569", background: "#E2E8F0" },
  remake: { label: "Làm lại", color: "#E11D48", background: "#FFE4E6" },
  waste: { label: "Hao hụt", color: "#B91C1C", background: "#FEE2E2" },
  normal: { label: "Bình thường", color: "#059669", background: "#D1FAE5" },
  low: { label: "Sắp hết", color: "#D97706", background: "#FEF3C7" },
  critical: { label: "Nghiêm trọng", color: "#DC2626", background: "#FEE2E2" },
  expired: { label: "Hết hạn", color: "#B91C1C", background: "#FEE2E2" },
  healthy: { label: "Tốt", color: "#059669", background: "#D1FAE5" },
  warning: { label: "Cảnh báo", color: "#D97706", background: "#FEF3C7" },
  high_cost: { label: "Chi phí cao", color: "#DC2626", background: "#FEE2E2" },
  loss: { label: "Lỗ", color: "#B91C1C", background: "#FEE2E2" },
};

export const branches = [
  "Nhà hàng mẫu Noirise",
  "Quận 1",
  "Thảo Điền",
  "Bến Thành",
];

export const demoUser = {
  id: "usr-owner-demo",
  fullName: "Chủ nhà hàng",
  email: "admin@noirise.local",
  role: "admin" as KitchenRole,
  roleLabel: "Admin / Chủ nhà hàng",
  branch: "Quận 1",
};

export const dashboardKpis = [
  {
    label: "Doanh thu hôm nay",
    value: "48.6M",
    helper: "+12.4% so với hôm qua",
    trend: "up",
    icon: CircleDollarSign,
  },
  {
    label: "Tổng đơn",
    value: "186",
    helper: "42 đơn đang xử lý",
    trend: "up",
    icon: UtensilsCrossed,
  },
  {
    label: "TG nấu TB",
    value: "13.8m",
    helper: "Nhanh hơn 1.6 phút",
    trend: "down",
    icon: Clock3,
  },
  {
    label: "Chi phí TP",
    value: "31.4%",
    helper: "Mục tiêu 30%",
    trend: "warning",
    icon: Scale,
  },
  {
    label: "Chi phí hao hụt",
    value: "1.82M",
    helper: "0.9% doanh thu",
    trend: "down",
    icon: TrendingDown,
  },
  {
    label: "Sắp hết hàng",
    value: "8",
    helper: "3 món nghiêm trọng",
    trend: "warning",
    icon: AlertTriangle,
  },
];

export const revenueTrend = [
  { label: "T2", revenue: 38.2, orders: 142, foodCost: 30.1, waste: 1.1 },
  { label: "T3", revenue: 41.5, orders: 151, foodCost: 31.0, waste: 1.4 },
  { label: "T4", revenue: 39.8, orders: 147, foodCost: 30.7, waste: 1.2 },
  { label: "T5", revenue: 45.4, orders: 168, foodCost: 32.1, waste: 1.8 },
  { label: "T6", revenue: 52.7, orders: 204, foodCost: 31.4, waste: 1.9 },
  { label: "T7", revenue: 58.1, orders: 228, foodCost: 32.6, waste: 2.1 },
  { label: "CN", revenue: 48.6, orders: 186, foodCost: 31.4, waste: 1.82 },
];

export interface StationPerformance {
  name: string;
  waiting: number;
  active: number;
  averageTime: number;
  load: number;
  status: "normal" | "warning" | "critical";
}

export const stations: StationPerformance[] = [
  { name: "Nướng", waiting: 8, active: 6, averageTime: 16, load: 86, status: "critical" },
  { name: "Chiên", waiting: 4, active: 5, averageTime: 10, load: 68, status: "warning" },
  { name: "Sốt", waiting: 3, active: 4, averageTime: 12, load: 54, status: "normal" },
  { name: "Bếp lạnh", waiting: 5, active: 3, averageTime: 8, load: 48, status: "normal" },
  { name: "Quầy bar", waiting: 2, active: 4, averageTime: 5, load: 42, status: "normal" },
  { name: "Ra món", waiting: 6, active: 7, averageTime: 6, load: 74, status: "warning" },
];

export interface MenuDish {
  id: string;
  name: string;
  category: string;
  station: string;
  price: number;
  recipeCost: number;
  foodCostPercent: number;
  cookingTime: number;
  status: "available" | "limited" | "sold_out";
  imageUrl: string;
}

export const menuDishes: MenuDish[] = [
  {
    id: "beef-steak",
    name: "Bít tết bò",
    category: "Món chính",
    station: "Nướng",
    price: 320000,
    recipeCost: 121600,
    foodCostPercent: 38,
    cookingTime: 18,
    status: "limited",
    imageUrl:
      "https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=480&q=80",
  },
  {
    id: "carbonara",
    name: "Mì Ý Carbonara",
    category: "Mì Ý",
    station: "Sốt",
    price: 185000,
    recipeCost: 56000,
    foodCostPercent: 30.3,
    cookingTime: 12,
    status: "available",
    imageUrl:
      "https://images.unsplash.com/photo-1612874742237-6526221588e3?auto=format&fit=crop&w=480&q=80",
  },
  {
    id: "caesar-salad",
    name: "Salad Caesar",
    category: "Salad",
    station: "Bếp lạnh",
    price: 145000,
    recipeCost: 39200,
    foodCostPercent: 27,
    cookingTime: 8,
    status: "available",
    imageUrl:
      "https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=480&q=80",
  },
  {
    id: "french-fries",
    name: "Khoai tây chiên",
    category: "Món phụ",
    station: "Chiên",
    price: 75000,
    recipeCost: 18000,
    foodCostPercent: 24,
    cookingTime: 7,
    status: "available",
    imageUrl:
      "https://images.unsplash.com/photo-1630384060421-cb20d0e0649d?auto=format&fit=crop&w=480&q=80",
  },
  {
    id: "grilled-salmon",
    name: "Cá hồi nướng",
    category: "Món chính",
    station: "Nướng",
    price: 285000,
    recipeCost: 91200,
    foodCostPercent: 32,
    cookingTime: 15,
    status: "available",
    imageUrl:
      "https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=480&q=80",
  },
  {
    id: "mojito",
    name: "Mojito",
    category: "Đồ uống",
    station: "Quầy bar",
    price: 95000,
    recipeCost: 21800,
    foodCostPercent: 22.9,
    cookingTime: 4,
    status: "available",
    imageUrl:
      "https://images.unsplash.com/photo-1551538827-9c037cb4f32a?auto=format&fit=crop&w=480&q=80",
  },
];

export interface KitchenTask {
  id: string;
  table: string;
  dish: string;
  quantity: number;
  status: OperationalStatus;
  station: string;
  priority: "normal" | "rush" | "vip";
  elapsed: number;
  target: number;
  orderTime: string;
  notes?: string;
}

export const kitchenTasks: KitchenTask[] = [
  {
    id: "K-1024",
    table: "Bàn 12",
    dish: "Bít tết bò",
    quantity: 2,
    status: "cooking",
    station: "Nướng",
    priority: "vip",
    elapsed: 17,
    target: 18,
    orderTime: "18:26",
    notes: "Tái vừa, không bơ tỏi",
  },
  {
    id: "K-1025",
    table: "Bàn 4",
    dish: "Khoai tây chiên",
    quantity: 3,
    status: "preparing",
    station: "Chiên",
    priority: "rush",
    elapsed: 6,
    target: 7,
    orderTime: "18:31",
  },
  {
    id: "K-1026",
    table: "Bàn 8",
    dish: "Mì Ý Carbonara",
    quantity: 1,
    status: "waiting",
    station: "Sốt",
    priority: "normal",
    elapsed: 2,
    target: 12,
    orderTime: "18:37",
  },
  {
    id: "K-1027",
    table: "Bàn 1",
    dish: "Salad Caesar",
    quantity: 2,
    status: "plating",
    station: "Bếp lạnh",
    priority: "normal",
    elapsed: 8,
    target: 8,
    orderTime: "18:29",
  },
  {
    id: "K-1028",
    table: "Bàn 9",
    dish: "Cá hồi nướng",
    quantity: 1,
    status: "delayed",
    station: "Nướng",
    priority: "rush",
    elapsed: 21,
    target: 15,
    orderTime: "18:20",
    notes: "Khách trả món, làm lại",
  },
  {
    id: "K-1029",
    table: "Bàn 5",
    dish: "Mojito",
    quantity: 4,
    status: "ready",
    station: "Quầy bar",
    priority: "normal",
    elapsed: 4,
    target: 4,
    orderTime: "18:39",
  },
];

export interface Ingredient {
  id: string;
  name: string;
  code: string;
  category: string;
  currentStock: number;
  availableStock: number;
  unit: string;
  minimumStock: number;
  averageUnitCost: number;
  lastPurchaseCost: number;
  inventoryValue: number;
  supplier: string;
  nearestExpiry: string;
  status: OperationalStatus;
  sevenDayChange: number;
  thirtyDayChange: number;
}

export const ingredients: Ingredient[] = [
  {
    id: "ribeye-beef",
    name: "Thăn ngoại bò",
    code: "ING-BEEF-001",
    category: "Thịt",
    currentStock: 18.15,
    availableStock: 17.7,
    unit: "kg",
    minimumStock: 20,
    averageUnitCost: 320000,
    lastPurchaseCost: 358000,
    inventoryValue: 5808000,
    supplier: "Prime Foods",
    nearestExpiry: "2026-09-24",
    status: "low",
    sevenDayChange: 5.8,
    thirtyDayChange: 12.4,
  },
  {
    id: "salmon-fillet",
    name: "Phi lê cá hồi",
    code: "ING-FISH-004",
    category: "Hải sản",
    currentStock: 12.4,
    availableStock: 11.9,
    unit: "kg",
    minimumStock: 8,
    averageUnitCost: 270000,
    lastPurchaseCost: 268000,
    inventoryValue: 3348000,
    supplier: "Ocean Fresh",
    nearestExpiry: "2026-09-23",
    status: "normal",
    sevenDayChange: -1.2,
    thirtyDayChange: 2.1,
  },
  {
    id: "potato",
    name: "Khoai tây",
    code: "ING-VEG-018",
    category: "Rau củ",
    currentStock: 6.8,
    availableStock: 6.8,
    unit: "kg",
    minimumStock: 15,
    averageUnitCost: 28000,
    lastPurchaseCost: 29000,
    inventoryValue: 190400,
    supplier: "Da Lat Farm",
    nearestExpiry: "2026-09-21",
    status: "critical",
    sevenDayChange: 0.6,
    thirtyDayChange: 4.5,
  },
  {
    id: "romaine",
    name: "Xà lách Romaine",
    code: "ING-VEG-011",
    category: "Rau củ",
    currentStock: 4.2,
    availableStock: 3.6,
    unit: "kg",
    minimumStock: 5,
    averageUnitCost: 42000,
    lastPurchaseCost: 45000,
    inventoryValue: 176400,
    supplier: "Green Leaf",
    nearestExpiry: "2026-09-20",
    status: "low",
    sevenDayChange: 1.4,
    thirtyDayChange: 6.8,
  },
  {
    id: "cream",
    name: "Kem nấu ăn",
    code: "ING-DAIRY-002",
    category: "Sữa",
    currentStock: 9.5,
    availableStock: 9.5,
    unit: "l",
    minimumStock: 6,
    averageUnitCost: 88000,
    lastPurchaseCost: 87000,
    inventoryValue: 836000,
    supplier: "Dairy Hub",
    nearestExpiry: "2026-09-27",
    status: "normal",
    sevenDayChange: -0.8,
    thirtyDayChange: 1.6,
  },
];

export const stockTrend = [
  { label: "Sep 13", ribeye: 24, potato: 19, salmon: 15 },
  { label: "Sep 14", ribeye: 23, potato: 17, salmon: 14 },
  { label: "Sep 15", ribeye: 21, potato: 14, salmon: 13 },
  { label: "Sep 16", ribeye: 20, potato: 11, salmon: 13 },
  { label: "Sep 17", ribeye: 19, potato: 9, salmon: 12.8 },
  { label: "Sep 18", ribeye: 18.4, potato: 7.6, salmon: 12.6 },
  { label: "Sep 19", ribeye: 18.15, potato: 6.8, salmon: 12.4 },
];

export const priceTrend = [
  { label: "Aug 20", ribeye: 318000, salmon: 262000, potato: 27000 },
  { label: "Aug 27", ribeye: 326000, salmon: 266000, potato: 27200 },
  { label: "Sep 03", ribeye: 334000, salmon: 270000, potato: 27500 },
  { label: "Sep 10", ribeye: 345000, salmon: 272000, potato: 28600 },
  { label: "Sep 17", ribeye: 358000, salmon: 268000, potato: 29000 },
];

export interface Recipe {
  id: string;
  dish: string;
  category: string;
  sellingPrice: number;
  recipeCost: number;
  targetFoodCost: number;
  foodCostPercent: number;
  grossMargin: number;
  status: OperationalStatus;
  ingredients: Array<{
    name: string;
    quantity: number;
    unit: string;
    unitCost: number;
    totalCost: number;
  }>;
}

export const recipes: Recipe[] = [
  {
    id: "beef-steak",
    dish: "Bít tết bò",
    category: "Món chính",
    sellingPrice: 320000,
    recipeCost: 121600,
    targetFoodCost: 30,
    foodCostPercent: 38,
    grossMargin: 62,
    status: "high_cost",
    ingredients: [
      { name: "Thăn ngoại bò", quantity: 250, unit: "g", unitCost: 358, totalCost: 89500 },
      { name: "Khoai tây", quantity: 180, unit: "g", unitCost: 29, totalCost: 5220 },
      { name: "Bơ", quantity: 20, unit: "g", unitCost: 210, totalCost: 4200 },
      { name: "Nền sốt", quantity: 60, unit: "ml", unitCost: 145, totalCost: 8700 },
      { name: "Gia vị", quantity: 1, unit: "phần", unitCost: 13980, totalCost: 13980 },
    ],
  },
  {
    id: "carbonara",
    dish: "Mì Ý Carbonara",
    category: "Mì Ý",
    sellingPrice: 185000,
    recipeCost: 56000,
    targetFoodCost: 32,
    foodCostPercent: 30.3,
    grossMargin: 69.7,
    status: "healthy",
    ingredients: [
      { name: "Mì Ý", quantity: 120, unit: "g", unitCost: 70, totalCost: 8400 },
      { name: "Kem nấu ăn", quantity: 120, unit: "ml", unitCost: 88, totalCost: 10560 },
      { name: "Thịt xông khói", quantity: 60, unit: "g", unitCost: 380, totalCost: 22800 },
      { name: "Phô mai Parmesan", quantity: 25, unit: "g", unitCost: 420, totalCost: 10500 },
      { name: "Trứng", quantity: 1, unit: "cái", unitCost: 3740, totalCost: 3740 },
    ],
  },
  {
    id: "grilled-salmon",
    dish: "Cá hồi nướng",
    category: "Món chính",
    sellingPrice: 285000,
    recipeCost: 91200,
    targetFoodCost: 30,
    foodCostPercent: 32,
    grossMargin: 68,
    status: "warning",
    ingredients: [
      { name: "Phi lê cá hồi", quantity: 220, unit: "g", unitCost: 268, totalCost: 58960 },
      { name: "Rau ăn kèm", quantity: 120, unit: "g", unitCost: 95, totalCost: 11400 },
      { name: "Bơ chanh", quantity: 45, unit: "g", unitCost: 220, totalCost: 9900 },
      { name: "Gia vị", quantity: 1, unit: "phần", unitCost: 10940, totalCost: 10940 },
    ],
  },
];

export interface InventoryTransaction {
  id: string;
  dateTime: string;
  ingredient: string;
  type: "Nhập hàng" | "Nấu món" | "Hao hụt" | "Trả hàng" | "Làm lại" | "Điều chỉnh" | "Hết hạn";
  quantity: string;
  before: string;
  after: string;
  unitCost: number;
  costImpact: number;
  reference: string;
  staff: string;
  reason: string;
}

export const inventoryTransactions: InventoryTransaction[] = [
  {
    id: "TRX-8741",
    dateTime: "2026-09-19 10:20",
    ingredient: "Thăn ngoại bò",
    type: "Nấu món",
    quantity: "-250g",
    before: "18.40kg",
    after: "18.15kg",
    unitCost: 358000,
    costImpact: -89500,
    reference: "Đơn #1024 / Bít tết bò",
    staff: "Bếp trưởng Long",
    reason: "Trừ theo công thức",
  },
  {
    id: "TRX-8740",
    dateTime: "2026-09-19 09:45",
    ingredient: "Khoai tây",
    type: "Hao hụt",
    quantity: "-1.2kg",
    before: "8.00kg",
    after: "6.80kg",
    unitCost: 29000,
    costImpact: -34800,
    reference: "Hao hụt #W-311",
    staff: "Phụ bếp An",
    reason: "Hư trong sơ chế",
  },
  {
    id: "TRX-8738",
    dateTime: "2026-09-19 08:10",
    ingredient: "Kem nấu ăn",
    type: "Nhập hàng",
    quantity: "+6l",
    before: "3.50l",
    after: "9.50l",
    unitCost: 87000,
    costImpact: 522000,
    reference: "PO #P-442",
    staff: "Thủ kho Hoa",
    reason: "Nhập kho buổi sáng",
  },
  {
    id: "TRX-8733",
    dateTime: "2026-09-18 21:05",
    ingredient: "Thăn ngoại bò",
    type: "Làm lại",
    quantity: "-500g",
    before: "18.90kg",
    after: "18.40kg",
    unitCost: 358000,
    costImpact: -179000,
    reference: "Đơn #1018 / Làm lại",
    staff: "Bếp trưởng Bảo",
    reason: "Bít tết quá chín",
  },
];

export interface WasteRecord {
  id: string;
  date: string;
  item: string;
  quantity: string;
  cost: number;
  reason: string;
  order: string;
  station: string;
  staff: string;
  status: OperationalStatus;
}

export const wasteRecords: WasteRecord[] = [
  {
    id: "W-311",
    date: "2026-09-19 09:45",
    item: "Khoai tây",
    quantity: "1.2kg",
    cost: 34800,
    reason: "Hư hỏng",
    order: "-",
    station: "Chiên",
    staff: "Phụ bếp An",
    status: "waste",
  },
  {
    id: "W-310",
    date: "2026-09-18 21:05",
    item: "Bít tết bò",
    quantity: "2 phần",
    cost: 243200,
    reason: "Làm lại",
    order: "#1018",
    station: "Nướng",
    staff: "Bếp trưởng Bảo",
    status: "remake",
  },
  {
    id: "W-309",
    date: "2026-09-18 16:20",
    item: "Xà lách Romaine",
    quantity: "0.8kg",
    cost: 36000,
    reason: "Hết hạn",
    order: "-",
    station: "Bếp lạnh",
    staff: "Thủ kho Hoa",
    status: "expired",
  },
];

export const wasteByReason = [
  { name: "Lỗi nấu", value: 38 },
  { name: "Hết hạn", value: 18 },
  { name: "Hư hỏng", value: 24 },
  { name: "Sai định lượng", value: 12 },
  { name: "Khách trả", value: 8 },
];

export const actualVsTheoretical = [
  {
    ingredient: "Thăn ngoại bò",
    theoretical: "20.0kg",
    actual: "22.8kg",
    varianceQty: "+2.8kg",
    variancePercent: 14,
    varianceCost: 980000,
    status: "critical" as OperationalStatus,
  },
  {
    ingredient: "Khoai tây",
    theoretical: "34.4kg",
    actual: "36.1kg",
    varianceQty: "+1.7kg",
    variancePercent: 4.9,
    varianceCost: 49300,
    status: "warning" as OperationalStatus,
  },
  {
    ingredient: "Phi lê cá hồi",
    theoretical: "12.7kg",
    actual: "12.9kg",
    varianceQty: "+0.2kg",
    variancePercent: 1.6,
    varianceCost: 53600,
    status: "normal" as OperationalStatus,
  },
  {
    ingredient: "Kem nấu ăn",
    theoretical: "8.9l",
    actual: "8.8l",
    varianceQty: "-0.1l",
    variancePercent: -1.1,
    varianceCost: -8700,
    status: "normal" as OperationalStatus,
  },
];

export const varianceBreakdown = [
  { name: "Hao hụt", value: 0.8, cost: 286400 },
  { name: "Làm lại", value: 0.5, cost: 179000 },
  { name: "Khách trả", value: 0.3, cost: 107400 },
  { name: "Hết hạn", value: 0.2, cost: 71600 },
  { name: "Điều chỉnh", value: 0.4, cost: 143200 },
  { name: "Chưa giải thích", value: 0.6, cost: 214800 },
];

export interface FoodCostAlert {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  description: string;
  target: string;
  costImpact: number;
  createdAt: string;
  action: string;
  icon: LucideIcon;
}

export const foodCostAlerts: FoodCostAlert[] = [
  {
    id: "ALT-501",
    severity: "critical",
    title: "Chi phí thực phẩm bít tết bò vượt mục tiêu",
    description: "Chi phí thực phẩm hiện tại 38.0%, cao hơn mục tiêu 30.0%.",
    target: "Bít tết bò",
    costImpact: 980000,
    createdAt: "18:44",
    action: "Xem món",
    icon: AlertTriangle,
  },
  {
    id: "ALT-502",
    severity: "warning",
    title: "Giá thăn ngoại bò tăng",
    description: "Giá mua gần nhất tăng 12.4% trong 30 ngày.",
    target: "Thăn ngoại bò",
    costImpact: 612000,
    createdAt: "11:20",
    action: "So sánh NCC",
    icon: TrendingUp,
  },
  {
    id: "ALT-503",
    severity: "warning",
    title: "Chi phí hao hụt tăng ở trạm Nướng",
    description: "Chi phí làm lại cao hơn 23% so với mức chuẩn tuần.",
    target: "Trạm Nướng",
    costImpact: 243200,
    createdAt: "09:15",
    action: "Xem hao hụt",
    icon: Flame,
  },
  {
    id: "ALT-504",
    severity: "info",
    title: "Khoai tây dưới mức đặt lại",
    description: "Tồn hiện tại 6.8kg, tồn tối thiểu 15kg.",
    target: "Khoai tây",
    costImpact: 0,
    createdAt: "08:10",
    action: "Nhập kho",
    icon: PackageCheck,
  },
];

export const recommendations = [
  {
    id: "REC-01",
    dish: "Bít tết bò",
    priority: "Cao",
    cause: "Giá thăn ngoại bò tăng 15%",
    option: "Tăng giá bán từ 320.000 lên 350.000 VND",
    saving: 820000,
    expectedFoodCost: 34.7,
    impact: "Đổi giá menu",
  },
  {
    id: "REC-02",
    dish: "Bít tết bò",
    priority: "Cao",
    cause: "Chênh lệch định lượng ở trạm Nướng",
    option: "Giảm định lượng bò từ 250g xuống 230g",
    saving: 644000,
    expectedFoodCost: 35.1,
    impact: "Cập nhật công thức",
  },
  {
    id: "REC-03",
    dish: "Thăn ngoại bò",
    priority: "Trung bình",
    cause: "Nhà cung cấp ưu tiên không còn rẻ nhất",
    option: "Chuyển mua từ Prime Foods sang Saigon Meat Supply",
    saving: 420000,
    expectedFoodCost: 36.2,
    impact: "Rà soát NCC",
  },
  {
    id: "REC-04",
    dish: "Trạm Nướng",
    priority: "Trung bình",
    cause: "Chi phí làm lại cao hơn mức chuẩn",
    option: "Kiểm tra các phiếu làm lại bít tết trong ca tối",
    saving: 243200,
    expectedFoodCost: 31.8,
    impact: "Quy trình bếp",
  },
];

export const supplierComparison = [
  {
    supplier: "Prime Foods",
    latestPrice: 358000,
    averagePrice: 336000,
    leadTime: "1 ngày",
    lastPurchase: "2026-09-17",
    frequency: "Hàng tuần",
    preferred: true,
  },
  {
    supplier: "Saigon Meat Supply",
    latestPrice: 338000,
    averagePrice: 331000,
    leadTime: "2 ngày",
    lastPurchase: "2026-09-13",
    frequency: "2 tuần/lần",
    preferred: false,
  },
  {
    supplier: "Premium Butcher",
    latestPrice: 360000,
    averagePrice: 349000,
    leadTime: "1 ngày",
    lastPurchase: "2026-09-09",
    frequency: "Hàng tháng",
    preferred: false,
  },
];

export const notifications = [
  {
    id: "N-01",
    title: "Bàn 12 bít tết bò bị trễ",
    body: "Thời gian đã chạy 17 phút so với mục tiêu 18 phút.",
    type: "Món bị trễ",
    time: "2 phút trước",
    read: false,
    icon: AlertTriangle,
  },
  {
    id: "N-02",
    title: "Thăn ngoại bò dưới tồn tối thiểu",
    body: "Tồn hiện tại 18.15kg, tồn tối thiểu 20kg.",
    type: "Tồn kho thấp",
    time: "24 phút trước",
    read: false,
    icon: PackageCheck,
  },
  {
    id: "N-03",
    title: "Đơn mới từ bàn 8",
    body: "1 Mì Ý Carbonara đã chuyển đến trạm Sốt.",
    type: "Đơn mới",
    time: "31 phút trước",
    read: true,
    icon: Bell,
  },
];

export const reports = [
  {
    name: "Báo cáo chi phí thực phẩm",
    type: "Chi phí thực phẩm",
    range: "Hôm nay",
    owner: "Kế toán",
    updatedAt: "18:30",
  },
  {
    name: "Báo cáo hao hụt",
    type: "Hao hụt",
    range: "Tuần này",
    owner: "Bếp trưởng",
    updatedAt: "17:55",
  },
  {
    name: "Hiệu suất bếp",
    type: "Bếp",
    range: "Ca tối",
    owner: "Vận hành",
    updatedAt: "17:42",
  },
  {
    name: "Báo cáo giá nhà cung cấp",
    type: "Nhà cung cấp",
    range: "30 ngày",
    owner: "Thu mua",
    updatedAt: "10:15",
  },
];

export const staffMembers = [
  {
    name: "Minh Tran",
    role: "Quản lý",
    station: "Vận hành",
    status: "Đang hoạt động",
    shift: "Cả ngày",
  },
  {
    name: "Bếp trưởng Long",
    role: "Bếp trưởng",
    station: "Nướng",
    status: "Đang hoạt động",
    shift: "Ca tối",
  },
  {
    name: "Hoa Nguyen",
    role: "Thủ kho",
    station: "Kho",
    status: "Đang hoạt động",
    shift: "Ca sáng",
  },
  {
    name: "An Lê",
    role: "Phụ bếp",
    station: "Chiên",
    status: "Đang hoạt động",
    shift: "Ca tối",
  },
];
