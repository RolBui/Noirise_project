export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  roleLabel: string;
  permissions?: string[];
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

export interface PosDiningTable {
  id: string;
  code: string;
  name: string;
  capacity: number;
  status: "available" | "occupied" | "reserved" | "dirty" | "disabled";
  area_id: string;
  area_name: string;
  table_type: "permanent" | "temporary";
  service_active: boolean;
  session: PosTableSession | null;
  active_ticket_count: number;
  current_total: number;
}

export interface PosTableSession {
  id: string;
  covers: number;
  guest_name: string | null;
  guest_phone: string | null;
  server_name: string | null;
  note: string | null;
  opened_at: string;
}

export interface PosDiningArea {
  id: string;
  name: string;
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

const ACCESS_TOKEN_KEY = "kitchenflow-pos-access-token";
const USER_KEY = "kitchenflow-pos-user";

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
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
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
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
  localStorage.setItem(ACCESS_TOKEN_KEY, result.accessToken);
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

export function createTemporaryTable(payload: {
  area_id: string;
  name: string;
  capacity: number;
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
  tax_amt: number;
  total_amt: number;
  payment_method: "cash" | "qr" | "card" | null;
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

export function listPosOrders(status?: string, q?: string) {
  const params = new URLSearchParams();
  if (status && status !== "all") params.append("status", status);
  if (q && q.trim()) params.append("q", q.trim());
  const queryString = params.toString();
  return request<PosOrderBackendDto[]>(
    `/kitchen/pos/orders${queryString ? `?${queryString}` : ""}`,
  );
}

export function createPosOrder(payload: {
  table_id?: string;
  table_name: string;
  order_type: "dine_in" | "takeaway";
  subtotal: number;
  discount_amt?: number;
  discount_code?: string;
  tax_amt: number;
  total_amt: number;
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
    discount_amt?: number;
    discount_code?: string;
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
import { API_BASE_URL, resolveMediaUrl } from "@/src/shared/api/config";

export { API_BASE_URL, resolveMediaUrl } from "@/src/shared/api/config";

