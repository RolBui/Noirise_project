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

export interface KitchenStation {
  id: string;
  code: string;
  name: string;
  station_type: "production" | "beverage" | "expo" | "prep";
  display_order: number;
  active: boolean;
}

export interface KitchenTicketItem {
  id: string;
  menu_item_id: string | null;
  item_name: string;
  quantity: number;
  course: string;
  priority: "normal" | "urgent";
  note: string | null;
  station_id: string;
  station_code: string;
  station_name: string;
  created_at: string;
  updated_at: string;
}

export interface KitchenTicket {
  id: string;
  ticket_no: string;
  source_order_id: string | null;
  table_name: string;
  order_type: "dine_in" | "takeaway" | "delivery";
  priority: "normal" | "urgent";
  note: string | null;
  created_by: string | null;
  print_status: "pending" | "printed";
  print_count: number;
  printed_at: string | null;
  last_printed_by: string | null;
  opened_at: string;
  updated_at: string;
  elapsed_minutes: number;
  items: KitchenTicketItem[];
}

export interface KitchenBootstrap {
  stations: KitchenStation[];
  tickets: KitchenTicket[];
  role: string;
  branch_id: string;
}

interface LoginResponse {
  user: AuthUser;
  accessToken: string;
}

const ACCESS_TOKEN_KEY = "noirise-access-token";
const USER_KEY = "kitchenflow-kds-user";

export function getAccessToken() {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("noirise:auth-unauthorized"));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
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

export function getKitchenBootstrap() {
  return request<KitchenBootstrap>("/kitchen/bootstrap");
}

export function markKitchenTicketPrinted(ticketId: string) {
  return request<KitchenTicket>(`/kitchen/tickets/${ticketId}/print`, {
    method: "POST",
  });
}

export function markKitchenTicketUnprinted(ticketId: string) {
  return request<KitchenTicket>(`/kitchen/tickets/${ticketId}/unprint`, {
    method: "POST",
  });
}

export function createKitchenStation(payload: {
  name: string;
  code: string;
  station_type: KitchenStation["station_type"];
}) {
  return request<KitchenStation>("/kitchen/stations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createKitchenTicket(payload: {
  source_order_id?: string;
  table_name: string;
  order_type: "dine_in" | "takeaway" | "delivery";
  priority: "normal" | "urgent";
  note?: string;
  items: Array<{
    item_name: string;
    station_id: string;
    quantity: number;
    note?: string;
  }>;
}) {
  return request<KitchenTicket>("/kitchen/tickets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
import { API_BASE_URL } from "@/src/shared/api/config";

export { API_BASE_URL } from "@/src/shared/api/config";

