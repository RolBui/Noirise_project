export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  roleLabel: string;
  permissions?: string[];
  workspaces?: string[];
  branchId?: string;
  branch?: string;
}

export interface PosMenuItem {
  id: string;
  name: string;
  category_id: string | null;
  category: string;
  selling_price: number;
  image_url: string | null;
  station_id: string | null;
  station_name: string | null;
  prep_time_minutes: number;
}

export interface PosMenuCategory {
  id: string;
  name: string;
  display_order: number;
}

export type PosTableStatus =
  | "available"
  | "occupied"
  | "payment_pending"
  | "paid"
  | "cleaning"
  | "reserved"
  | "disabled";

export type PosTableShape = "rectangle" | "circle";

export interface PosTableLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  shape: PosTableShape;
}

export interface PosFloorPlan {
  id: string;
  area_id: string;
  name: string;
  version: number;
  canvas_width: number;
  canvas_height: number;
  entrance_x: number | null;
  entrance_y: number | null;
  entrance_rotation: number;
  updated_at?: string | null;
}

export interface PosTableSession {
  id: string;
  status: string;
  covers: number;
  guest_name: string | null;
  guest_phone: string | null;
  server_name: string | null;
  note: string | null;
  version: number;
  opened_at: string;
}

export interface PosDiningTable {
  id: string;
  code: string;
  name: string;
  capacity: number;
  shape: PosTableShape;
  status: PosTableStatus;
  area_id: string;
  area_name: string;
  table_type: "permanent" | "temporary";
  service_active: boolean;
  cleaning_required: boolean;
  guest_count: number;
  available_seats: number;
  layout: PosTableLayout;
  session: PosTableSession | null;
  active_ticket_count: number;
  current_total: number;
}

export interface PosDiningArea {
  id: string;
  name: string;
  code?: string;
  display_order?: number;
  floor_plan?: PosFloorPlan | null;
}

export interface PosTableEvent {
  id: string;
  session_id: string | null;
  table_id: string | null;
  event_type: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  performed_by: string;
  created_at: string;
}

export interface PosBootstrap {
  branch_id: string;
  role: string;
  can_manage_shift_tables: boolean;
  areas: PosDiningArea[];
  tables: PosDiningTable[];
  menu_categories: PosMenuCategory[];
  menu_items: PosMenuItem[];
}

export interface KitchenTicket {
  id: string;
  ticket_no: string;
  source_order_id: string | null;
  table_name: string;
}

interface LoginResponse {
  user: AuthUser;
  accessToken: string;
}

const ACCESS_TOKEN_KEY = "noirise-access-token";
const USER_KEY = "kitchenflow-pos-user";

export function getAccessToken() {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    clearSession();
    return null;
  }
}

function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("noirise:auth-unauthorized"));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new Error("Không thể kết nối backend Noirise.");
  }

  if (response.status === 401) clearSession();
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { detail?: string }
      | null;
    throw new Error(body?.detail || `Yêu cầu thất bại (${response.status}).`);
  }
  return (await response.json()) as T;
}

export async function login(email: string, password: string) {
  const result = await request<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  sessionStorage.setItem(ACCESS_TOKEN_KEY, result.accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result.user;
}

export async function me() {
  const result = await request<LoginResponse>("/auth/me");
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result;
}

export async function logout() {
  try {
    await request<{ message: string }>("/auth/logout", { method: "POST" });
  } finally {
    clearSession();
  }
}

export function getPosBootstrap() {
  return request<PosBootstrap>("/kitchen/pos/bootstrap");
}

export function createPosArea(payload: {
  name: string;
  code?: string;
  display_order?: number;
}) {
  return request<PosDiningArea>("/kitchen/pos/areas", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createTemporaryTable(payload: {
  area_id: string;
  name: string;
  capacity: number;
  shape?: PosTableShape;
  table_type: PosDiningTable["table_type"];
}) {
  return request<PosDiningTable>("/kitchen/pos/tables/temporary", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePosTable(tableId: string, payload: {
  area_id: string;
  name: string;
  capacity: number;
  shape?: PosTableShape;
  table_type: PosDiningTable["table_type"];
}) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deletePosTable(tableId: string) {
  return request<{ id: string; deleted: boolean; archived: boolean }>(
    `/kitchen/pos/tables/${tableId}`,
    { method: "DELETE" },
  );
}

export function updateTableShift(tableId: string, payload: {
  capacity?: number;
  status?: PosDiningTable["status"];
  service_active?: boolean;
}) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/shift`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function saveTableSession(tableId: string, payload: {
  covers: number;
  guest_name?: string;
  guest_phone?: string;
  server_name?: string;
  note?: string;
}) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/session`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function closeTableSession(tableId: string) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/session/close`, {
    method: "POST",
  });
}

export function openPosTable(
  tableId: string,
  payload: {
    guest_count: number;
    guest_name?: string;
    guest_phone?: string;
    server_name?: string;
    note?: string;
    idempotency_key?: string;
  },
) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/open`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function reservePosTable(
  tableId: string,
  payload: {
    guest_count: number;
    guest_name?: string;
    guest_phone?: string;
    server_name?: string;
    note?: string;
  },
) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/reserve`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function checkinPosTable(tableId: string) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/checkin`, {
    method: "POST",
  });
}

export function updateSessionGuests(
  sessionId: string,
  payload: {
    delta?: number;
    guest_count?: number;
    reason?: string;
    version?: number;
  },
) {
  return request<PosDiningTable>(`/kitchen/pos/sessions/${sessionId}/guests`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function transferTableSession(
  sessionId: string,
  payload: {
    target_table_id: string;
    version?: number;
  },
) {
  return request<{
    source_table: PosDiningTable;
    target_table: PosDiningTable;
  }>(`/kitchen/pos/sessions/${sessionId}/transfer`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function requestSessionPayment(sessionId: string, version?: number) {
  return request<PosDiningTable>(
    `/kitchen/pos/sessions/${sessionId}/request-payment`,
    {
      method: "POST",
      body: JSON.stringify(version !== undefined ? { version } : {}),
    },
  );
}

export function resumeSessionOrdering(sessionId: string, version?: number) {
  return request<PosDiningTable>(`/kitchen/pos/sessions/${sessionId}/resume`, {
    method: "POST",
    body: JSON.stringify(version !== undefined ? { version } : {}),
  });
}

export function checkoutTableSession(sessionId: string, version?: number) {
  return request<PosDiningTable>(`/kitchen/pos/sessions/${sessionId}/checkout`, {
    method: "POST",
    body: JSON.stringify(version !== undefined ? { version } : {}),
  });
}

export function markTableCleaned(tableId: string) {
  return request<PosDiningTable>(`/kitchen/pos/tables/${tableId}/cleaned`, {
    method: "POST",
  });
}

export function getAreaLayout(areaId: string) {
  return request<PosFloorPlan>(`/kitchen/pos/areas/${areaId}/layout`);
}

export function saveAreaLayout(
  areaId: string,
  payload: {
    version?: number;
    canvas_width?: number;
    canvas_height?: number;
    entrance_x?: number | null;
    entrance_y?: number | null;
    entrance_rotation?: number;
    tables: Array<{
      id: string;
      x: number;
      y: number;
      width?: number;
      height?: number;
      rotation?: number;
      shape?: PosTableShape;
    }>;
  },
) {
  return request<{
    floor_plan: PosFloorPlan;
    tables: PosDiningTable[];
  }>(`/kitchen/pos/areas/${areaId}/layout`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function getTableHistory(tableId: string) {
  return request<PosTableEvent[]>(`/kitchen/pos/tables/${tableId}/history`);
}

export function createKitchenTicket(payload: {
  source_order_id: string;
  table_id?: string;
  table_name: string;
  order_type: "dine_in" | "takeaway";
  priority: "normal" | "urgent";
  note?: string;
  items: Array<{
    menu_item_id: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    course: string;
    note?: string;
  }>;
}) {
  return request<KitchenTicket>("/kitchen/tickets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createKitchenTickets(payload: {
  source_order_id: string;
  table_id?: string;
  table_name: string;
  order_type: "dine_in" | "takeaway";
  priority: "normal" | "urgent";
  note?: string;
  items: Array<{
    menu_item_id: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    course: string;
    note?: string;
  }>;
}) {
  return request<{ tickets: KitchenTicket[] }>("/kitchen/tickets/batch", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}


export interface PosOrderBackendDto {
  id: string;
  order_code: string;
  table_id: string | null;
  table_name: string;
  order_type: "dine_in" | "takeaway";
  status: "serving" | "completed" | "cancelled";
  subtotal: number;
  discount_amt: number;
  discount_code: string | null;
  promotion_id: string | null;
  promotion_name: string | null;
  tax_amt: number;
  total_amt: number;
  payment_method: "cash" | "qr" | "card" | null;
  payment_status: "unpaid" | "pending" | "paid" | "expired" | "amount_mismatch";
  cash_received_amount: number | null;
  cash_change_amount: number | null;
  payment_reference: string | null;
  payment_requested_at: string | null;
  cashier_name: string;
  cancel_reason: string | null;
  note: string | null;
  created_at: string;
  completed_at: string | null;
  items: Array<{
    id: string;
    menu_item_id: string | null;
    item_name: string;
    quantity: number;
    unit_price: number;
    note: string | null;
  }>;
}

export interface SepayPaymentDto {
  id: string;
  order_id: string;
  payment_code: string;
  expected_amount: number;
  received_amount: number | null;
  status: "pending" | "paid" | "expired" | "amount_mismatch" | "cancelled";
  qr_url: string;
  bank_name: string;
  account_last_four: string;
  expires_at: string;
  paid_at: string | null;
  order: PosOrderBackendDto | null;
}

export interface PosPromotion {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discount_type: "percentage" | "fixed" | "free_item";
  discount_value: number;
  gift_items: Array<{
    menu_item_id: string;
    menu_item_name: string;
    quantity: number;
  }>;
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
}

export interface PosPromotionQuote {
  promotion: PosPromotion | null;
  subtotal: number;
  discount_amt: number;
  tax_amt: number;
  total_amt: number;
}

export function listPosOrders(status?: string, q?: string) {
  const params = new URLSearchParams();
  if (status && status !== "all") params.append("status", status);
  if (q && q.trim()) params.append("q", q.trim());
  const queryString = params.toString();
  return request<PosOrderBackendDto[]>(
    `/kitchen/pos/orders${queryString ? `?${queryString}` : ""}`,
  );
}

export function listActivePosPromotions() {
  return request<PosPromotion[]>("/promotions/pos/active");
}

export function quotePosPromotion(payload: {
  code?: string;
  order_type: "dine_in" | "takeaway";
  items: Array<{
    menu_item_id?: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    note?: string;
  }>;
}) {
  return request<PosPromotionQuote>("/promotions/pos/quote", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createPosOrder(payload: {
  table_id?: string;
  table_name: string;
  order_type: "dine_in" | "takeaway";
  discount_code?: string;
  payment_method?: "cash" | "qr" | "card";
  note?: string;
  status?: "serving" | "completed" | "cancelled";
  items: Array<{
    menu_item_id?: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    note?: string;
  }>;
}) {
  return request<PosOrderBackendDto>("/kitchen/pos/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function payPosOrder(
  orderId: string,
  payload: {
    payment_method: "cash" | "qr" | "card";
    cash_received_amount?: number;
    card_reference?: string;
  },
) {
  return request<PosOrderBackendDto>(`/kitchen/pos/orders/${orderId}/pay`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function cancelPosOrder(orderId: string, cancelReason: string) {
  return request<PosOrderBackendDto>(`/kitchen/pos/orders/${orderId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ cancel_reason: cancelReason }),
  });
}

export function getActiveOrderByTable(tableId: string) {
  return request<PosOrderBackendDto | null>(
    `/kitchen/pos/tables/${tableId}/active-order`,
  );
}

export function startSepayPayment(orderId: string) {
  return request<SepayPaymentDto>(`/payments/sepay/orders/${orderId}`, {
    method: "POST",
  });
}

export function getSepayPayment(orderId: string) {
  return request<SepayPaymentDto>(`/payments/sepay/orders/${orderId}`);
}

export function cancelSepayPayment(orderId: string) {
  return request<SepayPaymentDto>(`/payments/sepay/orders/${orderId}/cancel`, {
    method: "POST",
  });
}
import { API_BASE_URL, resolveMediaUrl } from "@/src/shared/api/config";

export { API_BASE_URL, resolveMediaUrl } from "@/src/shared/api/config";

