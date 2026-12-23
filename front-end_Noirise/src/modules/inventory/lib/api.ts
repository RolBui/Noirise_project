import { API_BASE_URL } from "../../../shared/api/config";

export { API_BASE_URL } from "../../../shared/api/config";

const ACCESS_TOKEN_STORAGE_KEY = "noirise-access-token";
const AUTH_UNAUTHORIZED_EVENT = "noirise:auth-unauthorized";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  accountType: "internal" | "supplier";
  role: string;
  roleLabel: string;
  permissions?: string[];
  workspaces?: string[];
  branchId?: string | null;
  branch?: string | null;
}

export interface AuthSessionResponse {
  user: AuthUser;
  accessToken?: string | null;
}

export class InventoryApiError extends Error {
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

export function subscribeToUnauthorized(callback: () => void) {
  window.addEventListener(AUTH_UNAUTHORIZED_EVENT, callback);
  return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, callback);
}

function authHeaders(): Record<string, string> {
  const accessToken = readStoredAccessToken();
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

async function apiGet<T>(path: string): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...authHeaders(),
      },
    });
  } catch (error) {
    throw new InventoryApiError(
      0,
      error instanceof Error
        ? error.message
        : "Khong the ket noi Noirise API.",
      error,
    );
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
    const detail =
      body && typeof body === "object"
        ? (body as Record<string, unknown>).detail
        : undefined;
    throw new InventoryApiError(
      response.status,
      typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}`,
      body,
    );
  }

  return response.json() as Promise<T>;
}

async function apiPost<T>(path: string, body: unknown): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new InventoryApiError(
      0,
      error instanceof Error
        ? error.message
        : "Khong the ket noi Noirise API.",
      error,
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    const detail =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).detail
        : undefined;
    throw new InventoryApiError(
      response.status,
      typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}`,
      payload,
    );
  }

  return response.json() as Promise<T>;
}

async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "PATCH",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new InventoryApiError(
      0,
      error instanceof Error
        ? error.message
        : "Khong the ket noi Noirise API.",
      error,
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    const detail =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).detail
        : undefined;
    throw new InventoryApiError(
      response.status,
      typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}`,
      payload,
    );
  }

  return response.json() as Promise<T>;
}

async function apiPut<T>(path: string, body: unknown): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "PUT",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new InventoryApiError(
      0,
      error instanceof Error
        ? error.message
        : "Khong the ket noi Noirise API.",
      error,
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    const detail =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).detail
        : undefined;
    throw new InventoryApiError(
      response.status,
      typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}`,
      payload,
    );
  }

  return response.json() as Promise<T>;
}

async function apiDelete<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "DELETE",
      credentials: "include",
      headers: { Accept: "application/json", ...authHeaders() },
    });
  } catch (error) {
    throw new InventoryApiError(
      0,
      error instanceof Error ? error.message : "Không thể kết nối Noirise API.",
      error,
    );
  }
  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized();
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    const detail =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).detail
        : undefined;
    throw new InventoryApiError(
      response.status,
      typeof detail === "string" ? detail : `Request failed with status ${response.status}`,
      payload,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type StockDocumentType =
  | "opening_balance"
  | "receipt"
  | "issue"
  | "adjustment"
  | "waste"
  | "purchase_return"
  | "transfer_in"
  | "transfer_out"
  | "kitchen_issue"
  | "kitchen_return"
  | "stocktake_gain"
  | "stocktake_loss"
  | "prep_consume"
  | "prep_produce"
  | "sale_consumption";

export interface UnitDto {
  id: string;
  name: string;
  symbol: string;
  dimension?: string;
  ratio_to_dimension_base?: number;
}

export interface IngredientDto {
  id: string;
  sku: string;
  name: string;
  category: string;
  current_stock: number;
  available_stock?: number;
  reserved_stock?: number;
  minimum_stock: number;
  target_stock?: number | null;
  maximum_stock?: number | null;
  latest_unit_cost: number;
  average_unit_cost?: number;
  latest_purchase_cost?: number;
  previous_purchase_cost?: number | null;
  latest_purchase_change_percent?: number | null;
  unit_id: string;
  unit_symbol: string;
  base_unit_id?: string;
  base_unit_symbol?: string;
  recipe_unit_id?: string;
  recipe_unit_symbol?: string;
  purchase_unit_id?: string;
  purchase_unit_symbol?: string;
  pack_to_base_factor?: number;
  package_label?: string | null;
  purchase_current_stock?: number;
  purchase_unit_cost?: number;
  purchase_latest_cost?: number;
  purchase_conversions?: Array<{
    id: string;
    unit_id: string;
    unit_symbol: string;
    factor: number;
    label: string;
  }>;
  supplier_products?: Array<{
    id: string;
    supplier_id?: string | null;
    supplier_name?: string | null;
    supplier_sku?: string | null;
    purchase_unit_id: string;
    purchase_unit_symbol: string;
    inner_unit_id?: string | null;
    inner_unit_symbol?: string | null;
    units_per_purchase?: number;
    base_quantity_per_inner?: number;
    pack_to_base_factor: number;
    package_label?: string | null;
    last_purchase_price?: number | null;
    is_preferred?: boolean;
  }>;
  supplier_count?: number;
  supplier_id?: string | null;
  supplier_name?: string | null;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  warehouse_setting_id?: string | null;
  default_location_id?: string | null;
  default_location_name?: string | null;
  allow_fraction?: boolean;
  quantity_precision?: number;
  track_lot?: boolean;
  track_expiry?: boolean;
  shelf_life_days_default?: number | null;
  expiry_alert_days?: number | null;
  storage_instruction?: string | null;
  status: string;
  status_label: string;
  master_status?: string;
  active: boolean;
}

export interface IngredientCategoryDto {
  id: string;
  name: string;
  active: boolean;
  item_count: number;
}

export interface SupplierDto {
  id: string;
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
  status: string;
  portal_enabled?: boolean;
  portal_user_email?: string | null;
}

export type PurchaseOrderStatus =
  | "draft"
  | "sent"
  | "viewed"
  | "confirmed"
  | "partially_confirmed"
  | "rejected"
  | "received"
  | "cancelled";

export interface PurchaseOrderLineDto {
  id: string;
  ingredient_id?: string | null;
  ingredient_name: string;
  category_name?: string | null;
  unit_id?: string | null;
  unit_symbol: string;
  ordered_qty: number;
  confirmed_qty?: number | null;
  received_qty?: number | null;
  proposed_unit_price: number;
  confirmed_unit_price?: number | null;
  status: string;
  note?: string | null;
  supplier_note?: string | null;
}

export interface PurchaseOrderDto {
  id: string;
  order_no: string;
  status: PurchaseOrderStatus;
  status_label: string;
  source_channel: string;
  branch_id: string;
  warehouse_id: string;
  warehouse_name?: string | null;
  supplier_id?: string | null;
  supplier_name: string;
  contact_name?: string | null;
  contact_phone?: string | null;
  needed_at?: string | null;
  delivery_note?: string | null;
  note?: string | null;
  created_by?: string | null;
  sent_at?: string | null;
  supplier_viewed_at?: string | null;
  supplier_confirmed_at?: string | null;
  received_at?: string | null;
  received_document_id?: string | null;
  public_token?: string | null;
  invoice_no?: string | null;
  created_at: string;
  updated_at: string;
  line_count: number;
  total_ordered: number;
  total_confirmed: number;
  lines: PurchaseOrderLineDto[];
}

export interface WarehouseDto {
  id: string;
  branch_id: string;
  branch_name?: string | null;
  name: string;
  code: string;
  kind: string;
  active: boolean;
}

export interface WarehouseCreatePayload {
  name: string;
  code?: string | null;
  kind?: string;
  branch_id?: string | null;
}

export interface WarehouseUpdatePayload {
  name: string;
  kind?: string;
}

export interface WasteRecordDto {
  id: string;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  ingredient_id: string;
  ingredient_name: string;
  unit_symbol: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  reason: string;
  station?: string | null;
  note?: string | null;
  created_at: string;
}

export interface StockDocumentLineDto {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  unit_symbol: string;
  quantity: number;
  source_unit_id?: string | null;
  source_unit_symbol?: string | null;
  source_quantity?: number | null;
  conversion_factor?: number;
  purchase_unit_cost?: number | null;
  package_inner_unit_id?: string | null;
  package_inner_unit_symbol?: string | null;
  package_units_per_purchase?: number | null;
  package_base_quantity_per_inner?: number | null;
  package_label?: string | null;
  unit_cost: number;
  total_cost: number;
  note?: string | null;
}

export interface StockDocumentDto {
  id: string;
  document_no: string;
  document_type: StockDocumentType;
  status: string;
  warehouse_id: string;
  warehouse_name?: string | null;
  partner_name?: string | null;
  occurred_at?: string | null;
  reference_type?: string | null;
  reference_id?: string | null;
  reason_code?: string | null;
  issue_scope?: "internal" | "external" | null;
  reversal_of_id?: string | null;
  reason: string;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  destination_address?: string | null;
  delivery_at?: string | null;
  note?: string | null;
  created_by?: string | null;
  posted_by?: string | null;
  created_at: string;
  posted_at?: string | null;
  line_count: number;
  total_quantity: number;
  total_cost: number;
  lines: StockDocumentLineDto[];
}

export interface InventoryMovementDto {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  unit_symbol: string;
  movement_type: StockDocumentType | "adjustment";
  direction: "in" | "out";
  quantity: number;
  signed_quantity: number;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  unit_cost: number;
  total_cost: number;
  reason: string;
  reference_code?: string | null;
  reference_type?: string | null;
  reference_id?: string | null;
  is_reversal?: boolean;
  reversal_of_id?: string | null;
  document_id?: string | null;
  document_no?: string | null;
  created_by?: string | null;
  note?: string | null;
  created_at: string;
}

export interface StockDocumentLineCreatePayload {
  ingredient_id?: string | null;
  ingredient_name?: string | null;
  category_name?: string | null;
  quantity: number;
  source_unit_id?: string | null;
  base_unit_id?: string | null;
  supplier_ingredient_id?: string | null;
  source_quantity?: number | null;
  conversion_factor?: number;
  package_inner_unit_id?: string | null;
  package_units_per_purchase?: number | null;
  package_base_quantity_per_inner?: number | null;
  package_label?: string | null;
  unit_cost?: number | null;
  note?: string | null;
}

export interface StockDocumentCreatePayload {
  document_type: StockDocumentType;
  warehouse_id?: string | null;
  partner_name?: string | null;
  supplier_id?: string | null;
  occurred_at?: string | null;
  reference_type?: string | null;
  reference_id?: string | null;
  reason_code?: string | null;
  issue_scope?: "internal" | "external" | null;
  reason?: string;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  destination_address?: string | null;
  delivery_at?: string | null;
  note?: string | null;
  created_by?: string | null;
  posted_by?: string | null;
  branch_id?: string | null;
  post_now?: boolean;
  idempotency_key?: string | null;
  lines: StockDocumentLineCreatePayload[];
}

export interface PurchaseOrderLineCreatePayload {
  ingredient_id?: string | null;
  ingredient_name?: string | null;
  category_name?: string | null;
  ordered_qty: number;
  unit_id?: string | null;
  unit_name?: string | null;
  proposed_unit_price?: number | null;
  note?: string | null;
}

export interface PurchaseOrderCreatePayload {
  supplier_id?: string | null;
  supplier_name?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  warehouse_id?: string | null;
  needed_at?: string | null;
  source_channel?: string;
  delivery_note?: string | null;
  note?: string | null;
  created_by?: string | null;
  branch_id?: string | null;
  lines: PurchaseOrderLineCreatePayload[];
}

export interface PurchaseOrderSendPayload {
  channel?: string;
}

export interface PurchaseOrderConfirmLinePayload {
  line_id: string;
  confirmed_qty: number;
  confirmed_unit_price?: number | null;
  status?: string;
  supplier_note?: string | null;
}

export interface PurchaseOrderSupplierConfirmPayload {
  contact_name?: string | null;
  contact_phone?: string | null;
  delivery_note?: string | null;
  lines: PurchaseOrderConfirmLinePayload[];
}

export interface PurchaseOrderReceiveLinePayload {
  line_id: string;
  received_qty: number;
  unit_cost?: number | null;
  note?: string | null;
}

export interface PurchaseOrderReceivePayload {
  received_by?: string | null;
  invoice_no?: string | null;
  occurred_at?: string | null;
  note?: string | null;
  lines: PurchaseOrderReceiveLinePayload[];
}

export interface StockDocumentPostPayload {
  posted_by?: string | null;
}

export interface StockDocumentReversePayload {
  posted_by?: string | null;
  reason?: string;
}

export interface StockCountLineDto {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  sku: string;
  category: string;
  unit_symbol: string;
  location_id?: string | null;
  location_name?: string | null;
  expected_qty: number;
  counted_qty?: number | null;
  variance_qty?: number | null;
  unit_cost: number;
  variance_value: number;
  note?: string | null;
  status: "pending" | "done" | "variance";
}

export interface StockCountSessionDto {
  id: string;
  session_no: string;
  status: string;
  status_label: string;
  warehouse_id: string;
  warehouse_name?: string | null;
  area: string;
  method: string;
  assignee?: string | null;
  note?: string | null;
  created_by?: string | null;
  posted_by?: string | null;
  created_at: string;
  posted_at?: string | null;
  adjustment_document_id?: string | null;
  total_items: number;
  counted_items: number;
  variance_value: number;
  lines: StockCountLineDto[];
}

export interface StockCountSessionCreatePayload {
  warehouse_id?: string | null;
  area?: string;
  method?: string;
  assignee?: string | null;
  note?: string | null;
  created_by?: string | null;
}

export interface StockCountLineUpdatePayload {
  counted_qty: number | null;
  note?: string | null;
}

export interface StockCountPostPayload {
  posted_by?: string | null;
  reason?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  limit: number;
  offset: number;
  total: number;
}

export interface IngredientCreatePayload {
  name: string;
  sku?: string | null;
  category: string;
  unit_id: string;
  recipe_unit_id?: string | null;
  supplier_id?: string | null;
  warehouse_id?: string | null;
  default_location_id?: string | null;
  min_qty?: number | null;
  target_qty?: number | null;
  max_qty?: number | null;
  reorder_point?: number | null;
  purchase_unit_id?: string | null;
  supplier_sku?: string | null;
  pack_to_base_factor?: number | null;
  lead_time_days?: number | null;
  last_purchase_price?: number | null;
  opening_qty?: number | null;
  opening_unit_cost?: number | null;
  opening_note?: string | null;
  allow_fraction?: boolean;
  quantity_precision?: number;
  track_lot?: boolean;
  track_expiry?: boolean;
  shelf_life_days_default?: number | null;
  expiry_alert_days?: number | null;
  storage_instruction?: string | null;
  current_stock?: number;
  minimum_stock?: number;
  latest_unit_cost?: number;
}

export interface IngredientUpdatePayload {
  name?: string;
  category?: string;
  unit_id?: string;
  recipe_unit_id?: string | null;
  warehouse_id?: string | null;
  min_qty?: number | null;
  target_qty?: number | null;
  max_qty?: number | null;
  reorder_point?: number | null;
  active?: boolean;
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
  } | null;
}

export interface WasteRecordCreatePayload {
  ingredient_id: string;
  quantity: number;
  reason: string;
  station?: string | null;
  note?: string | null;
  warehouse_id?: string | null;
}

export const authApi = {
  login: async (
    email: string,
    password: string,
  ): Promise<AuthSessionResponse> => {
    const response = await apiPost<AuthSessionResponse>("/auth/login", {
      email,
      password,
    });
    storeAccessToken(response.accessToken);
    return response;
  },

  me: async (): Promise<AuthSessionResponse> => {
    return apiGet<AuthSessionResponse>("/auth/me");
  },

  logout: async () => {
    try {
      await apiPost<{ message: string }>("/auth/logout", {});
    } finally {
      notifyUnauthorized();
    }
  },
};

export async function listStockDocuments({
  documentType,
  limit = 20,
  offset = 0,
  status,
  warehouseId,
}: {
  documentType?: StockDocumentType;
  limit?: number;
  offset?: number;
  status?: string;
  warehouseId?: string | null;
} = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (documentType) {
    params.set("document_type", documentType);
  }
  if (status) {
    params.set("status", status);
  }
  if (warehouseId) {
    params.set("warehouse_id", warehouseId);
  }

  return apiGet<PaginatedResponse<StockDocumentDto>>(
    `/inventory/documents?${params.toString()}`,
  );
}

export function listInventoryMovements(warehouseId?: string | null) {
  const query = warehouseId ? `?warehouse_id=${encodeURIComponent(warehouseId)}` : "";
  return apiGet<InventoryMovementDto[]>(`/inventory/movements${query}`);
}

export type IngredientLotDto = {
  id: string;
  document_id: string;
  document_number: string;
  supplier_id?: string | null;
  supplier_name: string;
  package_label: string;
  quantity: number;
  unit_symbol: string;
  base_quantity: number;
  unit_cost: number;
  base_unit_cost?: number;
  received_at?: string | null;
};

export function listIngredientLots(ingredientId: string) {
  return apiGet<IngredientLotDto[]>(`/ingredients/${ingredientId}/lots`);
}

export function listIngredients(warehouseId?: string | null) {
  const query = warehouseId ? `?warehouse_id=${encodeURIComponent(warehouseId)}` : "";
  return apiGet<IngredientDto[]>(`/ingredients${query}`);
}

export function listIngredientCategories(includeInactive = false) {
  return apiGet<IngredientCategoryDto[]>(
    `/ingredient-categories?include_inactive=${String(includeInactive)}`,
  );
}

export function createIngredientCategory(name: string) {
  return apiPost<IngredientCategoryDto>("/ingredient-categories", { name });
}

export function updateIngredientCategory(
  categoryId: string,
  payload: { name?: string; active?: boolean },
) {
  return apiPatch<IngredientCategoryDto>(
    `/ingredient-categories/${categoryId}`,
    payload,
  );
}

export function deleteIngredientCategory(categoryId: string) {
  return apiDelete<{ id: string; mode: "deleted" | "archived" }>(
    `/ingredient-categories/${categoryId}`,
  );
}

export function createIngredient(payload: IngredientCreatePayload) {
  return apiPost<IngredientDto>("/ingredients", payload);
}

export function updateIngredient(
  ingredientId: string,
  payload: IngredientUpdatePayload,
) {
  return apiPatch<IngredientDto>(`/ingredients/${ingredientId}`, payload);
}

export function upsertIngredientPurchaseConversion(
  ingredientId: string,
  payload: { source_unit_id: string; factor: number; label: string },
) {
  return apiPatch<IngredientDto>(
    `/ingredients/${ingredientId}/purchase-conversions`,
    payload,
  );
}

export function upsertSupplierIngredientPackage(
  ingredientId: string,
  payload: {
    supplier_id?: string | null;
    supplier_name?: string | null;
    purchase_unit_id: string;
    inner_unit_id: string;
    units_per_purchase: number;
    base_quantity_per_inner: number;
    package_label?: string | null;
    supplier_sku?: string | null;
    last_purchase_price?: number | null;
    is_preferred?: boolean;
  },
) {
  return apiPut<IngredientDto>(`/ingredients/${ingredientId}/supplier-packages`, payload);
}

export function deleteIngredient(ingredientId: string) {
  return apiDelete<void>(`/ingredients/${ingredientId}`);
}

export function generateIngredientSku(payload: { name: string; category: string }) {
  return apiPost<{ sku: string }>("/ingredients/sku-preview", payload);
}

export function createStockDocument(payload: StockDocumentCreatePayload) {
  return apiPost<StockDocumentDto>("/inventory/documents", payload);
}

export function postStockDocument(
  documentId: string,
  payload: StockDocumentPostPayload,
) {
  return apiPost<StockDocumentDto>(
    `/inventory/documents/${documentId}/post`,
    payload,
  );
}

export function updateStockDocumentDraft(
  documentId: string,
  payload: {
    partner_name?: string | null;
    reason?: string | null;
    note?: string | null;
    lines: Array<{
      ingredient_id: string;
      quantity: number;
      unit_cost: number;
      note?: string | null;
    }>;
  },
) {
  return apiPatch<StockDocumentDto>(
    `/inventory/documents/${documentId}/draft`,
    payload,
  );
}

export function deleteStockDocumentDraft(documentId: string) {
  return apiDelete<void>(`/inventory/documents/${documentId}`);
}

export function reopenStockDocumentDraft(documentId: string) {
  return apiPost<StockDocumentDto>(
    `/inventory/documents/${documentId}/reopen-draft`,
    {},
  );
}

export function reverseStockDocument(
  documentId: string,
  payload: StockDocumentReversePayload,
) {
  return apiPost<StockDocumentDto>(
    `/inventory/documents/${documentId}/reverse`,
    payload,
  );
}

export function listStockCounts(warehouseId?: string | null) {
  const query = warehouseId ? `?warehouse_id=${encodeURIComponent(warehouseId)}` : "";
  return apiGet<StockCountSessionDto[]>(`/inventory/stock-counts${query}`);
}

export function createStockCountSession(
  payload: StockCountSessionCreatePayload,
) {
  return apiPost<StockCountSessionDto>("/inventory/stock-counts", payload);
}

export function updateStockCountLine(
  sessionId: string,
  lineId: string,
  payload: StockCountLineUpdatePayload,
) {
  return apiPatch<StockCountSessionDto>(
    `/inventory/stock-counts/${sessionId}/lines/${lineId}`,
    payload,
  );
}

export function postStockCountSession(
  sessionId: string,
  payload: StockCountPostPayload,
) {
  return apiPost<StockCountSessionDto>(
    `/inventory/stock-counts/${sessionId}/post`,
    payload,
  );
}

export function deleteStockCountSession(sessionId: string) {
  return apiDelete<void>(`/inventory/stock-counts/${sessionId}`);
}

export function listSuppliers() {
  return apiGet<SupplierDto[]>("/suppliers");
}

export function createSupplier(payload: SupplierCreatePayload) {
  return apiPost<SupplierDto>("/suppliers", payload);
}

export function listPurchaseOrders() {
  return apiGet<PurchaseOrderDto[]>("/purchase-orders");
}

export function createPurchaseOrder(payload: PurchaseOrderCreatePayload) {
  return apiPost<PurchaseOrderDto>("/purchase-orders", payload);
}

export function sendPurchaseOrderLink(
  orderId: string,
  payload: PurchaseOrderSendPayload,
) {
  return apiPost<PurchaseOrderDto>(
    `/purchase-orders/${orderId}/send-link`,
    payload,
  );
}

export function getPublicPurchaseOrder(token: string) {
  return apiGet<PurchaseOrderDto>(`/purchase-orders/public/${token}`);
}

export function confirmPublicPurchaseOrder(
  token: string,
  payload: PurchaseOrderSupplierConfirmPayload,
) {
  return apiPost<PurchaseOrderDto>(
    `/purchase-orders/public/${token}/confirm`,
    payload,
  );
}

export function receivePurchaseOrder(
  orderId: string,
  payload: PurchaseOrderReceivePayload,
) {
  return apiPost<PurchaseOrderDto>(
    `/purchase-orders/${orderId}/receive`,
    payload,
  );
}

export function listWarehouses() {
  return apiGet<WarehouseDto[]>("/inventory/warehouses");
}

export function createWarehouse(payload: WarehouseCreatePayload) {
  return apiPost<WarehouseDto>("/inventory/warehouses", payload);
}

export function updateWarehouse(
  warehouseId: string,
  payload: WarehouseUpdatePayload,
) {
  return apiPatch<WarehouseDto>(`/inventory/warehouses/${warehouseId}`, payload);
}

export function deleteWarehouse(warehouseId: string) {
  return apiDelete<{ id: string; archived: boolean }>(
    `/inventory/warehouses/${warehouseId}`,
  );
}

export function listUnits() {
  return apiGet<UnitDto[]>("/units");
}

export function listWasteRecords(warehouseId?: string | null) {
  const query = warehouseId ? `?warehouse_id=${encodeURIComponent(warehouseId)}` : "";
  return apiGet<WasteRecordDto[]>(`/waste-records${query}`);
}

export function createWasteRecord(payload: WasteRecordCreatePayload) {
  return apiPost<WasteRecordDto>("/waste-records", payload);
}
