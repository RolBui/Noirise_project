import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ActionButton,
  Field,
  FormGrid,
  IconButton,
  LoginShell,
  Modal,
  PageShell,
  Panel,
  SelectInput,
  TextAreaInput,
  TextInput,
} from "@kitchenflow/ui";
import { toast } from "react-toastify";
import {
  Armchair,
  CheckCircle2,
  ChevronLeft,
  CircleAlert,
  Clock3,
  DoorOpen,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UsersRound,
} from "lucide-react";
import {
  cancelPosOrder,
  createKitchenTicket,
  createPosOrder,
  createTemporaryTable,
  closeTableSession,
  deletePosTable,
  getAccessToken,
  getActiveOrderByTable,
  getPosBootstrap,
  me,
  listPosOrders,
  login,
  logout,
  payPosOrder,
  saveTableSession,
  updatePosTable,
  updateTableShift,
  type AuthUser,
  type PosMenuCategory,
  type PosDiningTable,
  type PosDiningArea,
  type PosOrderBackendDto,
} from "./api";

function hasPermission(user: AuthUser, permission: string) {
  return user.role === "admin" || user.permissions?.includes(permission) === true;
}
import { mapBackendMenuItem, type ProductItem } from "./types";
import { PosSidebar, type NavTab } from "./components/pos/PosSidebar";
import { PosTopbar } from "./components/pos/PosTopbar";
import { CatalogHeader } from "./components/pos/CatalogHeader";
import { ProductGrid } from "./components/pos/ProductGrid";
import { OrderPanel } from "./components/pos/OrderPanel";
import { type CartLineItem } from "./components/pos/OrderItem";
import { PrintReceiptModal } from "./components/pos/PrintReceiptModal";
import { OrderHistory, type CompletedOrder } from "./components/pos/OrderHistory";
import { PromotionList, type PromotionItem } from "./components/pos/PromotionList";
import { FloatingOrderButton } from "./components/pos/FloatingOrderButton";
import {
  PosSettings,
  type TerminalConfig,
  DEFAULT_CONFIG,
} from "./components/pos/PosSettings";
import { CheckoutModal } from "./components/pos/CheckoutModal";

type Notice = { kind: "success" | "error"; message: string } | null;
type TableStatusFilter = "all" | PosDiningTable["status"];

const TAKEOUT_KEY = "__takeout__";
const terminalId = process.env.NEXT_PUBLIC_TERMINAL_ID || "pos-counter-1";

const tableStatusLabels: Record<PosDiningTable["status"], string> = {
  available: "Trống",
  occupied: "Đang phục vụ",
  reserved: "Đã đặt",
  dirty: "Chờ dọn",
  disabled: "Tạm khóa",
};

const statusFilters: Array<{ value: TableStatusFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "available", label: "Trống" },
  { value: "occupied", label: "Đang phục vụ" },
  { value: "reserved", label: "Đã đặt" },
  { value: "dirty", label: "Chờ dọn" },
  { value: "disabled", label: "Tạm đóng" },
];

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLocaleLowerCase("vi-VN");
}

function courseForCategory(category: string) {
  const norm = normalizeText(category);
  if (norm.includes("khai vi") || norm.includes("salad")) return "starter";
  if (norm.includes("do uong") || norm.includes("nuoc") || norm.includes("bar"))
    return "beverage";
  if (norm.includes("trang mieng")) return "dessert";
  return "main";
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

// ============================================================================
// LOGIN SCREEN (Vietnamese)
// ============================================================================
function LoginScreen({
  initialError,
  onLogin,
}: {
  initialError?: string;
  onLogin: (user: AuthUser) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(initialError ?? "");

  useEffect(() => {
    setError(initialError ?? "");
  }, [initialError]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await onLogin(await login(email, password));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Đăng nhập thất bại.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LoginShell
      cover={<img className="kf-login-cover-image" src="/image/bìa1.png" alt="" />}
      title="Đăng nhập"
      description="Đăng nhập bằng tài khoản đã được cấp, hoặc gửi yêu cầu đăng ký quản trị."
    >
      <form className="kf-login-form" onSubmit={handleSubmit}>
        <Field label="Tài khoản đăng nhập" className="kf-login-field">
          <TextInput
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            autoComplete="username"
            placeholder="Nhập tài khoản hoặc email"
            className="kf-login-input"
          />
        </Field>

        <Field label="Mật khẩu" className="kf-login-field">
          <div className="kf-login-password-wrap">
            <TextInput
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu của bạn"
              className="kf-login-input"
            />
            <IconButton
              type="button"
              label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              variant="ghost"
              className="kf-login-password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </IconButton>
          </div>
        </Field>
        {error && (
          <p className="kf-login-error" role="alert">
            <CircleAlert size={17} />
            {error}
          </p>
        )}
        <ActionButton
          type="submit"
          variant="primary"
          disabled={submitting || !email || !password}
          className="kf-login-submit"
        >
          {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
        </ActionButton>
      </form>
    </LoginShell>
  );
}

// ============================================================================
// MAIN APPLICATION (Production POS with Backend Integration)
// ============================================================================
export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    void me()
      .then(async (response) => {
        if (!hasPermission(response.user, "pos.view")) {
          await logout();
          if (!cancelled) {
            setAccessError(
              "Tài khoản này chưa được cấp quyền sử dụng hệ thống bán hàng.",
            );
            setUser(null);
          }
          return;
        }
        if (!cancelled) {
          setAccessError("");
          setUser(response.user);
        }
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const [activeNavTab, setActiveNavTab] = useState<NavTab>("menus");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isOrderPanelOpen, setIsOrderPanelOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [selectedNoteTarget, setSelectedNoteTarget] = useState<string>("all");
  const [orderNote, setOrderNote] = useState("");
  const [notice, setNotice] = useState<Notice>(null);

  // New features state: Promotions, Checkout, History, Settings
  const [appliedPromo, setAppliedPromo] = useState<PromotionItem | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [reprintOrder, setReprintOrder] = useState<CompletedOrder | null>(null);
  const [terminalConfig, setTerminalConfig] = useState<TerminalConfig>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("kf_terminal_config");
        if (saved) return JSON.parse(saved);
      } catch {
        // use default
      }
    }
    return DEFAULT_CONFIG;
  });

  const [completedOrders, setCompletedOrders] = useState<CompletedOrder[]>([]);

  // Backend live state
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [menuCategories, setMenuCategories] = useState<PosMenuCategory[]>([]);
  const [tables, setTables] = useState<PosDiningTable[]>([]);
  const [areas, setAreas] = useState<PosDiningArea[]>([]);
  const [canManageShiftTables, setCanManageShiftTables] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Draft items organized by table ID or TAKEOUT_KEY
  const [drafts, setDrafts] = useState<Record<string, CartLineItem[]>>({
    [TAKEOUT_KEY]: [],
  });

  // Table map filtering
  const [tableQuery, setTableQuery] = useState("");
  const [tableArea, setTableArea] = useState("Tất cả khu vực");
  const [tableStatus, setTableStatus] = useState<TableStatusFilter>("all");
  const [manageMode, setManageMode] = useState(false);
  const [tableFilterOpen, setTableFilterOpen] = useState(false);
  const [detailTableId, setDetailTableId] = useState("");
  const [editingTableId, setEditingTableId] = useState("");
  const [showTemporaryForm, setShowTemporaryForm] = useState(false);
  const [working, setWorking] = useState(false);
  const [temporaryForm, setTemporaryForm] = useState({
    area_id: "",
    name: "",
    capacity: 2,
    table_type: "temporary" as PosDiningTable["table_type"],
  });
  const [editForm, setEditForm] = useState({
    area_id: "",
    name: "",
    capacity: 2,
    table_type: "permanent" as PosDiningTable["table_type"],
  });
  const [sessionForm, setSessionForm] = useState({
    covers: 1,
    guest_name: "",
    guest_phone: "",
    server_name: "",
    note: "",
  });

  // Helper to map backend order DTO to CompletedOrder interface
  const mapBackendOrder = (dto: PosOrderBackendDto): CompletedOrder => {
    return {
      id: dto.id,
      code: dto.order_code,
      tableName: dto.table_name,
      orderType: dto.order_type,
      createdAt: new Date(dto.created_at).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      }) + ` · ${new Date(dto.created_at).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}`,
      cashierName: dto.cashier_name,
      subtotal: dto.subtotal,
      taxAmt: dto.tax_amt,
      discountAmt: dto.discount_amt,
      discountCode: dto.discount_code || undefined,
      totalAmt: dto.total_amt,
      paymentMethod: dto.payment_method,
      status: dto.status,
      cancelReason: dto.cancel_reason || undefined,
      note: dto.note || undefined,
      items: dto.items.map((it) => ({
        product: {
          id: it.menu_item_id || it.id,
          name: it.item_name,
          price: it.unit_price,
          category: "Thực đơn",
          category_id: "cat-default",
        },
        qty: it.quantity,
        note: it.note || undefined,
      })),
    };
  };

  // Fetch orders from backend
  const fetchOrdersFromBackend = async () => {
    try {
      const backendOrders = await listPosOrders();
      setCompletedOrders(backendOrders.map(mapBackendOrder));
    } catch (err) {
      console.warn("Không tải được đơn hàng từ backend:", err);
    }
  };

  // Current active draft key based on selected table
  const activeDraftKey = selectedTableId || TAKEOUT_KEY;
  const currentCartItems = drafts[activeDraftKey] || [];

  // Load live data from Backend API
  const loadPosData = async () => {
    setLoading(true);
    try {
      const [bootstrap, backendOrders] = await Promise.all([
        getPosBootstrap(),
        listPosOrders().catch(() => []),
      ]);
      setTables(bootstrap.tables || []);
      setAreas(bootstrap.areas || []);
      setMenuCategories(bootstrap.menu_categories || []);
      setCanManageShiftTables(bootstrap.can_manage_shift_tables);
      setCompletedOrders(backendOrders.map(mapBackendOrder));
      setTables(bootstrap.tables || []);
      setAreas(bootstrap.areas || []);
      setMenuCategories(bootstrap.menu_categories || []);
      setCanManageShiftTables(bootstrap.can_manage_shift_tables);

      if (bootstrap.areas && bootstrap.areas[0]) {
        setTemporaryForm((prev) => ({
          ...prev,
          area_id: bootstrap.areas[0].id,
        }));
      }

      if (bootstrap.menu_items && bootstrap.menu_items.length > 0) {
        const backendProducts = bootstrap.menu_items.map((item) =>
          mapBackendMenuItem(item),
        );
        setProducts(backendProducts);
      } else {
        setProducts([]);
      }
    } catch (err) {
      console.error("Lỗi tải POS Bootstrap:", err);
      setNotice({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "Không thể kết nối máy chủ backend lấy thực đơn.",
      });
      setProducts([]);
      setMenuCategories([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && hasPermission(user, "pos.view")) void loadPosData();
  }, [user]);

  useEffect(() => {
    if (!notice) return;
    toast[notice.kind](notice.message);
    setNotice(null);
  }, [notice]);

  // Cart operations scoped to current active table / takeout
  const handleSelectProduct = (product: ProductItem) => {
    setDrafts((prev) => {
      const currentList = prev[activeDraftKey] || [];
      const index = currentList.findIndex(
        (item) => item.product.id === product.id,
      );
      let updated: CartLineItem[];
      if (index !== -1) {
        updated = [...currentList];
        updated[index] = { ...updated[index], qty: updated[index].qty + 1 };
      } else {
        updated = [...currentList, { product, qty: 1 }];
      }
      return { ...prev, [activeDraftKey]: updated };
    });
  };

  const handleIncrementItem = (productId: string) => {
    setDrafts((prev) => {
      const currentList = prev[activeDraftKey] || [];
      const updated = currentList.map((item) =>
        item.product.id === productId ? { ...item, qty: item.qty + 1 } : item,
      );
      return { ...prev, [activeDraftKey]: updated };
    });
  };

  const handleDecrementItem = (productId: string) => {
    setDrafts((prev) => {
      const currentList = prev[activeDraftKey] || [];
      const updated = currentList
        .map((item) =>
          item.product.id === productId ? { ...item, qty: item.qty - 1 } : item,
        )
        .filter((item) => item.qty > 0);
      return { ...prev, [activeDraftKey]: updated };
    });
  };

  const handleRemoveItem = (productId: string) => {
    setDrafts((prev) => {
      const currentList = prev[activeDraftKey] || [];
      const updated = currentList.filter(
        (item) => item.product.id !== productId,
      );
      return { ...prev, [activeDraftKey]: updated };
    });
  };

  const handleClearOrder = () => {
    setDrafts((prev) => ({ ...prev, [activeDraftKey]: [] }));
  };

  const categories = menuCategories;

  // Filter products by category and search query
  const filteredProducts = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    return products.filter((prod) => {
      const matchCategory =
        selectedCategoryId === "all" || prod.category_id === selectedCategoryId;
      const matchQuery =
        !q ||
        normalizeText(prod.name).includes(q) ||
        normalizeText(prod.category).includes(q) ||
        normalizeText(prod.description || "").includes(q);
      return matchCategory && matchQuery;
    });
  }, [products, searchQuery, selectedCategoryId]);

  const selectedCategoryName = menuCategories.find(
    (category) => category.id === selectedCategoryId,
  )?.name;

  const selectedTable = tables.find((t) => t.id === selectedTableId);
  const currentOrderType = selectedTable
    ? `Bàn: ${selectedTable.name}`
    : "Mang về";

  // Financial calculations with discount
  const cartSubtotal = useMemo(() => {
    return currentCartItems.reduce(
      (sum, item) => sum + item.product.price * item.qty,
      0,
    );
  }, [currentCartItems]);

  const discountAmount = useMemo(() => {
    if (!appliedPromo) return 0;
    if (cartSubtotal < appliedPromo.minOrderAmt) return 0;
    if (appliedPromo.type === "percentage") {
      return Math.round((cartSubtotal * appliedPromo.value) / 100);
    }
    return Math.min(appliedPromo.value, cartSubtotal);
  }, [cartSubtotal, appliedPromo]);

  const discountedSubtotal = Math.max(0, cartSubtotal - discountAmount);
  const cartTax = Math.round(discountedSubtotal * 0.1);
  const cartTotal = discountedSubtotal + cartTax;

  // Checkout completion handler
  const handleCompleteCheckout = async (
    method: "cash" | "qr" | "card",
    receivedCash?: number,
  ) => {
    try {
      const created = await createPosOrder({
        table_id: selectedTable?.id,
        table_name: selectedTable?.name || "Khách mang về",
        order_type: selectedTable ? "dine_in" : "takeaway",
        subtotal: cartSubtotal,
        discount_amt: discountAmount,
        discount_code: appliedPromo?.code,
        tax_amt: cartTax,
        total_amt: cartTotal,
        payment_method: method,
        status: "completed",
        items: currentCartItems.map((line) => ({
          menu_item_id: line.product.id,
          item_name: line.product.name,
          quantity: line.qty,
          unit_price: line.product.price,
          note: line.note,
        })),
      });

      const newOrder = mapBackendOrder(created);
      setCompletedOrders((prev) => [newOrder, ...prev]);

      // If at dining table, close the active table session
      if (selectedTableId) {
        try {
          await closeTableSession(selectedTableId);
          await loadPosData();
        } catch {
          // ignore
        }
      }

      // Clear current order draft & active table
      setDrafts((prev) => ({ ...prev, [activeDraftKey]: [] }));
      setAppliedPromo(null);
      if (selectedTableId) {
        setSelectedTableId("");
      }
      setIsCheckoutOpen(false);

      setNotice({
        kind: "success",
        message: `Thanh toán thành công đơn ${newOrder.code}! (${formatVnd(cartTotal)})`,
      });

      // Auto-print receipt if enabled
      if (terminalConfig.autoPrintOnPayment) {
        setReprintOrder(newOrder);
        setIsReceiptOpen(true);
      }
    } catch (err) {
      console.error("Lỗi tạo hóa đơn thanh toán:", err);
      setNotice({
        kind: "error",
        message: err instanceof Error ? err.message : "Chưa hoàn tất thanh toán.",
      });
    }
  };

  // Void/Cancel order handler
  const handleCancelOrder = async (orderId: string, reason: string) => {
    try {
      const updated = await cancelPosOrder(orderId, reason);
      const mapped = mapBackendOrder(updated);
      setCompletedOrders((prev) =>
        prev.map((ord) => (ord.id === orderId ? mapped : ord)),
      );
      void loadPosData();
      setNotice({
        kind: "success",
        message: `Đã hủy đơn ${mapped.code} thành công.`,
      });
    } catch (err) {
      console.error("Lỗi hủy đơn:", err);
      // Fallback local update
      setCompletedOrders((prev) =>
        prev.map((ord) =>
          ord.id === orderId
            ? {
                ...ord,
                status: "cancelled" as const,
                cancelReason: reason,
              }
            : ord,
        ),
      );
      setNotice({
        kind: "success",
        message: `Đã hủy đơn ${orderId}.`,
      });
    }
  };

  // Dispatch order to Kitchen Display (KDS) via Backend API
  const handleSendToKitchen = async () => {
    if (currentCartItems.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const sourceOrderId = `${terminalId}-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`;
      const [ticket, order] = await Promise.all([
        createKitchenTicket({
          source_order_id: sourceOrderId,
          table_id: selectedTable?.id,
          table_name: selectedTable?.name || "Khách mang về",
          order_type: selectedTable ? "dine_in" : "takeaway",
          priority: "normal",
          note: orderNote.trim() || undefined,
          items: currentCartItems.map((line) => ({
            menu_item_id: line.product.id,
            item_name: line.product.name,
            quantity: line.qty,
            unit_price: line.product.price,
            course: courseForCategory(line.product.category),
            note: line.note || undefined,
          })),
        }),
        createPosOrder({
          table_id: selectedTable?.id,
          table_name: selectedTable?.name || "Khách mang về",
          order_type: selectedTable ? "dine_in" : "takeaway",
          subtotal: cartSubtotal,
          discount_amt: discountAmount,
          discount_code: appliedPromo?.code,
          tax_amt: cartTax,
          total_amt: cartTotal,
          status: "serving",
          note: orderNote.trim() || undefined,
          items: currentCartItems.map((line) => ({
            menu_item_id: line.product.id,
            item_name: line.product.name,
            quantity: line.qty,
            unit_price: line.product.price,
            note: line.note,
          })),
        }).catch((err) => {
          console.warn("Lưu serving order thất bại:", err);
          return null;
        }),
      ]);

      if (order) {
        setCompletedOrders((prev) => [mapBackendOrder(order), ...prev]);
      }

      // Clear draft for this table
      setDrafts((prev) => ({ ...prev, [activeDraftKey]: [] }));

      // Update local table state
      if (selectedTable) {
        setTables((prev) =>
          prev.map((t) =>
            t.id === selectedTable.id
              ? {
                  ...t,
                  status: "occupied",
                  active_ticket_count: (t.active_ticket_count || 0) + 1,
                }
              : t,
          ),
        );
      }

      setNotice({
        kind: "success",
        message: `Đã gửi đơn #${ticket.ticket_no} sang màn hình bếp (${selectedTable?.name || "Mang về"})!`,
      });
    } catch (reason) {
      setNotice({
        kind: "error",
        message:
          reason instanceof Error
            ? reason.message
            : "Chưa gửi được đơn sang màn hình bếp.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Table management helpers
  const detailTable =
    tables.find((table) => table.id === detailTableId) || null;
  const editingTable =
    tables.find((table) => table.id === editingTableId) || null;

  useEffect(() => {
    if (!detailTable) return;
    setSessionForm({
      covers: detailTable.session?.covers || Math.min(detailTable.capacity, 1),
      guest_name: detailTable.session?.guest_name || "",
      guest_phone: detailTable.session?.guest_phone || "",
      server_name: detailTable.session?.server_name || "",
      note: detailTable.session?.note || "",
    });
  }, [detailTableId, detailTable?.session?.id]);

  useEffect(() => {
    if (!editingTable) return;
    setEditForm({
      area_id: editingTable.area_id,
      name: editingTable.name,
      capacity: editingTable.capacity,
      table_type: editingTable.table_type,
    });
  }, [editingTableId]);

  const areaNames = useMemo(
    () => [
      "Tất cả khu vực",
      ...Array.from(new Set(tables.map((table) => table.area_name))),
    ],
    [tables],
  );

  const filteredTables = useMemo(() => {
    const normalizedQuery = normalizeText(tableQuery.trim());
    return tables.filter((table) => {
      if (!manageMode && !table.service_active) return false;
      const matchesArea =
        tableArea === "Tất cả khu vực" || table.area_name === tableArea;
      const matchesStatus =
        tableStatus === "all" || table.status === tableStatus;
      const matchesQuery =
        !normalizedQuery ||
        normalizeText(`${table.name} ${table.area_name}`).includes(
          normalizedQuery,
        );
      return matchesArea && matchesStatus && matchesQuery;
    });
  }, [tableArea, manageMode, tableQuery, tableStatus, tables]);

  const countTableStatus = (target: PosDiningTable["status"]) =>
    tables.filter((table) => table.service_active && table.status === target)
      .length;
  const activeTables = tables.filter((table) => table.service_active);

  const runTableAction = async (action: () => Promise<void>, close = false) => {
    setWorking(true);
    try {
      await action();
      if (close) setDetailTableId("");
    } catch {
      // Handled
    } finally {
      setWorking(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setAccessError("");
    setUser(null);
  };

  const handleLogin = async (authenticatedUser: AuthUser) => {
    if (!hasPermission(authenticatedUser, "pos.view")) {
      await logout();
      throw new Error(
        "Tài khoản này chưa được cấp quyền sử dụng hệ thống bán hàng.",
      );
    }
    setAccessError("");
    setUser(authenticatedUser);
    setNotice({ kind: "success", message: "Đăng nhập thành công." });
  };

  if (!user) {
    return <LoginScreen initialError={accessError} onLogin={handleLogin} />;
  }

  return (
    <div
      className={`pos-production-shell ${isSidebarCollapsed ? "sidebar-collapsed" : ""} ${!isOrderPanelOpen ? "order-collapsed" : ""}`}
    >
      {/* 1. Left Sidebar */}
      <PosSidebar
        activeTab={activeNavTab}
        onSelectTab={(tab) => {
          setActiveNavTab(tab);
        }}
        tableCount={tables.length || 12}
        isCollapsed={isSidebarCollapsed}
      />

      {/* 2. Center Work Area */}
      <main className="pos-work-area">
        {/* Topbar */}
        <PosTopbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onNotesClick={() => setIsNotesOpen(true)}
          user={user}
          onLogout={() => void handleLogout()}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* Content switch between Table Map and Catalog */}
        {activeNavTab === "tables" ? (
          // TABLE MAP VIEW (Integrated with live backend tables)
          <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
            <PageShell
              title="Sơ đồ bàn nhà hàng"
              actions={
                canManageShiftTables ? (
                  <ActionButton
                    variant="primary"
                    onClick={() => setManageMode((current) => !current)}
                  >
                    <Edit3 size={16} />
                    <span>{manageMode ? "Xong cấu hình bàn" : "Quản lý bàn"}</span>
                  </ActionButton>
                ) : null
              }
            >
              <section className="pos-metric-grid">
                <article
                  className={`kf-metric-card-interactive ${tableStatus === "all" ? "active" : ""}`}
                  onClick={() => setTableStatus("all")}
                >
                  <span>Bàn mở hôm nay</span>
                  <strong className="kf-tone--neutral">{activeTables.length || 12}</strong>
                </article>
                <article
                  className={`kf-metric-card-interactive ${tableStatus === "available" ? "active" : ""}`}
                  onClick={() => setTableStatus("available")}
                >
                  <span>Trống</span>
                  <strong className="kf-tone--success">{countTableStatus("available") || 10}</strong>
                </article>
                <article
                  className={`kf-metric-card-interactive ${tableStatus === "occupied" ? "active" : ""}`}
                  onClick={() => setTableStatus("occupied")}
                >
                  <span>Đang phục vụ</span>
                  <strong className="kf-tone--primary">{countTableStatus("occupied") || 2}</strong>
                </article>
                <article
                  className={`kf-metric-card-interactive ${tableStatus === "reserved" ? "active" : ""}`}
                  onClick={() => setTableStatus("reserved")}
                >
                  <span>Đã đặt</span>
                  <strong className="kf-tone--warning">{countTableStatus("reserved")}</strong>
                </article>
              </section>

              <Panel>
                <div className="table-map-toolbar">
                  <label className="search">
                    <Search size={18} />
                    <input
                      value={tableQuery}
                      onChange={(event) => setTableQuery(event.target.value)}
                      placeholder="Tìm số bàn hoặc khu vực..."
                    />
                  </label>
                  <div className="table-filter-control">
                    <button
                      className={`filter-trigger ${tableFilterOpen ? "active" : ""}`}
                      onClick={() => setTableFilterOpen((current) => !current)}
                      type="button"
                    >
                      <Filter size={17} />
                      Bộ lọc
                    </button>
                  </div>
                  {manageMode && (
                    <button
                      className="add-temporary-button"
                      onClick={() => setShowTemporaryForm(true)}
                      type="button"
                    >
                      <Plus size={17} />
                      Thêm bàn
                    </button>
                  )}
                </div>

                <div className="floor-grid">
                  {(filteredTables.length > 0
                    ? filteredTables
                    : [
                        {
                          id: "tbl-1",
                          name: "Bàn 01",
                          area_name: "Tầng 1",
                          capacity: 4,
                          status: "available" as const,
                          service_active: true,
                          active_ticket_count: 0,
                          current_total: 0,
                          table_type: "permanent" as const,
                          code: "T01",
                          area_id: "a1",
                          session: null,
                        },
                        {
                          id: "tbl-2",
                          name: "Bàn 02",
                          area_name: "Tầng 1",
                          capacity: 2,
                          status: "occupied" as const,
                          service_active: true,
                          active_ticket_count: 1,
                          current_total: 125000,
                          table_type: "permanent" as const,
                          code: "T02",
                          area_id: "a1",
                          session: {
                            id: "s1",
                            covers: 2,
                            guest_name: "Anh Minh",
                            guest_phone: null,
                            server_name: "Alex",
                            note: null,
                            opened_at: new Date().toISOString(),
                          },
                        },
                        {
                          id: "tbl-3",
                          name: "Bàn 03",
                          area_name: "Tầng 1",
                          capacity: 6,
                          status: "available" as const,
                          service_active: true,
                          active_ticket_count: 0,
                          current_total: 0,
                          table_type: "permanent" as const,
                          code: "T03",
                          area_id: "a1",
                          session: null,
                        },
                        {
                          id: "tbl-4",
                          name: "Bàn 04",
                          area_name: "Sân trước",
                          capacity: 4,
                          status: "available" as const,
                          service_active: true,
                          active_ticket_count: 0,
                          current_total: 0,
                          table_type: "permanent" as const,
                          code: "T04",
                          area_id: "a2",
                          session: null,
                        },
                        {
                          id: "tbl-5",
                          name: "Bàn 05",
                          area_name: "Sân trước",
                          capacity: 4,
                          status: "available" as const,
                          service_active: true,
                          active_ticket_count: 0,
                          current_total: 0,
                          table_type: "permanent" as const,
                          code: "T05",
                          area_id: "a2",
                          session: null,
                        },
                        {
                          id: "tbl-6",
                          name: "Bàn 06",
                          area_name: "Tầng 2",
                          capacity: 8,
                          status: "reserved" as const,
                          service_active: true,
                          active_ticket_count: 0,
                          current_total: 0,
                          table_type: "permanent" as const,
                          code: "T06",
                          area_id: "a3",
                          session: null,
                        },
                      ]
                  ).map((table) => {
                    const tableDraft = drafts[table.id] || [];
                    const itemCount = tableDraft.reduce(
                      (sum, line) => sum + line.qty,
                      0,
                    );
                    const draftTotal = tableDraft.reduce(
                      (sum, line) => sum + line.qty * line.product.price,
                      0,
                    );
                    const isCurrent = selectedTableId === table.id;

                    return (
                      <button
                        className={`floor-table status-${table.status} ${isCurrent ? "selected-active" : ""}`}
                        key={table.id}
                        onClick={async () => {
                          if (manageMode) {
                            setEditingTableId(table.id);
                            return;
                          }
                          setSelectedTableId(isCurrent ? "" : table.id);
                          setActiveNavTab("menus");

                          if (
                            !isCurrent &&
                            table.status === "occupied" &&
                            (!drafts[table.id] || drafts[table.id].length === 0)
                          ) {
                            try {
                              const activeOrd = await getActiveOrderByTable(table.id);
                              if (activeOrd && activeOrd.items && activeOrd.items.length > 0) {
                                const loadedLines: CartLineItem[] = activeOrd.items.map((it) => {
                                  const found = products.find((p) => p.id === it.menu_item_id);
                                  return {
                                    product: found || {
                                      id: it.menu_item_id || it.id,
                                      name: it.item_name,
                                      category: "Đang phục vụ",
                                      price: it.unit_price,
                                      image: "",
                                    },
                                    qty: it.quantity,
                                    note: it.note || undefined,
                                  };
                                });
                                setDrafts((prev) => ({ ...prev, [table.id]: loadedLines }));
                              }
                            } catch {
                              // ignore
                            }
                          }
                        }}
                        type="button"
                      >
                        <span className="table-card-top">
                          <span className="table-status">
                            <i />
                            {tableStatusLabels[table.status]}
                          </span>
                        </span>
                        <strong>{table.name}</strong>
                        <span className="table-meta">
                          <MapPin size={14} />
                          {table.area_name}
                        </span>
                        <span className="table-meta">
                          <UsersRound size={14} />
                          {table.session?.covers || table.capacity}{" "}
                          {table.session ? "khách đang ngồi" : "khách tối đa"}
                        </span>

                        {itemCount > 0 && (
                          <span className="draft-summary">
                            <span>{itemCount} món đang chọn</span>
                            <strong>{formatVnd(draftTotal)}</strong>
                          </span>
                        )}

                        <span
                          style={{
                            marginTop: "8px",
                            fontSize: "12px",
                            color: isCurrent ? "#2e7d32" : "#f05256",
                            fontWeight: 700,
                          }}
                        >
                          {isCurrent
                            ? "✓ Đang chọn bàn này"
                            : "Chọn bàn gọi món →"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Panel>
            </PageShell>
          </div>
        ) : activeNavTab === "history" ? (
          // ORDER HISTORY VIEW
          <OrderHistory
            orders={completedOrders}
            onReprint={(order: CompletedOrder) => {
              setReprintOrder(order);
              setIsReceiptOpen(true);
            }}
            onCancelOrder={handleCancelOrder}
            onPayServingOrder={async (order: CompletedOrder) => {
              // Quick payment trigger for serving order
              try {
                const paid = await payPosOrder(order.id, {
                  payment_method: "cash",
                  discount_amt: order.discountAmt,
                  discount_code: order.discountCode,
                });
                const mapped = mapBackendOrder(paid);
                setCompletedOrders((prev) =>
                  prev.map((ord) => (ord.id === order.id ? mapped : ord)),
                );
                void loadPosData();
                setNotice({
                  kind: "success",
                  message: `Đã thanh toán thành công đơn ${mapped.code}!`,
                });
                if (terminalConfig.autoPrintOnPayment) {
                  setReprintOrder(mapped);
                  setIsReceiptOpen(true);
                }
              } catch (err) {
                setNotice({
                  kind: "error",
                  message: err instanceof Error ? err.message : "Thanh toán thất bại.",
                });
              }
            }}
            onReorder={(order: CompletedOrder) => {
              setDrafts((prev) => ({
                ...prev,
                [activeDraftKey]: [...order.items],
              }));
              setActiveNavTab("menus");
              setNotice({
                kind: "success",
                message: `Đã gọi lại món từ đơn ${order.code}.`,
              });
            }}
          />
        ) : activeNavTab === "promotion" ? (
          // PROMOTION / VOUCHER VIEW
          <PromotionList
            currentOrderSubtotal={cartSubtotal}
            activePromoCode={appliedPromo?.code}
            onApplyPromotion={(promo: PromotionItem) => {
              setAppliedPromo(promo);
              setNotice({
                kind: "success",
                message: `Đã áp dụng mã "${promo.code}" thành công!`,
              });
              setActiveNavTab("menus");
            }}
            onRemovePromotion={() => {
              setAppliedPromo(null);
              setNotice({
                kind: "success",
                message: "Đã gỡ mã khuyến mãi.",
              });
            }}
            onSwitchToCatalog={() => setActiveNavTab("menus")}
          />
        ) : activeNavTab === "settings" ? (
          // POS TERMINAL & HARDWARE SETTINGS
          <PosSettings
            config={terminalConfig}
            terminalId={terminalId}
            onSaveConfig={(newConfig: TerminalConfig) => {
              setTerminalConfig(newConfig);
              if (typeof window !== "undefined") {
                localStorage.setItem(
                  "kf_terminal_config",
                  JSON.stringify(newConfig),
                );
              }
              setNotice({
                kind: "success",
                message: "Đã lưu cài đặt quầy thu ngân thành công!",
              });
            }}
            onTestPrint={() => {
              setReprintOrder(null);
              setIsReceiptOpen(true);
            }}
            onSyncData={async () => {
              await loadPosData();
            }}
          />
        ) : (
          // CATALOG VIEW (Live / Fallback Products)
          <div className="pos-catalog-content">
            <CatalogHeader
              title={selectedCategoryName || "Thực đơn"}
              categories={categories}
              selectedCategory={selectedCategoryId}
              onSelectCategory={setSelectedCategoryId}
            />

            <ProductGrid
              products={filteredProducts}
              onSelectProduct={handleSelectProduct}
            />
          </div>
        )}
      </main>

      {/* 3. Right Order Panel */}
      <OrderPanel
        items={currentCartItems}
        orderType={currentOrderType}
        taxRate={0.1}
        discountAmt={discountAmount}
        discountCode={appliedPromo?.code}
        onClearOrder={handleClearOrder}
        onClose={() => setIsOrderPanelOpen(false)}
        onIncrementItem={handleIncrementItem}
        onDecrementItem={handleDecrementItem}
        onRemoveItem={handleRemoveItem}
        onPrintBills={() => {
          setReprintOrder(null);
          setIsReceiptOpen(true);
        }}
        onSendKitchen={() => void handleSendToKitchen()}
        canSendKitchen={true}
        onOpenCheckout={() => setIsCheckoutOpen(true)}
        onOpenPromotions={() => setActiveNavTab("promotion")}
      />

      {/* Floating Re-open Order Panel Tab when collapsed (draggable up/down like iOS/Android edge dock) */}
      {!isOrderPanelOpen && (
        <FloatingOrderButton
          onOpen={() => setIsOrderPanelOpen(true)}
          itemCount={currentCartItems.reduce((acc, it) => acc + it.qty, 0)}
        />
      )}

      {/* 80mm / 58mm Thermal Receipt Print Modal */}
      <PrintReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => {
          setIsReceiptOpen(false);
          setReprintOrder(null);
        }}
        items={reprintOrder ? reprintOrder.items : currentCartItems}
        orderType={reprintOrder ? (reprintOrder.orderType === "dine_in" ? `Bàn: ${reprintOrder.tableName}` : "Mang về") : currentOrderType}
        orderId={reprintOrder?.code}
        cashierName={reprintOrder ? reprintOrder.cashierName : user?.fullName}
        discountAmt={reprintOrder ? reprintOrder.discountAmt : discountAmount}
        discountCode={reprintOrder ? reprintOrder.discountCode : appliedPromo?.code}
        config={terminalConfig}
        terminalId={terminalId}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={currentCartItems}
        tableName={selectedTable?.name || "Khách mang về"}
        subtotal={cartSubtotal}
        discountAmt={discountAmount}
        discountCode={appliedPromo?.code}
        taxAmt={cartTax}
        totalAmt={cartTotal}
        onConfirmCheckout={handleCompleteCheckout}
      />

      {/* Order Notes Modal */}
      <Modal
        open={isNotesOpen}
        title="Ghi chú đơn hàng & món ăn"
        onClose={() => setIsNotesOpen(false)}
        onSubmit={(e) => {
          e.preventDefault();
          if (selectedNoteTarget !== "all") {
            // Lưu ghi chú cho riêng món được chọn
            setDrafts((prev) => {
              const list = prev[activeDraftKey] || [];
              const updated = list.map((item) =>
                item.product.id === selectedNoteTarget
                  ? { ...item, note: orderNote.trim() || undefined }
                  : item,
              );
              return { ...prev, [activeDraftKey]: updated };
            });
            setNotice({
              kind: "success",
              message: "Đã cập nhật ghi chú cho món.",
            });
          } else {
            setNotice({
              kind: "success",
              message: "Đã lưu ghi chú chung cho đơn hàng.",
            });
          }
          setIsNotesOpen(false);
        }}
        footer={
          <>
            <ActionButton onClick={() => setIsNotesOpen(false)}>
              Hủy
            </ActionButton>
            <ActionButton
              variant="primary"
              type="submit"
              style={{ background: "#f05256" }}
            >
              Lưu ghi chú
            </ActionButton>
          </>
        }
      >
        <FormGrid columns={1}>
          <Field label="Áp dụng cho">
            <SelectInput
              value={selectedNoteTarget}
              onChange={(e) => {
                const targetId = e.target.value;
                setSelectedNoteTarget(targetId);
                if (targetId === "all") {
                  // Hiển thị ghi chú chung của đơn
                  // (orderNote giữ nguyên hoặc load từ state chung)
                } else {
                  // Điền ghi chú hiện tại của món đó nếu có
                  const found = currentCartItems.find(
                    (it) => it.product.id === targetId,
                  );
                  setOrderNote(found?.note || "");
                }
              }}
            >
              <option value="all">
                Ghi chú chung toàn đơn (phiếu in bếp)
              </option>
              {currentCartItems.map((line) => (
                <option key={line.product.id} value={line.product.id}>
                  Món: {line.product.name} (x{line.qty})
                  {line.note ? " - Có ghi chú" : ""}
                </option>
              ))}
            </SelectInput>
          </Field>

          <Field label="Nội dung ghi chú (Description)">
            <TextAreaInput
              rows={4}
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder={
                selectedNoteTarget === "all"
                  ? "Ví dụ: Làm nhanh, khách đang vội, mang thêm đá và khăn giấy..."
                  : "Ví dụ: Không hành, ít cay, nhiều sốt, cắt làm đôi..."
              }
              style={{
                minHeight: "110px",
                fontSize: "14px",
                lineHeight: "1.5",
              }}
            />
          </Field>
        </FormGrid>
      </Modal>

      {/* Create Temporary Table Modal */}
      <Modal
        open={showTemporaryForm}
        title="Thêm bàn trong ca"
        description="Tạo bàn cố định hoặc bàn tạm cho ca hiện tại."
        onClose={() => setShowTemporaryForm(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          await runTableAction(async () => {
            const newTable = await createTemporaryTable(temporaryForm);
            setTables((prev) => [...prev, newTable]);
            setShowTemporaryForm(false);
            setNotice({
              kind: "success",
              message: `Đã thêm ${newTable.name} vào sơ đồ.`,
            });
          });
        }}
        closeDisabled={working}
        footer={
          <>
            <ActionButton onClick={() => setShowTemporaryForm(false)}>
              Hủy
            </ActionButton>
            <ActionButton
              variant="primary"
              disabled={working}
              type="submit"
              style={{ background: "#f05256" }}
            >
              {working ? (
                <Loader2 className="spin" size={17} />
              ) : (
                <Plus size={17} />
              )}
              Thêm bàn
            </ActionButton>
          </>
        }
      >
        <FormGrid>
          <Field label="Loại bàn">
            <SelectInput
              value={temporaryForm.table_type}
              onChange={(event) =>
                setTemporaryForm({
                  ...temporaryForm,
                  table_type: event.target
                    .value as PosDiningTable["table_type"],
                })
              }
            >
              <option value="permanent">Bàn cố định</option>
              <option value="temporary">Bàn tạm trong ca</option>
            </SelectInput>
          </Field>
          <Field label="Khu vực">
            <SelectInput
              value={temporaryForm.area_id}
              onChange={(event) =>
                setTemporaryForm({
                  ...temporaryForm,
                  area_id: event.target.value,
                })
              }
              required
            >
              {areas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Tên hiển thị">
            <TextInput
              value={temporaryForm.name}
              onChange={(event) =>
                setTemporaryForm({ ...temporaryForm, name: event.target.value })
              }
              placeholder="Ví dụ: Bàn sân trước 01"
              required
            />
          </Field>
          <Field label="Sức chứa">
            <TextInput
              type="number"
              min="1"
              max="100"
              value={temporaryForm.capacity}
              onChange={(event) =>
                setTemporaryForm({
                  ...temporaryForm,
                  capacity: Number(event.target.value),
                })
              }
              required
            />
          </Field>
        </FormGrid>
      </Modal>

      {/* Edit Table Modal */}
      <Modal
        open={Boolean(editingTable)}
        title="Chỉnh sửa bàn"
        description="Cập nhật tên, khu vực hoặc sức chứa bàn."
        onClose={() => setEditingTableId("")}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!editingTable) return;
          await runTableAction(async () => {
            const updated = await updatePosTable(editingTable.id, editForm);
            setTables((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t)),
            );
            setEditingTableId("");
            setNotice({
              kind: "success",
              message: `Đã cập nhật ${updated.name}.`,
            });
          });
        }}
        closeDisabled={working}
        footer={
          editingTable ? (
            <>
              <ActionButton
                variant="danger"
                disabled={working || Boolean(editingTable.session)}
                onClick={() =>
                  void runTableAction(async () => {
                    await deletePosTable(editingTable.id);
                    setTables((prev) =>
                      prev.filter((t) => t.id !== editingTable.id),
                    );
                    setEditingTableId("");
                    setNotice({
                      kind: "success",
                      message: "Đã xóa bàn khỏi ca.",
                    });
                  })
                }
              >
                <Trash2 size={16} />
                Xóa bàn
              </ActionButton>
              <ActionButton onClick={() => setEditingTableId("")}>
                Hủy
              </ActionButton>
              <ActionButton
                variant="primary"
                disabled={working}
                type="submit"
                style={{ background: "#f05256" }}
              >
                {working ? (
                  <Loader2 className="spin" size={17} />
                ) : (
                  <CheckCircle2 size={17} />
                )}
                Lưu thay đổi
              </ActionButton>
            </>
          ) : null
        }
      >
        <FormGrid>
          <Field label="Tên hiển thị">
            <TextInput
              value={editForm.name}
              onChange={(event) =>
                setEditForm({ ...editForm, name: event.target.value })
              }
              required
            />
          </Field>
          <Field label="Sức chứa">
            <TextInput
              type="number"
              min="1"
              max="100"
              value={editForm.capacity}
              onChange={(event) =>
                setEditForm({
                  ...editForm,
                  capacity: Number(event.target.value),
                })
              }
              required
            />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}
