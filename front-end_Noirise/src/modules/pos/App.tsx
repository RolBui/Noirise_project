import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ActionButton,
  Field,
  FormGrid,
  IconButton,
  LoginShell,
  Modal,
  SelectInput,
  TextAreaInput,
  TextInput,
} from "@kitchenflow/ui";
import { toast } from "react-toastify";
import {
  CheckCircle2,
  CircleAlert,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  cancelPosOrder,
  cancelSepayPayment,
  checkoutTableSession,
  checkinPosTable,
  closeTableSession,
  createKitchenTickets,
  createPosArea,
  createPosOrder,
  createTemporaryTable,
  deletePosTable,
  getAccessToken,
  getActiveOrderByTable,
  getPosBootstrap,
  getSepayPayment,
  markTableCleaned,
  me,
  listPosOrders,
  login,
  listActivePosPromotions,
  logout,
  openPosTable,
  payPosOrder,
  requestSessionPayment,
  quotePosPromotion,
  reservePosTable,
  resumeSessionOrdering,
  saveAreaLayout,
  startSepayPayment,
  transferTableSession,
  updatePosTable,
  updateSessionGuests,
  updateTableShift,
  type AuthUser,
  type PosMenuCategory,
  type PosDiningTable,
  type PosDiningArea,
  type PosOrderBackendDto,
  type PosPromotion,
  type PosPromotionQuote,
  type PosTableShape,
  type SepayPaymentDto,
} from "./api";
import { formatVietnamDate, formatVietnamTime } from "./date-time";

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
import { PromotionList } from "./components/pos/PromotionList";
import { FloatingOrderButton } from "./components/pos/FloatingOrderButton";
import {
  PosSettings,
  type TerminalConfig,
  DEFAULT_CONFIG,
} from "./components/pos/PosSettings";
import { CheckoutModal } from "./components/pos/CheckoutModal";
import { SepayPaymentModal } from "./components/pos/SepayPaymentModal";
import { TableManagementView } from "./components/pos/TableManagementView";
import { type FloorPlanSaveInput } from "./components/pos/FloorPlanCanvas";

type Notice = { kind: "success" | "error"; message: string } | null;

const TAKEOUT_KEY = "__takeout__";
const terminalId = process.env.NEXT_PUBLIC_TERMINAL_ID || "pos-counter-1";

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
  const [promotions, setPromotions] = useState<PosPromotion[]>([]);
  const [promotionCodes, setPromotionCodes] = useState<Record<string, string | undefined>>({});
  const [promotionQuotes, setPromotionQuotes] = useState<Record<string, PosPromotionQuote & { signature: string }>>({});
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutExistingOrderId, setCheckoutExistingOrderId] = useState<string | null>(null);
  const [isSepayPaymentOpen, setIsSepayPaymentOpen] = useState(false);
  const [sepayPayment, setSepayPayment] = useState<SepayPaymentDto | null>(null);
  const [qrPaymentForPrint, setQrPaymentForPrint] = useState<SepayPaymentDto | null>(null);
  const [isPaymentWorking, setIsPaymentWorking] = useState(false);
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

  // Table management forms
  const [editingTableId, setEditingTableId] = useState("");
  const [showTemporaryForm, setShowTemporaryForm] = useState(false);
  const [working, setWorking] = useState(false);
  const [tablePendingCancellation, setTablePendingCancellation] =
    useState<PosDiningTable | null>(null);
  const [temporaryForm, setTemporaryForm] = useState({
    area_id: "",
    name: "",
    capacity: 4,
    shape: "rectangle" as PosTableShape,
    table_type: "temporary" as PosDiningTable["table_type"],
  });
  const [editForm, setEditForm] = useState({
    area_id: "",
    name: "",
    capacity: 4,
    shape: "rectangle" as PosTableShape,
    table_type: "permanent" as PosDiningTable["table_type"],
  });
  const [newAreaNameInline, setNewAreaNameInline] = useState("Sảnh chính");

  // Helper to map backend order DTO to CompletedOrder interface
  const mapBackendOrder = (dto: PosOrderBackendDto): CompletedOrder => {
    return {
      id: dto.id,
      code: dto.order_code,
      tableId: dto.table_id,
      tableName: dto.table_name,
      orderType: dto.order_type,
      createdAt: `${formatVietnamTime(dto.created_at)} · ${formatVietnamDate(dto.created_at)}`,
      cashierName: dto.cashier_name,
      subtotal: dto.subtotal,
      taxAmt: dto.tax_amt,
      discountAmt: dto.discount_amt,
      discountCode: dto.discount_code || undefined,
      totalAmt: dto.total_amt,
      paymentMethod: dto.payment_method,
      cashReceivedAmount: dto.cash_received_amount,
      cashChangeAmount: dto.cash_change_amount,
      paymentReference: dto.payment_reference,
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
  const activePromotionCode = promotionCodes[activeDraftKey];
  const cartSignature = useMemo(
    () => currentCartItems.map((item) => `${item.product.id}:${item.qty}:${item.product.price}`).join("|"),
    [currentCartItems],
  );

  // Load live data from Backend API
  const loadPosData = async () => {
    setLoading(true);
    try {
      const [bootstrap, backendOrders, activePromotions] = await Promise.all([
        getPosBootstrap(),
        listPosOrders().catch(() => []),
        listActivePosPromotions().catch(() => []),
      ]);
      setTables(bootstrap.tables || []);
      setAreas(bootstrap.areas || []);
      setMenuCategories(bootstrap.menu_categories || []);
      setCanManageShiftTables(bootstrap.can_manage_shift_tables);
      setCompletedOrders(backendOrders.map(mapBackendOrder));
      setPromotions(activePromotions);

      if (bootstrap.areas && bootstrap.areas[0]) {
        setTemporaryForm((prev) => ({
          ...prev,
          area_id: prev.area_id || bootstrap.areas[0].id,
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
    if (!activePromotionCode || !currentCartItems.length) return;
    let cancelled = false;
    void quotePosPromotion({
      code: activePromotionCode,
      order_type: selectedTableId ? "dine_in" : "takeaway",
      items: currentCartItems.map((line) => ({
        menu_item_id: line.product.id,
        item_name: line.product.name,
        quantity: line.qty,
        unit_price: line.product.price,
        note: line.note,
      })),
    }).then((quote) => {
      if (!cancelled) {
        setPromotionQuotes((current) => ({ ...current, [activeDraftKey]: { ...quote, signature: cartSignature } }));
      }
    }).catch((error) => {
      if (!cancelled) {
        setPromotionQuotes((current) => {
          const next = { ...current };
          delete next[activeDraftKey];
          return next;
        });
        setPromotionCodes((current) => ({ ...current, [activeDraftKey]: undefined }));
        setNotice({ kind: "error", message: error instanceof Error ? error.message : "Không thể áp dụng khuyến mãi." });
      }
    });
    return () => { cancelled = true; };
  }, [activeDraftKey, activePromotionCode, cartSignature, currentCartItems, selectedTableId]);

  useEffect(() => {
    if (!user || !hasPermission(user, "pos.view")) return;
    const syncTables = () => {
      void getPosBootstrap()
        .then((bootstrap) => {
          setTables(bootstrap.tables || []);
          setAreas(bootstrap.areas || []);
        })
        .catch(() => {
          // Silent background refresh
        });
    };
    const interval = window.setInterval(syncTables, 30_000);
    window.addEventListener("focus", syncTables);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncTables);
    };
  }, [user]);

  useEffect(() => {
    if (!user || activeNavTab !== "promotion") return;
    void listActivePosPromotions()
      .then(setPromotions)
      .catch(() => {
        setNotice({ kind: "error", message: "Không tải được chương trình khuyến mãi." });
      });
  }, [activeNavTab, user]);

  useEffect(() => {
    if (!user || !hasPermission(user, "pos.view")) return;
    const syncPromotions = () => {
      void listActivePosPromotions().then(setPromotions).catch(() => {
        // Keep automatic badge refresh silent; opening the Promotions page
        // continues to report an actionable error if it cannot load.
      });
    };
    const interval = window.setInterval(syncPromotions, 60_000);
    window.addEventListener("focus", syncPromotions);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncPromotions);
    };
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

  const activePromotion = useMemo(
    () => promotions.find((promotion) => promotion.code === activePromotionCode) ?? null,
    [promotions, activePromotionCode],
  );
  const activePromoGiftSummary = useMemo(() => {
    if (!activePromotion || activePromotion.discount_type !== "free_item") return undefined;
    if (activePromotion.gift_items.length > 0) {
      return activePromotion.gift_items
        .map((item) => `${item.quantity}x ${item.menu_item_name}`)
        .join(", ");
    }
    return `${activePromotion.discount_value || 1} món / đồ uống`;
  }, [activePromotion]);

  const activePromotionQuote = promotionQuotes[activeDraftKey]?.signature === cartSignature
    ? promotionQuotes[activeDraftKey]
    : undefined;
  const discountAmount = activePromotionQuote?.discount_amt ?? 0;
  const discountedSubtotal = Math.max(0, cartSubtotal - discountAmount);
  const cartTax = activePromotionQuote?.tax_amt ?? Math.round(discountedSubtotal * 0.1);
  const cartTotal = activePromotionQuote?.total_amt ?? discountedSubtotal + cartTax;

  const handleApplyPromotion = async (code: string) => {
    if (!currentCartItems.length) {
      setNotice({ kind: "error", message: "Vui lòng thêm món trước khi áp dụng khuyến mãi." });
      return;
    }
    try {
      const quote = await quotePosPromotion({
        code,
        order_type: selectedTableId ? "dine_in" : "takeaway",
        items: currentCartItems.map((line) => ({
          menu_item_id: line.product.id,
          item_name: line.product.name,
          quantity: line.qty,
          unit_price: line.product.price,
          note: line.note,
        })),
      });
      setPromotionCodes((current) => ({ ...current, [activeDraftKey]: quote.promotion?.code }));
      setPromotionQuotes((current) => ({ ...current, [activeDraftKey]: { ...quote, signature: cartSignature } }));
      setNotice({ kind: "success", message: `Đã áp dụng mã "${quote.promotion?.code}".` });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "Mã khuyến mãi không hợp lệ." });
    }
  };

  const handleRemovePromotion = () => {
    setPromotionCodes((current) => ({ ...current, [activeDraftKey]: undefined }));
    setPromotionQuotes((current) => {
      const next = { ...current };
      delete next[activeDraftKey];
      return next;
    });
    setNotice({ kind: "success", message: "Đã gỡ mã khuyến mãi." });
  };

  useEffect(() => {
    const orderId = sepayPayment?.order_id;
    if (!orderId || sepayPayment.status !== "pending") return;

    let active = true;
    const checkPayment = async () => {
      try {
        const currentPayment = await getSepayPayment(orderId);
        if (!active) return;
        setSepayPayment(currentPayment);

        if (currentPayment.status !== "paid" || !currentPayment.order) return;

        const paidOrder = mapBackendOrder(currentPayment.order);
        setCompletedOrders((previous) => [
          paidOrder,
          ...previous.filter((order) => order.id !== paidOrder.id),
        ]);
        setDrafts((previous) => ({ ...previous, [activeDraftKey]: [] }));
        setPromotionCodes((current) => ({ ...current, [activeDraftKey]: undefined }));
        setPromotionQuotes((current) => {
          const next = { ...current };
          delete next[activeDraftKey];
          return next;
        });
        setSelectedTableId("");
        setIsCheckoutOpen(false);
        setIsSepayPaymentOpen(false);
        setSepayPayment(null);
        setQrPaymentForPrint(null);
        void loadPosData();
        setNotice({
          kind: "success",
          message: `Đã nhận thanh toán QR cho đơn ${paidOrder.code}.`,
        });
        if (terminalConfig.autoPrintOnPayment) {
          setReprintOrder(paidOrder);
          setIsReceiptOpen(true);
        }
      } catch {
        // The POS keeps polling while the payment modal is open.
      }
    };

    void checkPayment();
    const timer = window.setInterval(() => void checkPayment(), 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeDraftKey, sepayPayment?.order_id, sepayPayment?.status, terminalConfig.autoPrintOnPayment]);

  const handleCompleteCheckout = async (
    method: "cash" | "qr" | "card",
    receivedCash?: number,
    cardReference?: string,
  ) => {
    try {
      if (method === "qr" && sepayPayment?.status === "pending") {
        setIsCheckoutOpen(false);
        setIsSepayPaymentOpen(true);
        return;
      }

      let created: PosOrderBackendDto;
      if (sepayPayment?.status === "pending" && sepayPayment.order) {
        await cancelSepayPayment(sepayPayment.order_id);
        created = sepayPayment.order;
        setSepayPayment(null);
        setQrPaymentForPrint(null);
      } else if (checkoutExistingOrderId) {
        if (sepayPayment?.order?.id === checkoutExistingOrderId) {
          created = sepayPayment.order;
        } else {
          const existing = selectedTableId
            ? await getActiveOrderByTable(selectedTableId)
            : null;
          if (existing && existing.id === checkoutExistingOrderId) {
            created = existing;
          } else {
            created = await createPosOrder({
            table_id: selectedTable?.id,
            table_name: selectedTable?.name || "Khách mang về",
            order_type: selectedTable ? "dine_in" : "takeaway",
            discount_code: activePromotionCode,
            payment_method: method,
            status: "serving",
            items: currentCartItems.map((line) => ({
              menu_item_id: line.product.id,
              item_name: line.product.name,
              quantity: line.qty,
              unit_price: line.product.price,
              note: line.note,
            })),
            });
          }
        }
      } else {
        created = await createPosOrder({
          table_id: selectedTable?.id,
          table_name: selectedTable?.name || "Khách mang về",
          order_type: selectedTable ? "dine_in" : "takeaway",
          discount_code: activePromotionCode,
          payment_method: method,
          status: "serving",
          items: currentCartItems.map((line) => ({
            menu_item_id: line.product.id,
            item_name: line.product.name,
            quantity: line.qty,
            unit_price: line.product.price,
            note: line.note,
          })),
        });
      }

      if (method === "qr") {
        const payment = await startSepayPayment(created.id);
        setCheckoutExistingOrderId(created.id);
        setSepayPayment(payment);
        setQrPaymentForPrint(payment);
        setIsCheckoutOpen(false);
        setIsSepayPaymentOpen(true);
        setIsReceiptOpen(true);
        void fetchOrdersFromBackend();
        setNotice({
          kind: "success",
          message: "Đã tạo mã QR. Hệ thống đang chờ SePay xác nhận giao dịch.",
        });
        return;
      }

      const settled = await payPosOrder(created.id, {
        payment_method: method,
        cash_received_amount: method === "cash" ? receivedCash : undefined,
        card_reference: method === "card" ? cardReference : undefined,
      });
      const newOrder = mapBackendOrder(settled);
      setCompletedOrders((prev) => [
        newOrder,
        ...prev.filter((ord) => ord.id !== newOrder.id),
      ]);

      // Refresh table status (backend transitions table session to 'paid')
      if (selectedTableId) {
        await loadPosData();
      }

      // Clear current order draft & active table
      setDrafts((prev) => ({ ...prev, [activeDraftKey]: [] }));
      setPromotionCodes((current) => ({ ...current, [activeDraftKey]: undefined }));
      setPromotionQuotes((current) => {
        const next = { ...current };
        delete next[activeDraftKey];
        return next;
      });
      setCheckoutExistingOrderId(null);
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

  const handleCancelSepayPayment = async () => {
    if (!sepayPayment || sepayPayment.status !== "pending") return;
    if (!window.confirm("Hủy yêu cầu QR này? Khách sẽ không thể dùng mã QR hiện tại để thanh toán.")) return;
    setIsPaymentWorking(true);
    try {
      const cancelled = await cancelSepayPayment(sepayPayment.order_id);
      setSepayPayment(cancelled);
      setNotice({ kind: "success", message: "Đã hủy yêu cầu QR. Bạn có thể chọn phương thức thanh toán khác." });
    } catch (err) {
      setNotice({ kind: "error", message: err instanceof Error ? err.message : "Không thể hủy yêu cầu QR." });
    } finally {
      setIsPaymentWorking(false);
    }
  };

  const handleRetrySepayPayment = async () => {
    if (!sepayPayment) return;
    setIsPaymentWorking(true);
    try {
      const payment = await startSepayPayment(sepayPayment.order_id);
      setSepayPayment(payment);
      setQrPaymentForPrint(payment);
      setIsReceiptOpen(true);
    } catch (err) {
      setNotice({ kind: "error", message: err instanceof Error ? err.message : "Không thể tạo QR mới." });
    } finally {
      setIsPaymentWorking(false);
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
      const [ticketBatch, order] = await Promise.all([
        createKitchenTickets({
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
          discount_code: activePromotionCode,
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
                  active_ticket_count: (t.active_ticket_count || 0) + ticketBatch.tickets.length,
                }
              : t,
          ),
        );
      }

      setNotice({
        kind: "success",
        message: `Đã gửi ${ticketBatch.tickets.length} phiếu món sang màn hình bếp (${selectedTable?.name || "Mang về"})!`,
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
  const editingTable =
    tables.find((table) => table.id === editingTableId) || null;

  useEffect(() => {
    if (!editingTable) return;
    setEditForm({
      area_id: editingTable.area_id,
      name: editingTable.name,
      capacity: editingTable.capacity,
      shape: editingTable.shape || "rectangle",
      table_type: editingTable.table_type,
    });
  }, [editingTable, editingTableId]);

  const replaceTableInState = (updated: PosDiningTable) => {
    setTables((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const runTableAction = async (action: () => Promise<void>) => {
    setWorking(true);
    try {
      await action();
    } catch (reason) {
      setNotice({
        kind: "error",
        message:
          reason instanceof Error
            ? reason.message
            : "Không thể thực hiện thao tác với bàn.",
      });
    } finally {
      setWorking(false);
    }
  };

  const hydrateTableDraftFromBackend = async (table: PosDiningTable) => {
    setSelectedTableId(table.id);
    try {
      const existingOrder = await getActiveOrderByTable(table.id);
      if (
        existingOrder &&
        existingOrder.items &&
        existingOrder.items.length > 0
      ) {
        const existingDraft = drafts[table.id] || [];
        if (existingDraft.length === 0) {
          const loadedLines: CartLineItem[] = existingOrder.items.map((it) => {
            const matchedProduct = products.find(
              (p) => p.id === it.menu_item_id || p.name === it.item_name,
            );
            return {
              product: matchedProduct || {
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
        return existingOrder;
      }
    } catch {
      // Ignore transient fetch errors
    }
    return null;
  };

  const handleOpenTableAction = async (
    table: PosDiningTable,
    payload: {
      guest_count: number;
      guest_name?: string;
      guest_phone?: string;
      note?: string;
    },
  ) => {
    await runTableAction(async () => {
      const updated = await openPosTable(table.id, {
        ...payload,
        server_name: user?.fullName,
      });
      replaceTableInState(updated);
      setSelectedTableId(updated.id);
      setNotice({
        kind: "success",
        message: `Đã mở ${updated.name} cho ${payload.guest_count} khách.`,
      });
    });
  };

  const handleReserveTableAction = async (
    table: PosDiningTable,
    payload: {
      guest_count: number;
      guest_name: string;
      guest_phone?: string;
      note?: string;
    },
  ) => {
    await runTableAction(async () => {
      const updated = await reservePosTable(table.id, {
        ...payload,
        server_name: user?.fullName,
      });
      replaceTableInState(updated);
      setNotice({
        kind: "success",
        message: `Đã giữ chỗ ${updated.name} cho ${payload.guest_name}.`,
      });
    });
  };

  const handleCheckinReservedTableAction = async (table: PosDiningTable) => {
    await runTableAction(async () => {
      const updated = await checkinPosTable(table.id);
      replaceTableInState(updated);
      setSelectedTableId(updated.id);
      setNotice({
        kind: "success",
        message: `${updated.name} đã nhận khách đặt trước.`,
      });
    });
  };

  const handleQuickStartOrderAction = async (table: PosDiningTable) => {
    await runTableAction(async () => {
      let current = table;
      if (!table.session) {
        current = await openPosTable(table.id, {
          guest_count: Math.min(2, Math.max(1, table.capacity)),
          server_name: user?.fullName,
        });
        replaceTableInState(current);
      }
      await hydrateTableDraftFromBackend(current);
      setActiveNavTab("menus");
      setIsOrderPanelOpen(true);
    });
  };

  const handleSelectForOrderingAction = async (table: PosDiningTable) => {
    await hydrateTableDraftFromBackend(table);
    setActiveNavTab("menus");
    setIsOrderPanelOpen(true);
  };

  const handleAdjustGuestsAction = async (
    table: PosDiningTable,
    delta: number,
  ) => {
    if (!table.session) return;
    await runTableAction(async () => {
      const updated = await updateSessionGuests(table.session!.id, {
        delta,
        version: table.session!.version,
      });
      replaceTableInState(updated);
    });
  };

  const handleTransferTableAction = async (
    sourceTable: PosDiningTable,
    targetTableId: string,
  ) => {
    if (!sourceTable.session) return;
    await runTableAction(async () => {
      const res = await transferTableSession(sourceTable.session!.id, {
        target_table_id: targetTableId,
        version: sourceTable.session!.version,
      });
      setTables((prev) =>
        prev.map((item) => {
          if (item.id === res.source_table.id) return res.source_table;
          if (item.id === res.target_table.id) return res.target_table;
          return item;
        }),
      );
      setDrafts((prev) => {
        const movedDraft = prev[sourceTable.id] || [];
        if (movedDraft.length === 0) return prev;
        return {
          ...prev,
          [targetTableId]: [...(prev[targetTableId] || []), ...movedDraft],
          [sourceTable.id]: [],
        };
      });
      if (selectedTableId === sourceTable.id) {
        setSelectedTableId(res.target_table.id);
      }
      await fetchOrdersFromBackend();
      setNotice({
        kind: "success",
        message: `Đã chuyển bàn sang ${res.target_table.name}. ${res.source_table.name} chuyển sang Chờ dọn.`,
      });
    });
  };

  const handleRequestPaymentAction = async (table: PosDiningTable) => {
    if (!table.session) return;
    await runTableAction(async () => {
      const updated = await requestSessionPayment(
        table.session!.id,
        table.session!.version,
      );
      replaceTableInState(updated);
      setNotice({
        kind: "success",
        message: `${updated.name} đã chuyển sang Chờ thanh toán.`,
      });
    });
  };

  const handleResumeOrderingAction = async (table: PosDiningTable) => {
    if (!table.session) return;
    await runTableAction(async () => {
      const updated = await resumeSessionOrdering(
        table.session!.id,
        table.session!.version,
      );
      replaceTableInState(updated);
      setNotice({
        kind: "success",
        message: `${updated.name} đã quay lại trạng thái Đang phục vụ.`,
      });
    });
  };

  const handleOpenCheckoutForTableAction = async (table: PosDiningTable) => {
    await runTableAction(async () => {
      const existing = await hydrateTableDraftFromBackend(table);
      setCheckoutExistingOrderId(existing?.id ?? null);
      setIsCheckoutOpen(true);
    });
  };

  const handleCheckoutTableAction = async (table: PosDiningTable) => {
    if (!table.session) return;
    await runTableAction(async () => {
      const updated = await checkoutTableSession(
        table.session!.id,
        table.session!.version,
      );
      replaceTableInState(updated);
      setDrafts((prev) => ({ ...prev, [table.id]: [] }));
      if (selectedTableId === table.id) {
        setSelectedTableId("");
      }
      setNotice({
        kind: "success",
        message: `Đã xác nhận trả ${updated.name}. Bàn chuyển sang trạng thái Chờ dọn.`,
      });
    });
  };

  const handleCancelEmptyTableAction = async (table: PosDiningTable) => {
    if (!table.session) return;
    setTablePendingCancellation(table);
  };

  const handleConfirmCancelEmptyTableAction = async () => {
    const table = tablePendingCancellation;
    if (!table?.session) return;
    await runTableAction(async () => {
      const updated = await closeTableSession(table.id);
      replaceTableInState(updated);
      setDrafts((prev) => ({ ...prev, [table.id]: [] }));
      if (selectedTableId === table.id) {
        setSelectedTableId("");
      }
      setTablePendingCancellation(null);
      setNotice({
        kind: "success",
        message: `Đã hủy mở ${updated.name}; bàn sẵn sàng đón khách mới.`,
      });
    });
  };

  const handleMarkCleanedAction = async (table: PosDiningTable) => {
    await runTableAction(async () => {
      const updated = await markTableCleaned(table.id);
      replaceTableInState(updated);
      setNotice({
        kind: "success",
        message: `${updated.name} đã dọn xong và sẵn sàng đón khách.`,
      });
    });
  };

  const handleToggleServiceActiveAction = async (
    table: PosDiningTable,
    active: boolean,
  ) => {
    await runTableAction(async () => {
      const updated = await updateTableShift(table.id, {
        service_active: active,
      });
      replaceTableInState(updated);
      setNotice({
        kind: "success",
        message: active
          ? `Đã mở lại ${updated.name}.`
          : `Đã tạm khóa ${updated.name}.`,
      });
    });
  };

  const handleSaveAreaLayoutAction = async (
    areaId: string,
    payload: FloorPlanSaveInput,
  ) => {
    await runTableAction(async () => {
      const res = await saveAreaLayout(areaId, payload);
      setAreas((prev) =>
        prev.map((area) =>
          area.id === areaId ? { ...area, floor_plan: res.floor_plan } : area,
        ),
      );
      setTables((prev) => {
        const byId = new Map(res.tables.map((t) => [t.id, t]));
        return prev.map((item) => byId.get(item.id) ?? item);
      });
      setNotice({
        kind: "success",
        message: "Đã lưu sơ đồ mặt bằng 2D.",
      });
    });
  };

  const handleCreateAreaAction = async (name: string) => {
    await runTableAction(async () => {
      const created = await createPosArea({ name });
      setAreas((prev) => [...prev, created]);
      setTemporaryForm((prev) => ({ ...prev, area_id: created.id }));
      setNotice({
        kind: "success",
        message: `Đã tạo khu vực "${created.name}".`,
      });
    });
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
          if (tab === "tables" || tab === "history" || tab === "settings") {
            setIsSidebarCollapsed(true);
            setIsOrderPanelOpen(false);
            if (tab === "history") {
              void fetchOrdersFromBackend();
            }
          } else if (tab === "promotion") {
            setIsSidebarCollapsed(true);
            setIsOrderPanelOpen(true);
          } else if (tab === "menus") {
            setIsOrderPanelOpen(true);
          }
        }}
        reservedTableCount={tables.filter((table) => table.status === "reserved").length}
        promotionCount={promotions.length}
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
          <div className="pos-tables-view-container">
            <TableManagementView
              areas={areas}
              tables={tables}
              canManageShiftTables={canManageShiftTables}
              working={working}
              onRefresh={loadPosData}
              onCreateArea={handleCreateAreaAction}
              onOpenAddTable={() => {
                setTemporaryForm((prev) => ({
                  ...prev,
                  area_id: areas[0]?.id ?? "__new__",
                  name: "",
                }));
                setNewAreaNameInline("Sảnh chính");
                setShowTemporaryForm(true);
              }}
              onEditTableInfo={(table) => setEditingTableId(table.id)}
              onOpenTable={handleOpenTableAction}
              onReserveTable={handleReserveTableAction}
              onCheckinReservedTable={handleCheckinReservedTableAction}
              onQuickStartOrder={handleQuickStartOrderAction}
              onSelectForOrdering={(table) => void handleSelectForOrderingAction(table)}
              onAdjustGuests={handleAdjustGuestsAction}
              onTransferTable={handleTransferTableAction}
              onRequestPayment={handleRequestPaymentAction}
              onResumeOrdering={handleResumeOrderingAction}
              onOpenCheckout={handleOpenCheckoutForTableAction}
              onCheckoutTable={handleCheckoutTableAction}
              onCancelEmptyTable={handleCancelEmptyTableAction}
              onMarkCleaned={handleMarkCleanedAction}
              onToggleServiceActive={handleToggleServiceActiveAction}
              onSaveAreaLayout={handleSaveAreaLayoutAction}
            />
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
              const draftKey = order.tableId || TAKEOUT_KEY;
              if (order.tableId) setSelectedTableId(order.tableId);
              setDrafts((prev) => ({ ...prev, [draftKey]: [...order.items] }));
              setCheckoutExistingOrderId(order.id);
              setIsCheckoutOpen(true);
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
            promotions={promotions}
            currentOrderSubtotal={cartSubtotal}
            activePromoCode={activePromotionCode}
            onApplyPromotion={(code) => void handleApplyPromotion(code)}
            onRemovePromotion={handleRemovePromotion}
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
        discountCode={activePromotionCode}
        giftSummary={activePromoGiftSummary}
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
          setQrPaymentForPrint(null);
        }}
        items={qrPaymentForPrint?.order ? mapBackendOrder(qrPaymentForPrint.order).items : reprintOrder ? reprintOrder.items : currentCartItems}
        orderType={reprintOrder ? (reprintOrder.orderType === "dine_in" ? `Bàn: ${reprintOrder.tableName}` : "Mang về") : currentOrderType}
        orderId={qrPaymentForPrint?.order?.order_code || reprintOrder?.code}
        cashierName={qrPaymentForPrint?.order?.cashier_name || (reprintOrder ? reprintOrder.cashierName : user?.fullName)}
        discountAmt={qrPaymentForPrint?.order?.discount_amt ?? (reprintOrder ? reprintOrder.discountAmt : discountAmount)}
        discountCode={qrPaymentForPrint?.order?.discount_code || (reprintOrder ? reprintOrder.discountCode : activePromotionCode)}
        giftItems={(() => {
          const resolvedCode = qrPaymentForPrint?.order?.discount_code || (reprintOrder ? reprintOrder.discountCode : activePromotionCode);
          const matched = promotions.find((p) => p.code === resolvedCode);
          if (!matched || matched.discount_type !== "free_item") return [];
          return matched.gift_items.length > 0
            ? matched.gift_items.map((item) => ({
                menu_item_name: item.menu_item_name,
                quantity: item.quantity,
              }))
            : [{ menu_item_name: "Món / đồ uống tặng kèm", quantity: matched.discount_value || 1 }];
        })()}
        paymentMethod={qrPaymentForPrint ? "qr" : reprintOrder?.paymentMethod}
        cashReceivedAmount={reprintOrder?.cashReceivedAmount}
        cashChangeAmount={reprintOrder?.cashChangeAmount}
        qrPayment={qrPaymentForPrint ? {
          qrUrl: qrPaymentForPrint.qr_url,
          paymentCode: qrPaymentForPrint.payment_code,
          expiresAt: qrPaymentForPrint.expires_at,
          bankName: qrPaymentForPrint.bank_name,
          accountLastFour: qrPaymentForPrint.account_last_four,
        } : null}
        config={terminalConfig}
        terminalId={terminalId}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => {
          setIsCheckoutOpen(false);
          setCheckoutExistingOrderId(null);
        }}
        items={currentCartItems}
        tableName={selectedTable?.name || "Khách mang về"}
        subtotal={cartSubtotal}
        discountAmt={discountAmount}
        discountCode={activePromotionCode}
        taxAmt={cartTax}
        totalAmt={cartTotal}
        onConfirmCheckout={handleCompleteCheckout}
      />

      <SepayPaymentModal
        isOpen={isSepayPaymentOpen}
        payment={sepayPayment}
        onClose={() => setIsSepayPaymentOpen(false)}
        onPrintPaymentRequest={() => {
          if (!sepayPayment) return;
          setQrPaymentForPrint(sepayPayment);
          setIsReceiptOpen(true);
        }}
        onCancelPaymentRequest={() => void handleCancelSepayPayment()}
        onRetryPaymentRequest={() => void handleRetrySepayPayment()}
        isWorking={isPaymentWorking}
      />

      <Modal
        open={Boolean(tablePendingCancellation)}
        title="Xác nhận hủy mở bàn"
        description="Chỉ dùng khi khách rời đi trước khi gọi món."
        onClose={() => setTablePendingCancellation(null)}
        closeDisabled={working}
        size="sm"
        footer={
          <>
            <ActionButton
              disabled={working}
              onClick={() => setTablePendingCancellation(null)}
            >
              Quay lại
            </ActionButton>
            <ActionButton
              variant="danger"
              disabled={working}
              onClick={() => void handleConfirmCancelEmptyTableAction()}
            >
              {working ? <Loader2 className="spin" size={16} /> : <CheckCircle2 size={16} />}
              Xác nhận trả bàn
            </ActionButton>
          </>
        }
      >
        {tablePendingCancellation && (
          <div style={{ display: "grid", gap: "12px" }}>
            <div
              style={{
                display: "flex",
                gap: "10px",
                alignItems: "flex-start",
                padding: "12px",
                border: "1px solid #f4d7a6",
                borderRadius: "6px",
                background: "#fff9ed",
              }}
            >
              <CircleAlert size={20} color="#d97706" aria-hidden="true" />
              <div style={{ display: "grid", gap: "3px", lineHeight: 1.45 }}>
                <strong>{tablePendingCancellation.name} chưa có món hoặc hóa đơn.</strong>
                <span style={{ color: "var(--kf-text-muted, #667085)", fontSize: "13px" }}>
                  Bàn sẽ trở về trạng thái trống và sẵn sàng đón khách mới.
                </span>
              </div>
            </div>
            <p style={{ margin: 0, color: "var(--kf-text-muted, #667085)", fontSize: "13px", lineHeight: 1.5 }}>
              Không thể hoàn tác thao tác này. Nếu bàn đã có món hoặc hóa đơn, hệ thống sẽ chặn để bảo toàn dữ liệu đơn hàng.
            </p>
          </div>
        )}
      </Modal>

      {/* Order Notes Modal */}
      <Modal
        open={isNotesOpen}
        size="sm"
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

          <Field label="Nội dung ghi chú">
            <TextAreaInput
              rows={3}
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder={
                selectedNoteTarget === "all"
                  ? "Ví dụ: Làm nhanh, khách đang vội, mang thêm đá và khăn giấy..."
                  : "Ví dụ: Không hành, ít cay, nhiều sốt, cắt làm đôi..."
              }
              style={{
                minHeight: "80px",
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
        title="Thêm bàn mới"
        onClose={() => setShowTemporaryForm(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          await runTableAction(async () => {
            let targetAreaId = temporaryForm.area_id;
            if (areas.length === 0 || targetAreaId === "__new__" || !targetAreaId) {
              const areaName = newAreaNameInline.trim() || "Sảnh chính";
              const createdArea = await createPosArea({ name: areaName });
              setAreas((prev) => [...prev, createdArea]);
              targetAreaId = createdArea.id;
            }
            const newTable = await createTemporaryTable({
              ...temporaryForm,
              area_id: targetAreaId,
            });
            setTables((prev) => [...prev, newTable]);
            setTemporaryForm((prev) => ({
              ...prev,
              area_id: targetAreaId,
              name: "",
            }));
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
              value={areas.length === 0 ? "__new__" : temporaryForm.area_id || "__new__"}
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
              <option value="__new__">+ Tạo khu vực mới...</option>
            </SelectInput>
          </Field>
          {(areas.length === 0 || temporaryForm.area_id === "__new__" || !temporaryForm.area_id) && (
            <Field label="Tên khu vực mới">
              <TextInput
                value={newAreaNameInline}
                onChange={(event) => setNewAreaNameInline(event.target.value)}
                placeholder="Ví dụ: Sảnh chính, Tầng 2..."
                required
              />
            </Field>
          )}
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
              max="24"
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
          <Field label="Hình dáng bàn">
            <SelectInput
              value={temporaryForm.shape}
              onChange={(event) =>
                setTemporaryForm({
                  ...temporaryForm,
                  shape: event.target.value as PosTableShape,
                })
              }
            >
              <option value="rectangle">Bàn chữ nhật</option>
              <option value="circle">Bàn tròn</option>
            </SelectInput>
          </Field>
        </FormGrid>
      </Modal>

      {/* Edit Table Modal */}
      <Modal
        open={Boolean(editingTable)}
        title="Chỉnh sửa bàn"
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
              max="24"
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
          <Field label="Hình dáng bàn">
            <SelectInput
              value={editForm.shape}
              onChange={(event) =>
                setEditForm({
                  ...editForm,
                  shape: event.target.value as PosTableShape,
                })
              }
            >
              <option value="rectangle">Bàn chữ nhật</option>
              <option value="circle">Bàn tròn</option>
            </SelectInput>
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}
