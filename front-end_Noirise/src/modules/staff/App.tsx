"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionButton, Field, Modal, TextInput } from "@kitchenflow/ui";
import {
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  LayoutGrid,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../../lib/auth";
import { accessibleWorkspaces } from "../../lib/workspaces";
import {
  createKitchenTickets,
  createPosOrder,
  getPosBootstrap,
  markTableCleaned,
  openPosTable,
  requestSessionPayment,
  type PosDiningArea,
  type PosDiningTable,
  type PosMenuCategory,
  type PosMenuItem,
} from "../pos/api";

type StaffTab = "tables" | "order" | "shift";

interface CartLine {
  item: PosMenuItem;
  qty: number;
  note: string;
}

const initialChecklist = [
  { id: "C01", label: "Kiểm tra đồng phục và vệ sinh cá nhân", done: true },
  { id: "C02", label: "Set up khu vực bàn phục vụ trước ca", done: true },
  { id: "C03", label: "Xác nhận món hết hàng với bếp", done: false },
  { id: "C04", label: "Kiểm tra thiết bị gọi món & pin", done: false },
];

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function tableStatusMeta(status: PosDiningTable["status"]) {
  switch (status) {
    case "available":
      return {
        label: "Trống",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        cardClass: "border-outline-variant bg-surface-container-lowest hover:border-primary",
      };
    case "occupied":
      return {
        label: "Đang phục vụ",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
        cardClass: "border-primary/40 bg-indigo-50/40 hover:border-primary",
      };
    case "payment_pending":
      return {
        label: "Chờ thanh toán",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        cardClass: "border-amber-300 bg-amber-50/50",
      };
    case "paid":
      return {
        label: "Đã thanh toán",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        cardClass: "border-emerald-300 bg-emerald-50/40",
      };
    case "cleaning":
      return {
        label: "Chờ dọn",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        cardClass: "border-rose-300 bg-rose-50/40",
      };
    case "reserved":
      return {
        label: "Đã đặt",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
        cardClass: "border-sky-300 bg-sky-50/40",
      };
    default:
      return {
        label: "Tạm khóa",
        badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
        cardClass: "border-outline-variant bg-surface-container-low opacity-70",
      };
  }
}

function courseForCategory(category: string): string {
  const normalized = category.toLocaleLowerCase("vi-VN");
  if (normalized.includes("uống") || normalized.includes("trà") || normalized.includes("nước")) {
    return "Đồ uống";
  }
  if (normalized.includes("tráng miệng")) {
    return "Tráng miệng";
  }
  return "Món chính";
}

export default function App() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const multiWorkspace = accessibleWorkspaces(user).length > 1;

  const [tab, setTab] = useState<StaffTab>("tables");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [areas, setAreas] = useState<PosDiningArea[]>([]);
  const [tables, setTables] = useState<PosDiningTable[]>([]);
  const [menuItems, setMenuItems] = useState<PosMenuItem[]>([]);
  const [categories, setCategories] = useState<PosMenuCategory[]>([]);

  const [areaFilter, setAreaFilter] = useState<string>("all");
  const [activeTable, setActiveTable] = useState<PosDiningTable | null>(null);
  const [openTableModal, setOpenTableModal] = useState<PosDiningTable | null>(null);
  const [guestCountInput, setGuestCountInput] = useState("2");
  const [guestNameInput, setGuestNameInput] = useState("");
  const [guestNoteInput, setGuestNoteInput] = useState("");
  const [tableActionPending, setTableActionPending] = useState(false);

  const [orderTableId, setOrderTableId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [menuQuery, setMenuQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderNote, setOrderNote] = useState("");
  const [sendingOrder, setSendingOrder] = useState(false);

  const [checklist, setChecklist] = useState(initialChecklist);

  const loadBootstrap = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await getPosBootstrap();
      setAreas(data.areas);
      setTables(data.tables);
      setMenuItems(data.menu_items);
      setCategories(data.menu_categories);
    } catch (err) {
      if (!silent) {
        toast.error(err instanceof Error ? err.message : "Không tải được dữ liệu bàn.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap(false);
    const timer = window.setInterval(() => {
      void loadBootstrap(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadBootstrap]);

  const filteredTables = useMemo(() => {
    return tables.filter((table) => areaFilter === "all" || table.area_id === areaFilter);
  }, [tables, areaFilter]);

  const occupiedTables = useMemo(
    () => tables.filter((t) => t.status === "occupied"),
    [tables],
  );

  const selectedOrderTable = useMemo(
    () => tables.find((t) => t.id === orderTableId) ?? occupiedTables[0] ?? null,
    [tables, orderTableId, occupiedTables],
  );

  const filteredMenu = useMemo(() => {
    const q = menuQuery.trim().toLocaleLowerCase("vi-VN");
    return menuItems.filter((item) => {
      const matchesCat = categoryFilter === "all" || item.category === categoryFilter;
      const matchesQuery =
        !q ||
        item.name.toLocaleLowerCase("vi-VN").includes(q) ||
        item.category.toLocaleLowerCase("vi-VN").includes(q);
      return matchesCat && matchesQuery;
    });
  }, [menuItems, categoryFilter, menuQuery]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.item.selling_price * line.qty, 0),
    [cart],
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.qty, 0),
    [cart],
  );

  const handleOpenTableSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!openTableModal) return;
    setTableActionPending(true);
    try {
      const updated = await openPosTable(openTableModal.id, {
        guest_count: Math.max(1, Number(guestCountInput) || 1),
        guest_name: guestNameInput.trim() || undefined,
        server_name: user?.fullName || undefined,
        note: guestNoteInput.trim() || undefined,
      });
      toast.success(`Đã mở ${updated.name}.`);
      setOpenTableModal(null);
      setGuestCountInput("2");
      setGuestNameInput("");
      setGuestNoteInput("");
      await loadBootstrap(true);
      setOrderTableId(updated.id);
      setTab("order");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể mở bàn.");
    } finally {
      setTableActionPending(false);
    }
  };

  const handleRequestPayment = async (table: PosDiningTable) => {
    if (!table.session) return;
    setTableActionPending(true);
    try {
      await requestSessionPayment(table.session.id, table.session.version);
      toast.success(`Đã báo thu ngân thanh toán cho ${table.name}.`);
      setActiveTable(null);
      await loadBootstrap(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể báo thanh toán.");
    } finally {
      setTableActionPending(false);
    }
  };

  const handleMarkCleaned = async (table: PosDiningTable) => {
    setTableActionPending(true);
    try {
      await markTableCleaned(table.id);
      toast.success(`${table.name} đã sẵn sàng đón khách.`);
      setActiveTable(null);
      await loadBootstrap(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái bàn.");
    } finally {
      setTableActionPending(false);
    }
  };

  const addToCart = (item: PosMenuItem) => {
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === item.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === item.id ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      return [...prev, { item, qty: 1, note: "" }];
    });
  };

  const updateCartQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.item.id === itemId ? { ...line, qty: line.qty + delta } : line,
        )
        .filter((line) => line.qty > 0),
    );
  };

  const handleSendOrder = async () => {
    if (!selectedOrderTable) {
      toast.error("Vui lòng chọn hoặc mở một bàn đang phục vụ trước khi gọi món.");
      return;
    }
    if (cart.length === 0 || sendingOrder) return;
    setSendingOrder(true);
    try {
      const sourceOrderId = `staff-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`;
      await Promise.all([
        createKitchenTickets({
          source_order_id: sourceOrderId,
          table_id: selectedOrderTable.id,
          table_name: selectedOrderTable.name,
          order_type: "dine_in",
          priority: "normal",
          note: orderNote.trim() || undefined,
          items: cart.map((line) => ({
            menu_item_id: line.item.id,
            item_name: line.item.name,
            quantity: line.qty,
            unit_price: line.item.selling_price,
            course: courseForCategory(line.item.category),
            note: line.note.trim() || undefined,
          })),
        }),
        createPosOrder({
          table_id: selectedOrderTable.id,
          table_name: selectedOrderTable.name,
          order_type: "dine_in",
          status: "serving",
          note: orderNote.trim() || undefined,
          items: cart.map((line) => ({
            menu_item_id: line.item.id,
            item_name: line.item.name,
            quantity: line.qty,
            unit_price: line.item.selling_price,
            note: line.note.trim() || undefined,
          })),
        }),
      ]);
      toast.success(`Đã gửi ${cartCount} món của ${selectedOrderTable.name} xuống bếp!`);
      setCart([]);
      setOrderNote("");
      await loadBootstrap(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gửi món thất bại.");
    } finally {
      setSendingOrder(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  const toggleChecklist = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    );
  };

  const availableCount = tables.filter((t) => t.status === "available").length;
  const occupiedCount = tables.filter((t) => t.status === "occupied").length;
  const pendingPayCount = tables.filter((t) => t.status === "payment_pending").length;
  const cleaningCount = tables.filter((t) => t.status === "cleaning").length;

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-surface-container-low text-on-surface">
      <div className="mx-auto flex w-full max-w-5xl flex-col px-3 pb-24 pt-3 sm:px-6 sm:pt-5">
        {/* Topbar */}
        <header className="mb-4 flex items-center justify-between gap-3 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-4 py-3 shadow-(--shadow-level-1)">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/image/logo_ngang2.png"
              alt="Noirise"
              className="h-7 w-auto object-contain shrink-0"
            />
            <div className="min-w-0 border-l border-outline-variant pl-3">
              <div className="truncate text-sm font-bold text-on-surface">
                {user?.fullName || "Nhân viên phục vụ"}
              </div>
              <div className="truncate text-xs text-outline">
                {user?.roleLabel || "Phục vụ"} {user?.branch ? `· ${user.branch}` : ""}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadBootstrap(true)}
              disabled={refreshing}
              title="Làm mới dữ liệu"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
            {multiWorkspace && (
              <Link
                href="/workspace"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
              >
                <LayoutGrid className="h-4 w-4" />
                <span className="hidden sm:inline">Khu vực</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Đăng xuất"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        {/* TAB 1: TABLES */}
        {tab === "tables" && (
          <section className="space-y-3">
            {/* Quick stats (compact 2x2 on mobile, 4-col on tablet/desktop) */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              <div className="flex items-center justify-between rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-2">
                <span className="text-xs font-semibold text-outline">Bàn trống</span>
                <span className="text-base font-bold text-emerald-600">{availableCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-2">
                <span className="text-xs font-semibold text-outline">Đang phục vụ</span>
                <span className="text-base font-bold text-primary">{occupiedCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-2">
                <span className="text-xs font-semibold text-outline">Chờ thu ngân</span>
                <span className="text-base font-bold text-amber-600">{pendingPayCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-[6px] border border-outline-variant bg-surface-container-lowest px-3 py-2">
                <span className="text-xs font-semibold text-outline">Cần dọn</span>
                <span className="text-base font-bold text-rose-600">{cleaningCount}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAreaFilter("all")}
                className={`rounded-[6px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  areaFilter === "all"
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
                }`}
              >
                Tất cả khu vực ({tables.length})
              </button>
              {areas.map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => setAreaFilter(area.id)}
                  className={`rounded-[6px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    areaFilter === area.id
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
                  }`}
                >
                  {area.name}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="rounded-[6px] border border-outline-variant bg-surface-container-lowest p-8 text-center text-sm text-outline">
                Đang tải danh sách bàn...
              </div>
            ) : filteredTables.length === 0 ? (
              <div className="rounded-[6px] border border-outline-variant bg-surface-container-lowest p-8 text-center text-sm text-outline">
                Chưa có bàn nào trong khu vực này.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-3">
                {filteredTables.map((table) => {
                  const meta = tableStatusMeta(table.status);
                  return (
                    <button
                      key={table.id}
                      type="button"
                      onClick={() => {
                        if (table.status === "available") {
                          setOpenTableModal(table);
                        } else {
                          setActiveTable(table);
                        }
                      }}
                      className={`flex flex-col justify-between rounded-[6px] border p-3.5 text-left transition-all ${meta.cardClass}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-on-surface">{table.name}</div>
                          <div className="text-[11px] text-outline">{table.area_name}</div>
                        </div>
                        <span
                          className={`inline-flex rounded-[6px] border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-outline-variant/60 pt-2 text-xs">
                        <span className="inline-flex items-center gap-1 text-outline">
                          <Users className="h-3.5 w-3.5" />
                          {table.guest_count}/{table.capacity}
                        </span>
                        <span className="font-bold text-on-surface">
                          {table.current_total > 0 ? formatVnd(table.current_total) : "—"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: ORDERING */}
        {tab === "order" && (
          <section className="space-y-3">
            <div className="flex flex-col gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm">
                <UtensilsCrossed className="h-4 w-4 text-primary" />
                <span className="font-semibold text-outline">Đang gọi món cho:</span>
                {occupiedTables.length > 0 ? (
                  <select
                    value={selectedOrderTable?.id || ""}
                    onChange={(e) => setOrderTableId(e.target.value)}
                    className="rounded-[6px] border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-sm font-bold text-on-surface"
                  >
                    {occupiedTables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.guest_count} khách)
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="font-semibold text-amber-600">
                    Chưa có bàn đang phục vụ — hãy mở bàn ở tab Bàn trước
                  </span>
                )}
              </div>
              {selectedOrderTable && (
                <div className="text-xs font-semibold text-outline">
                  Tạm tính bàn: <strong className="text-on-surface">{formatVnd(selectedOrderTable.current_total)}</strong>
                </div>
              )}
            </div>

            {/* Search & Categories */}
            <div className="space-y-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
                <input
                  type="text"
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder="Tìm món ăn, đồ uống..."
                  className="h-9 w-full rounded-[6px] border border-outline-variant bg-surface-container-low pl-9 pr-3 text-sm outline-none focus:border-primary"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className={`rounded-[6px] border px-2.5 py-1 text-xs font-semibold ${
                    categoryFilter === "all"
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline-variant bg-surface-container-lowest text-on-surface"
                  }`}
                >
                  Tất cả
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.name)}
                    className={`rounded-[6px] border px-2.5 py-1 text-xs font-semibold ${
                      categoryFilter === cat.name
                        ? "border-primary bg-primary text-on-primary"
                        : "border-outline-variant bg-surface-container-lowest text-on-surface"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Menu grid */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filteredMenu.map((item) => {
                const inCart = cart.find((line) => line.item.id === item.id);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-on-surface">{item.name}</div>
                      <div className="text-xs text-outline">
                        {item.category} · <strong className="text-primary">{formatVnd(item.selling_price)}</strong>
                      </div>
                    </div>
                    {inCart ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, -1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-outline-variant hover:bg-surface-container-low"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[20px] text-center text-sm font-bold">{inCart.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-outline-variant hover:bg-surface-container-low"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <ActionButton
                        type="button"
                        variant="primary"
                        onClick={() => addToCart(item)}
                      >
                        <Plus className="h-4 w-4" />
                        Thêm
                      </ActionButton>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Cart summary panel */}
            {cart.length > 0 && (
              <div className="rounded-[6px] border border-primary/40 bg-surface-container-lowest p-3.5 shadow-(--shadow-level-2) space-y-3">
                <div className="flex items-center justify-between text-sm font-bold">
                  <span>Món chuẩn bị gửi bếp ({cartCount} món)</span>
                  <span className="text-primary">{formatVnd(cartTotal)}</span>
                </div>
                <TextInput
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Ghi chú cho bếp (VD: ít cay, ra món nước trước...)"
                />
                <div className="flex items-center justify-end gap-2">
                  <ActionButton type="button" onClick={() => setCart([])}>
                    Xóa nháp
                  </ActionButton>
                  <ActionButton
                    type="button"
                    variant="primary"
                    disabled={sendingOrder || !selectedOrderTable}
                    onClick={() => void handleSendOrder()}
                  >
                    <Send className="h-4 w-4" />
                    {sendingOrder ? "Đang gửi..." : "Gửi bếp ngay"}
                  </ActionButton>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 3: SHIFT CHECKLIST */}
        {tab === "shift" && (
          <section className="rounded-[6px] border border-outline-variant bg-surface-container-lowest p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-on-surface">Checklist ca phục vụ</h2>
              <span className="rounded-[6px] bg-surface-container-low px-2 py-0.5 text-xs font-semibold text-primary">
                {checklist.filter((c) => c.done).length}/{checklist.length} hoàn thành
              </span>
            </div>
            <div className="divide-y divide-outline-variant rounded-[6px] border border-outline-variant">
              {checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleChecklist(item.id)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-container-low"
                >
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      item.done ? "text-emerald-600" : "text-outline"
                    }`}
                  />
                  <span className={item.done ? "line-through text-outline" : "font-medium text-on-surface"}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Bottom Mobile/Tablet Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-outline-variant bg-surface-container-lowest/95 backdrop-blur">
        <div className="mx-auto grid max-w-5xl grid-cols-3 gap-1 px-3 py-2">
          <button
            type="button"
            onClick={() => setTab("tables")}
            className={`flex items-center justify-center gap-2 rounded-[6px] py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === "tables"
                ? "bg-primary text-on-primary"
                : "text-outline hover:bg-surface-container-low"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Bàn ({tables.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("order")}
            className={`flex items-center justify-center gap-2 rounded-[6px] py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === "order"
                ? "bg-primary text-on-primary"
                : "text-outline hover:bg-surface-container-low"
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>Gọi món {cartCount > 0 ? `(${cartCount})` : ""}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("shift")}
            className={`flex items-center justify-center gap-2 rounded-[6px] py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === "shift"
                ? "bg-primary text-on-primary"
                : "text-outline hover:bg-surface-container-low"
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Ca làm</span>
          </button>
        </div>
      </nav>

      {/* Modal: Open Available Table */}
      <Modal
        open={Boolean(openTableModal)}
        title={`Mở bàn ${openTableModal?.name ?? ""}`}
        onClose={() => setOpenTableModal(null)}
        closeDisabled={tableActionPending}
        size="sm"
        footer={
          <>
            <ActionButton
              type="button"
              disabled={tableActionPending}
              onClick={() => setOpenTableModal(null)}
            >
              Hủy
            </ActionButton>
            <ActionButton
              type="submit"
              form="staff-open-table-form"
              variant="primary"
              disabled={tableActionPending}
            >
              {tableActionPending ? "Đang mở..." : "Mở bàn & gọi món"}
            </ActionButton>
          </>
        }
      >
        <form id="staff-open-table-form" onSubmit={handleOpenTableSubmit} className="space-y-3">
          <Field label="Số khách">
            <TextInput
              type="number"
              min="1"
              max={openTableModal?.capacity || 20}
              value={guestCountInput}
              onChange={(e) => setGuestCountInput(e.target.value)}
              required
            />
          </Field>
          <Field label="Tên khách (tùy chọn)">
            <TextInput
              value={guestNameInput}
              onChange={(e) => setGuestNameInput(e.target.value)}
              placeholder="VD: Anh Minh"
            />
          </Field>
          <Field label="Ghi chú">
            <TextInput
              value={guestNoteInput}
              onChange={(e) => setGuestNoteInput(e.target.value)}
              placeholder="VD: Khách đặt trước, cần ghế trẻ em"
            />
          </Field>
        </form>
      </Modal>

      {/* Modal: Active Table Actions */}
      <Modal
        open={Boolean(activeTable)}
        title={`${activeTable?.name ?? ""} · ${activeTable ? tableStatusMeta(activeTable.status).label : ""}`}
        onClose={() => setActiveTable(null)}
        closeDisabled={tableActionPending}
        size="sm"
        footer={
          <ActionButton type="button" onClick={() => setActiveTable(null)}>
            Đóng
          </ActionButton>
        }
      >
        {activeTable && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-[6px] border border-outline-variant bg-surface-container-low p-3 text-xs">
              <div>
                <span className="text-outline">Khu vực: </span>
                <strong className="text-on-surface">{activeTable.area_name}</strong>
              </div>
              <div>
                <span className="text-outline">Khách: </span>
                <strong className="text-on-surface">
                  {activeTable.guest_count}/{activeTable.capacity}
                </strong>
              </div>
              <div>
                <span className="text-outline">Tạm tính: </span>
                <strong className="text-primary">{formatVnd(activeTable.current_total)}</strong>
              </div>
              <div>
                <span className="text-outline">Phiếu bếp: </span>
                <strong className="text-on-surface">{activeTable.active_ticket_count} phiếu</strong>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {activeTable.status === "occupied" && (
                <>
                  <ActionButton
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setOrderTableId(activeTable.id);
                      setActiveTable(null);
                      setTab("order");
                    }}
                  >
                    <UtensilsCrossed className="h-4 w-4" />
                    Gọi thêm món cho bàn này
                  </ActionButton>
                  <ActionButton
                    type="button"
                    disabled={tableActionPending || !activeTable.session}
                    onClick={() => void handleRequestPayment(activeTable)}
                  >
                    <CreditCard className="h-4 w-4" />
                    Báo thu ngân thanh toán
                  </ActionButton>
                </>
              )}

              {activeTable.status === "cleaning" && (
                <ActionButton
                  type="button"
                  variant="primary"
                  disabled={tableActionPending}
                  onClick={() => void handleMarkCleaned(activeTable)}
                >
                  <Sparkles className="h-4 w-4" />
                  Đã dọn bàn xong
                </ActionButton>
              )}

              {activeTable.status === "payment_pending" && (
                <p className="rounded-[6px] bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  Bàn đang chờ thu ngân tại quầy POS xử lý thanh toán.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
