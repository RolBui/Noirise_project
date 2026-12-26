import { toast } from "react-toastify";
import { demoUser, type KitchenRole } from "./kitchenflow-data";
import { API_BASE_URL, resolveMediaUrl } from "../shared/api/config";
import { compressImageForUpload } from "./imageUpload";

export { API_BASE_URL, resolveMediaUrl } from "../shared/api/config";
export const IS_DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

const ACCESS_TOKEN_STORAGE_KEY = "noirise-access-token";
const AUTH_UNAUTHORIZED_EVENT = "noirise:auth-unauthorized";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: KitchenRole;
  roleLabel: string;
  permissions?: string[];
  workspaces?: string[];
  branch: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  accessToken?: string | null;
}

export interface SupplierDto {
  id: string;
  name: string;
  code?: string | null;
  contact_name?: string | null;
  email?: string | null;
  phone?: string | null;
  status: string;
  portal_enabled?: boolean;
  portal_user_email?: string | null;
}

export interface SupplierAccountDto {
  id: string;
  supplier_id: string;
  supplier_name: string;
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
}

export interface AdminStaffDto {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  is_root: boolean;
  role: string;
  role_label: string;
  permissions: string[];
  custom_permissions: string[];
  status: string;
  activity_status: "active" | "idle" | "offline" | "inactive";
  last_activity_at: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface AdminStaffRoleDto {
  value: string;
  label: string;
  permissions: string[];
}

export interface AdminPermissionDto {
  code: string;
  label: string;
  group: string;
}

export interface AdminStaffPermissionsDto {
  membership_id: string;
  full_name: string;
  email: string;
  is_root: boolean;
  role: string;
  role_label: string;
  role_permissions: string[];
  custom_permissions: string[];
  effective_permissions: string[];
  permission_catalog: AdminPermissionDto[];
  assignable_permissions: string[];
}

export interface AdminStaffPermissionsUpdatePayload {
  permission_codes: string[];
}

export interface AdminStaffCreatePayload {
  email: string;
  full_name: string;
  password: string;
  role: string;
  status?: string;
}

export interface AdminStaffUpdatePayload {
  full_name?: string;
  role?: string;
  status?: string;
}

export interface SupplierAccountCreatePayload {
  supplier_id: string;
  email: string;
  full_name: string;
  password: string;
  role: string;
}

export interface SupplierAccountUpdatePayload {
  full_name?: string;
  password?: string;
  role?: string;
  status?: string;
}

export interface SupplierCreatePayload {
  name: string;
  code?: string | null;
  category?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  tax_code?: string | null;
  payment_terms?: string | null;
  notes?: string | null;
  status?: string;
  portal_account?: {
    enabled: boolean;
    email?: string | null;
    full_name?: string | null;
    password?: string | null;
    role?: string;
  };
}

export interface DiningAreaDto {
  id: string;
  name: string;
  code: string;
  display_order: number;
  active: boolean;
}

export interface DiningTableDto {
  id: string;
  area_id: string;
  area_name: string;
  code: string;
  name: string;
  capacity: number;
  status: "available" | "occupied" | "reserved" | "disabled";
  display_order: number;
  active: boolean;
  updated_at: string;
}

export interface KitchenStationDto {
  id: string;
  code: string;
  name: string;
  station_type: string;
  display_order: number;
  active: boolean;
}

export interface MenuItemDto {
  id: string;
  name: string;
  category_id: string | null;
  category: string;
  selling_price: number;
  image_url: string | null;
  active: boolean;
  station_id: string | null;
  station_name: string | null;
  prep_time_minutes: number;
}

export interface MenuCategoryDto {
  id: string;
  name: string;
  code: string;
  display_order: number;
  active: boolean;
  item_count: number;
}

export interface AdminDashboardDto {
  generated_at: string;
  branch: {
    id: string;
    name: string;
    currency: string;
    timezone: string;
  };
  kpis: {
    order_value_today: number;
    order_count_today: number;
    guest_count_today?: number;
    unprinted_order_count: number;
    average_food_cost_percent: number;
    waste_cost_today: number;
    inventory_value: number;
    low_stock_count: number;
    critical_stock_count: number;
  };
  order_trend: Array<{
    date: string;
    order_value: number;
    order_count: number;
    guest_count?: number;
  }>;
  alerts: Array<{
    id: string;
    severity: "info" | "warning" | "critical";
    title: string;
    description: string;
    cost_impact: number;
    action: string;
  }>;
  recent_orders: Array<{
    id: string;
    ticket_no: string;
    order_code?: string;
    table_name: string;
    order_type?: "dine_in" | "takeaway";
    cashier_name?: string;
    opened_at: string;
    item_count: number;
    items_summary?: string;
    payment_method?: "cash" | "qr" | "card" | null;
    status?: "serving" | "completed" | "cancelled";
    subtotal?: number;
    discount_amt?: number;
    discount_code?: string | null;
    tax_amt?: number;
    order_value: number;
    print_status: "pending" | "printed";
    items?: Array<{
      item_name: string;
      quantity: number;
      unit_price: number;
      note?: string | null;
    }>;
  }>;
  low_stock_items: Array<{
    id: string;
    name: string;
    current_stock: number;
    minimum_stock: number;
    unit_symbol: string;
    status: "low" | "critical";
  }>;
}

export interface AdminBranchSettingsDto {
  id: string;
  name: string;
  code: string;
  currency: string;
  timezone: string;
  target_food_cost_percent?: number;
}

export interface PromotionGiftItem {
  menu_item_id: string;
  menu_item_name: string;
  quantity: number;
}

export interface PromotionDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discount_type: "percentage" | "fixed" | "free_item";
  discount_value: number;
  gift_items: PromotionGiftItem[];
  max_discount_amt: number | null;
  min_order_amt: number;
  starts_at: string | null;
  ends_at: string | null;
  start_time: string | null;
  end_time: string | null;
  status: "draft" | "active" | "paused";
  usage_limit: number | null;
  usage_count: number;
  applies_dine_in: boolean;
  applies_takeaway: boolean;
  created_at: string;
  updated_at: string;
}

export interface PromotionPayload {
  code: string;
  name: string;
  description?: string | null;
  discount_type: "percentage" | "fixed" | "free_item";
  discount_value: number;
  gift_items?: PromotionGiftItem[];
  max_discount_amt?: number | null;
  min_order_amt?: number;
  starts_at?: string | null;
  ends_at?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  status?: "draft" | "active" | "paused";
  usage_limit?: number | null;
  applies_dine_in: boolean;
  applies_takeaway: boolean;
}

export interface IngredientDto {
  id: string;
  sku: string;
  name: string;
  category: string;
  current_stock: number;
  available_stock: number;
  reserved_stock: number;
  minimum_stock: number;
  target_stock: number;
  latest_unit_cost: number;
  average_unit_cost?: number;
  unit_id?: string;
  unit_symbol: string;
  recipe_unit_id?: string;
  recipe_unit_symbol?: string;
  pack_to_base_factor?: number;
  supplier_name: string | null;
  status: "out" | "low_stock" | "overstock" | "normal";
  status_label: string;
}

export interface UnitDto {
  id: string;
  name: string;
  symbol: string;
  dimension: string;
  ratio_to_dimension_base: number;
}

export interface InventoryMovementDto {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  unit_symbol: string;
  movement_type: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  reason: string;
  reference_code: string | null;
  note: string | null;
  created_at: string;
}

export interface RecipeDto {
  id: string;
  menu_item_id: string;
  dish: string;
  category: string;
  selling_price: number;
  recipe_cost: number;
  food_cost_percent: number;
  target_food_cost_percent: number;
  recipe_status?: "draft" | "active" | "retired";
  version?: number;
  yield_quantity?: number;
  yield_unit?: string;
  effective_from?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  supersedes_recipe_id?: string | null;
  batch_cost?: number;
  gross_margin: number;
  status: "over_target" | "healthy";
  ingredients: Array<{
    ingredient_id: string;
    ingredient_name: string;
    /** Quantity in the inventory base unit, used for consumption and cost. */
    quantity: number;
    /** Quantity/unit as entered by the chef, used when showing the recipe. */
    recipe_quantity?: number;
    recipe_unit_id?: string;
    recipe_unit_symbol?: string;
    waste_percent?: number;
    net_quantity?: number;
    unit_symbol: string;
    unit_cost: number;
    batch_line_cost?: number;
    line_cost: number;
  }>;
}

export interface WasteRecordDto {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  unit_symbol: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  reason: string;
  station: string | null;
  note: string | null;
  created_at: string;
}

export interface FoodCostVarianceDto {
  ingredient: string;
  theoretical_usage: number;
  actual_usage: number;
  unit_symbol: string;
  variance_qty: number;
  variance_percent: number;
  variance_cost: number;
  theoretical_cost?: number;
  last_recorded_at?: string | null;
  status: "critical" | "warning" | "healthy";
}

export interface FoodCostAlertDto {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  description: string;
  cost_impact: number;
  action: string;
  status: string;
  created_at: string;
}

export interface FoodCostRecommendationDto {
  id: string;
  title: string;
  body: string;
  saving: number;
}

export interface FoodCostOverviewDto {
  kpis: Array<{
    label: string;
    value: string;
    helper: string;
    tone: "good" | "warning" | "danger";
  }>;
  default_target_food_cost_percent?: number;
  ingredients: IngredientDto[];
  category_food_cost: Array<{
    category: string;
    food_cost_percent: number;
  }>;
  variances: FoodCostVarianceDto[];
  recommendations: FoodCostRecommendationDto[];
}

export interface MLRunDto {
  id: string;
  branch_id: string;
  run_mode: string;
  model_version: string;
  status: string;
  tier_summary: Record<string, number>;
  metrics: Record<string, number>;
  started_at: string | null;
  finished_at: string | null;
  error_message: string | null;
}

export interface MLForecastDto {
  ingredient_id: string;
  ingredient_name: string;
  horizon_days: number;
  total_p10: number;
  total_p50: number;
  total_p90: number;
  safety_stock: number;
  recommended_order_qty: number;
  tier_used: string;
  model_version: string;
  run_at: string | null;
}

export interface MLAnomalyAlertDto {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  detected_date: string | null;
  theoretical_usage: number;
  actual_usage: number;
  variance_qty: number;
  variance_cost: number;
  anomaly_score: number;
  z_score: number;
  detector: string;
  severity: "warning" | "critical" | string;
  is_resolved: boolean;
  model_version: string;
  created_at: string | null;
}

export interface MLComboSuggestionDto {
  id: string;
  combo_title: string;
  items: Array<{ menu_item_id: string; name: string; qty: number }>;
  target_ingredients: Array<{
    ingredient_id: string;
    ingredient_name: string;
    cleared_qty: number;
  }>;
  estimated_cost: number;
  suggested_price: number;
  estimated_saved_waste_value: number;
  priority_rank: number;
  model_version: string;
  created_at: string | null;
}

export class ApiError extends Error {
  status: number;
  detail?: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

export function readStoredAccessToken() {
  if (typeof window === "undefined") {
    return null;
  }
  return window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
}

function storeAccessToken(accessToken: string | null | undefined) {
  if (typeof window === "undefined") {
    return;
  }
  if (accessToken) {
    window.sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    return;
  }
  window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
}

function notifyUnauthorized() {
  storeAccessToken(null);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
  }
}

function resolveApiErrorMessage(status: number, body: unknown) {
  if (body && typeof body === "object") {
    const detail = (body as Record<string, unknown>).detail;
    const message = (body as Record<string, unknown>).message;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }
  if (status === 401) {
    return "Phiên đăng nhập đã hết hạn.";
  }
  return `Request failed with status ${status}`;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  const accessToken = readStoredAccessToken();

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "";
    const message =
      rawMessage === "Failed to fetch"
        ? "Không thể kết nối máy chủ Noirise. Kiểm tra API rồi thử lại."
        : rawMessage || "Không thể kết nối máy chủ Noirise.";
    toast.error(message, { toastId: `api-error:${path}:network` });
    throw error;
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    const message = resolveApiErrorMessage(response.status, body);
    if (response.status !== 401) {
      toast.error(message, { toastId: `api-error:${path}:${response.status}` });
    }
    throw new ApiError(response.status, message, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

async function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}

async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: "DELETE" });
}

export function listSuppliers() {
  return apiGet<SupplierDto[]>("/suppliers");
}

export function getAdminDashboard(range: "7d" | "30d" | "1y" = "7d") {
  return apiGet<AdminDashboardDto>(`/admin/dashboard?range=${range}`);
}

export function listPromotions() {
  return apiGet<PromotionDto[]>("/promotions");
}

export function createPromotion(payload: PromotionPayload) {
  return apiPost<PromotionDto>("/promotions", payload);
}

export function updatePromotion(promotionId: string, payload: Partial<PromotionPayload>) {
  return apiPatch<PromotionDto>(`/promotions/${promotionId}`, payload);
}

export function deletePromotion(promotionId: string) {
  return apiDelete<{ id: string; mode: "deleted" | "archived" }>(`/promotions/${promotionId}`);
}

export function listAdminStaff() {
  return apiGet<AdminStaffDto[]>("/admin/staff");
}

export function listAdminStaffRoles() {
  return apiGet<AdminStaffRoleDto[]>("/admin/staff/roles");
}

export function createAdminStaff(payload: AdminStaffCreatePayload) {
  return apiPost<AdminStaffDto>("/admin/staff", payload);
}

export function updateAdminStaff(
  membershipId: string,
  payload: AdminStaffUpdatePayload,
) {
  return apiPatch<AdminStaffDto>(`/admin/staff/${membershipId}`, payload);
}

export function resetAdminStaffPassword(membershipId: string, password: string) {
  return apiPost<{ ok: boolean }>(
    `/admin/staff/${membershipId}/reset-password`,
    { password },
  );
}

export function deleteAdminStaff(membershipId: string) {
  return apiDelete<{ ok: boolean; deleted_user: boolean }>(
    `/admin/staff/${membershipId}`,
  );
}

export function getAdminStaffPermissions(membershipId: string) {
  return apiGet<AdminStaffPermissionsDto>(
    `/admin/staff/${membershipId}/permissions`,
  );
}

export function updateAdminStaffPermissions(
  membershipId: string,
  payload: AdminStaffPermissionsUpdatePayload,
) {
  return apiPut<AdminStaffPermissionsDto>(
    `/admin/staff/${membershipId}/permissions`,
    payload,
  );
}

export function getAdminBranchSettings() {
  return apiGet<AdminBranchSettingsDto>("/admin/settings/branch");
}

export function updateAdminBranchSettings(payload: {
  name: string;
  currency: string;
  timezone: string;
  target_food_cost_percent?: number;
}) {
  return apiPatch<AdminBranchSettingsDto>("/admin/settings/branch", payload);
}

export function listIngredients() {
  return apiGet<IngredientDto[]>("/ingredients");
}

export function listUnits() {
  return apiGet<UnitDto[]>("/units");
}

export function listInventoryMovements() {
  return apiGet<InventoryMovementDto[]>("/inventory/movements");
}

export function listRecipes() {
  return apiGet<RecipeDto[]>("/recipes");
}

export function getRecipe(recipeId: string) {
  return apiGet<RecipeDto>(`/recipes/${recipeId}`);
}

export interface RecipeUpsertPayload {
  menu_item_id?: string;
  menu_item_name?: string;
  category_id?: string;
  category?: string;
  selling_price?: number;
  target_food_cost_percent: number;
  yield_quantity: number;
  yield_unit: string;
  notes?: string;
  ingredients: Array<{
    ingredient_id: string;
    recipe_unit_id?: string;
    quantity: number;
    waste_percent?: number;
  }>;
}

export function createRecipe(payload: RecipeUpsertPayload) {
  return apiPost<RecipeDto>("/recipes", payload);
}

export function createRecipeRevision(recipeId: string, payload: RecipeUpsertPayload) {
  return apiPost<RecipeDto>(`/recipes/${recipeId}/revisions`, payload);
}

export function updateRecipe(recipeId: string, payload: RecipeUpsertPayload) {
  return apiPut<RecipeDto>(`/recipes/${recipeId}`, payload);
}

export function deleteRecipe(recipeId: string) {
  return apiDelete<void>(`/recipes/${recipeId}`);
}

export function activateRecipe(recipeId: string) {
  return apiPost<RecipeDto>(`/recipes/${recipeId}/activate`, {});
}

export function listWasteRecords() {
  return apiGet<WasteRecordDto[]>("/waste-records");
}

export function getFoodCostOverview() {
  return apiGet<FoodCostOverviewDto>("/food-cost/overview");
}

export function updateFoodCostTarget(targetPercent: number) {
  return apiPatch<{ target_food_cost_percent: number }>("/food-cost/target", {
    target_food_cost_percent: targetPercent,
  });
}

export function listFoodCostVariances(params?: {
  dateFrom?: string | null;
  dateTo?: string | null;
}) {
  const search = new URLSearchParams();
  if (params?.dateFrom) search.set("date_from", params.dateFrom);
  if (params?.dateTo) search.set("date_to", params.dateTo);
  const queryString = search.toString();
  return apiGet<FoodCostVarianceDto[]>(
    `/food-cost/actual-vs-theoretical${queryString ? `?${queryString}` : ""}`,
  );
}

export function listFoodCostAlerts() {
  return apiGet<FoodCostAlertDto[]>("/food-cost/alerts");
}

export function listFoodCostRecommendations() {
  return apiGet<FoodCostRecommendationDto[]>("/food-cost/recommendations");
}

export function getLatestMLRun() {
  return apiGet<MLRunDto | null>("/ml/runs/latest");
}

export function listMLForecasts() {
  return apiGet<MLForecastDto[]>("/ml/forecasts");
}

export function listMLAnomalies() {
  return apiGet<MLAnomalyAlertDto[]>("/ml/anomalies");
}

export function listMLComboSuggestions() {
  return apiGet<MLComboSuggestionDto[]>("/ml/combo-suggestions");
}

export function createSupplier(payload: SupplierCreatePayload) {
  return apiPost<SupplierDto>("/suppliers", payload);
}

export function listSupplierAccounts() {
  return apiGet<SupplierAccountDto[]>("/admin/supplier-accounts");
}

export function createSupplierAccount(payload: SupplierAccountCreatePayload) {
  return apiPost<SupplierAccountDto>("/admin/supplier-accounts", payload);
}

export function updateSupplierAccount(
  membershipId: string,
  payload: SupplierAccountUpdatePayload,
) {
  return apiPatch<SupplierAccountDto>(
    `/admin/supplier-accounts/${membershipId}`,
    payload,
  );
}

export function listDiningAreas(includeInactive = true) {
  return apiGet<DiningAreaDto[]>(
    `/restaurant-config/areas?include_inactive=${includeInactive}`,
  );
}

export function createDiningArea(payload: {
  name: string;
  code: string;
  display_order?: number;
}) {
  return apiPost<DiningAreaDto>("/restaurant-config/areas", payload);
}

export function updateDiningArea(
  areaId: string,
  payload: Partial<Pick<DiningAreaDto, "name" | "display_order" | "active">>,
) {
  return apiPatch<DiningAreaDto>(`/restaurant-config/areas/${areaId}`, payload);
}

export function listDiningTables(includeInactive = true) {
  return apiGet<DiningTableDto[]>(
    `/restaurant-config/tables?include_inactive=${includeInactive}`,
  );
}

export function createDiningTable(payload: {
  area_id: string;
  code: string;
  name: string;
  capacity: number;
  status: DiningTableDto["status"];
  display_order?: number;
}) {
  return apiPost<DiningTableDto>("/restaurant-config/tables", payload);
}

export function updateDiningTable(
  tableId: string,
  payload: Partial<
    Pick<
      DiningTableDto,
      "area_id" | "name" | "capacity" | "status" | "display_order" | "active"
    >
  >,
) {
  return apiPatch<DiningTableDto>(
    `/restaurant-config/tables/${tableId}`,
    payload,
  );
}

export function listMenuItems(includeInactive = true) {
  return apiGet<MenuItemDto[]>(
    `/restaurant-config/menu-items?include_inactive=${includeInactive}`,
  );
}

export function listMenuCategories(includeInactive = true) {
  return apiGet<MenuCategoryDto[]>(
    `/restaurant-config/menu-categories?include_inactive=${includeInactive}`,
  );
}

export function createMenuCategory(payload: {
  name: string;
  code?: string | null;
  display_order?: number;
  active?: boolean;
}) {
  return apiPost<MenuCategoryDto>("/restaurant-config/menu-categories", payload);
}

export function updateMenuCategory(
  categoryId: string,
  payload: Partial<{
    name: string;
    code: string;
    display_order: number;
    active: boolean;
  }>,
) {
  return apiPatch<MenuCategoryDto>(
    `/restaurant-config/menu-categories/${categoryId}`,
    payload,
  );
}

export function deleteMenuCategory(categoryId: string) {
  return apiDelete<{ id: string; mode: "deleted" | "archived" }>(
    `/restaurant-config/menu-categories/${categoryId}`,
  );
}

export function createMenuItem(payload: {
  name: string;
  category_id: string;
  selling_price: number;
  image_url: string | null;
  station_id: string | null;
  prep_time_minutes: number;
  active: boolean;
}) {
  return apiPost<MenuItemDto>("/restaurant-config/menu-items", payload);
}

export function updateMenuItem(
  menuItemId: string,
  payload: Partial<{
    name: string;
    category_id: string;
    selling_price: number;
    image_url: string | null;
    station_id: string | null;
    prep_time_minutes: number;
    active: boolean;
  }>,
) {
  return apiPatch<MenuItemDto>(
    `/restaurant-config/menu-items/${menuItemId}`,
    payload,
  );
}

export function deleteMenuItem(menuItemId: string) {
  return apiDelete<{
    id: string;
    mode: "deleted";
    deleted_recipes: number;
    detached_order_lines: number;
  }>(`/restaurant-config/menu-items/${menuItemId}`);
}

export interface CloudinaryUploadSignature {
  cloud_name: string;
  api_key: string;
  timestamp: number;
  folder: string;
  public_id: string;
  signature: string;
  upload_url: string;
}

export function signMenuItemImageUpload() {
  return apiPost<CloudinaryUploadSignature>(
    "/restaurant-config/menu-items/images/sign",
    {},
  );
}

export async function uploadMenuItemImage(image: File) {
  const prepared = await compressImageForUpload(image, {
    maxDimension: 1200,
    quality: 0.85,
  });

  let signature: CloudinaryUploadSignature | null = null;
  try {
    signature = await signMenuItemImageUpload();
  } catch (error) {
    // Only fall back to legacy server-proxy upload if the sign endpoint is
    // unavailable (e.g. rolling backend deploy). Propagate auth/503 errors.
    if (error instanceof ApiError && error.status === 404) {
      const body = new FormData();
      body.append("image", prepared);
      return apiRequest<{ image_url: string }>(
        "/restaurant-config/menu-items/images",
        {
          method: "POST",
          body,
        },
      );
    }
    throw error;
  }

  const form = new FormData();
  form.append("file", prepared);
  form.append("api_key", signature.api_key);
  form.append("timestamp", String(signature.timestamp));
  form.append("folder", signature.folder);
  form.append("public_id", signature.public_id);
  form.append("signature", signature.signature);

  const response = await fetch(signature.upload_url, {
    method: "POST",
    body: form,
  });
  const payload = (await response.json().catch(() => null)) as
    | { secure_url?: string; error?: { message?: string } }
    | null;

  if (!response.ok || !payload?.secure_url) {
    const message =
      payload?.error?.message || "Tải ảnh lên Cloudinary thất bại.";
    toast.error(message);
    throw new ApiError(response.status || 502, message);
  }

  return {
    image_url:
      resolveMediaUrl(payload.secure_url, { width: 800 }) || payload.secure_url,
  };
}

export function listKitchenStations(includeInactive = false) {
  return apiGet<KitchenStationDto[]>(
    `/kitchen/stations?include_inactive=${includeInactive}`,
  );
}

export function createKitchenStation(payload: { name: string }) {
  return apiPost<KitchenStationDto>("/kitchen/stations", payload);
}

export function updateKitchenStation(
  stationId: string,
  payload: Partial<{ name: string; active: boolean }>,
) {
  return apiPatch<KitchenStationDto>(`/kitchen/stations/${stationId}`, payload);
}

export function deleteKitchenStation(stationId: string) {
  return apiDelete<{
    id: string;
    mode: "deleted" | "archived";
    detached_routes: number;
  }>(`/kitchen/stations/${stationId}`);
}

export function subscribeToUnauthorized(callback: () => void) {
  window.addEventListener(AUTH_UNAUTHORIZED_EVENT, callback);
  return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, callback);
}

export const authApi = {
  login: async (
    email: string,
    password: string,
  ): Promise<AuthSessionResponse> => {
    if (IS_DEMO_MODE) {
      if (!email.trim() || !password.trim()) {
        throw new ApiError(400, "Vui lòng nhập email và mật khẩu.");
      }
      const accessToken = "demo-kitchenflow-session";
      storeAccessToken(accessToken);
      return {
        user: {
          ...demoUser,
          email: email.trim(),
        },
        accessToken,
      };
    }

    const response = await apiPost<AuthSessionResponse>("/auth/login", {
      email,
      password,
    });
    storeAccessToken(response.accessToken);
    return response;
  },

  me: async (): Promise<AuthSessionResponse> => {
    if (IS_DEMO_MODE) {
      const accessToken = readStoredAccessToken();
      if (!accessToken) {
        throw new ApiError(401, "Phiên đăng nhập chưa tồn tại.");
      }
      return { user: demoUser, accessToken };
    }

    return apiGet<AuthSessionResponse>("/auth/me");
  },

  logout: async () => {
    try {
      if (!IS_DEMO_MODE) {
        await apiPost<{ message: string }>("/auth/logout");
      }
    } finally {
      storeAccessToken(null);
    }
  },
};
