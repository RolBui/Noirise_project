import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ChefHat,
  Eye,
  EyeOff,
  Printer,
  Search,
  X,
  RotateCw,
  RotateCcw,
  Flame,
  CheckCircle2,
  Check,
  CheckCheck,
  Clock,
  FileText,
  LayoutGrid,
  ChevronDown,
} from "lucide-react";
import {
  AccountMenu,
  ActionButton,
  Field,
  IconButton,
  LoginShell,
  TextInput,
} from "@kitchenflow/ui";
import { toast } from "react-toastify";
import {
  getAccessToken,
  getKitchenBootstrap,
  me,
  login,
  logout,
  markKitchenTicketPrinted,
  markKitchenTicketUnprinted,
  type AuthUser,
  type KitchenStation,
  type KitchenTicket,
} from "./api";

function hasPermission(user: AuthUser, permission: string) {
  return user.role === "admin" || user.permissions?.includes(permission) === true;
}

type TabView = "order" | "history";

function formatClock(value: string) {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "00:00";
  }
}

function formatFullTime(value: string) {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function elapsedMinutesLabel(minutes: number) {
  if (minutes < 1) return "Vừa nhận";
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return `${hours}h ${remaining}m`;
}

function formatTicketSeq(ticketNo: string | number): string {
  if (typeof ticketNo === "number") return `${ticketNo}`;
  const numPart = ticketNo.replace(/\D/g, "");
  if (numPart) {
    const parsed = parseInt(numPart, 10);
    return `${parsed}`;
  }
  return `${ticketNo}`;
}

// Chốt thời gian chế biến khi đơn đã in (Lịch sử bếp)
function getTicketDurationMinutes(ticket: KitchenTicket): number {
  if (ticket.print_status === "printed") {
    const endStr = ticket.printed_at || ticket.updated_at;
    if (endStr && ticket.opened_at) {
      const start = new Date(ticket.opened_at).getTime();
      const end = new Date(endStr).getTime();
      if (!isNaN(start) && !isNaN(end) && end >= start) {
        return Math.max(0, Math.round((end - start) / 60000));
      }
    }
  }
  return ticket.elapsed_minutes;
}

function useColumnCount() {
  const [columnCount, setColumnCount] = useState(6);

  useEffect(() => {
    function updateCols() {
      const width = window.innerWidth;
      if (width >= 1600) setColumnCount(6);
      else if (width >= 1300) setColumnCount(5);
      else if (width >= 1000) setColumnCount(4);
      else if (width >= 700) setColumnCount(3);
      else setColumnCount(2);
    }
    updateCols();
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, []);

  return columnCount;
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessError, setAccessError] = useState("");
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>("all");
  const [isStationMenuOpen, setIsStationMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabView>("order");
  const [selectedDishFilter, setSelectedDishFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<KitchenTicket | null>(null);
  const [printTicket, setPrintTicket] = useState<KitchenTicket | null>(null);
  const [printingTicketId, setPrintingTicketId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    void me()
      .then(async (response) => {
        if (!hasPermission(response.user, "kitchen.use")) {
          await logout();
          if (!cancelled) {
            setAccessError(
              "Tài khoản này chưa được cấp quyền sử dụng màn hình bếp.",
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

  useEffect(() => {
    if (!error) return;
    toast.error(error);
    setError(null);
  }, [error]);

  // Monitor network connectivity
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Polling kitchen bootstrap data from Backend API
  const loadKitchen = useCallback(async (showLoading = false) => {
    if (!getAccessToken()) return;
    if (showLoading) setIsLoading(true);
    try {
      const data = await getKitchenBootstrap();
      setTickets(data.tickets || []);
      setStations(data.stations || []);
      setError(null);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể tải danh sách đơn bếp.",
      );
      if (!getAccessToken()) setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || !hasPermission(user, "kitchen.use")) return undefined;
    void loadKitchen(true);
    const timer = window.setInterval(() => void loadKitchen(), 4000);
    return () => window.clearInterval(timer);
  }, [loadKitchen, user]);

  // Separate active orders vs printed history
  const activeTickets = useMemo(
    () => tickets.filter((t) => t.print_status !== "printed"),
    [tickets],
  );

  const historyTickets = useMemo(
    () => tickets.filter((t) => t.print_status === "printed"),
    [tickets],
  );

  // Lọc chỉ giữ các trạm bếp chế biến (loại bỏ Quầy bar và Expo)
  const kitchenStations = useMemo(
    () =>
      stations.filter(
        (st) =>
          st.station_type !== "beverage" &&
          st.station_type !== "expo" &&
          !st.name.toLowerCase().includes("bar") &&
          !st.name.toLowerCase().includes("expo") &&
          !st.code.toLowerCase().includes("bar") &&
          !st.code.toLowerCase().includes("expo"),
      ),
    [stations],
  );

  const currentStationName = useMemo(() => {
    if (selectedStationId === "all") return "Tất cả trạm bếp";
    const st = kitchenStations.find((s) => s.id === selectedStationId);
    return st ? st.name : "Tất cả trạm bếp";
  }, [selectedStationId, kitchenStations]);

  // Compute pending dishes count for the filter chips row
  const dishFilterOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    activeTickets.forEach((ticket) => {
      ticket.items.forEach((item) => {
        const name = item.item_name.trim();
        counts[name] = (counts[name] || 0) + item.quantity;
      });
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [activeTickets]);



  // Filtered tickets displayed on the board
  const displayedTickets = useMemo(() => {
    const source = activeTab === "order" ? activeTickets : historyTickets;
    const q = searchQuery.trim().toLowerCase();

    return source.filter((ticket) => {
      // Station filter
      if (selectedStationId !== "all") {
        const hasStationItem = ticket.items.some(
          (item) => item.station_id === selectedStationId,
        );
        if (!hasStationItem) return false;
      }

      // Dish chip filter
      if (selectedDishFilter !== "all") {
        const hasDish = ticket.items.some(
          (item) => item.item_name.trim().toLowerCase() === selectedDishFilter.toLowerCase(),
        );
        if (!hasDish) return false;
      }

      // Search query
      if (q) {
        const matchesQuery =
          ticket.ticket_no.toLowerCase().includes(q) ||
          ticket.table_name.toLowerCase().includes(q) ||
          (ticket.note && ticket.note.toLowerCase().includes(q)) ||
          ticket.items.some(
            (item) =>
              item.item_name.toLowerCase().includes(q) ||
              (item.note && item.note.toLowerCase().includes(q)),
          );
        if (!matchesQuery) return false;
      }

      return true;
    });
  }, [
    activeTab,
    activeTickets,
    historyTickets,
    selectedStationId,
    selectedDishFilter,
    searchQuery,
  ]);

  // Chia vé theo các cột độc lập (Masonry layout: ngắn ra form ngắn, dài ra form dài)
  const columnCount = useColumnCount();

  const ticketColumns = useMemo(() => {
    const cols: KitchenTicket[][] = Array.from(
      { length: columnCount },
      () => [],
    );
    displayedTickets.forEach((ticket, idx) => {
      cols[idx % columnCount].push(ticket);
    });
    return cols;
  }, [displayedTickets, columnCount]);

  // Print slip handler
  const handlePrint = async (ticket: KitchenTicket) => {
    setPrintingTicketId(ticket.id);
    setPrintTicket(ticket);
    setError(null);
    try {
      // Đợi DOM render xong PrintSheet và browser kịp nạp bố cục in
      await new Promise<void>((resolve) => setTimeout(resolve, 150));
      window.print();
      const updated = await markKitchenTicketPrinted(ticket.id);
      setTickets((current) =>
        current.map((t) => (t.id === updated.id ? updated : t)),
      );
      if (selectedTicket?.id === updated.id) {
        setSelectedTicket(updated);
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể cập nhật trạng thái in của đơn.",
      );
    } finally {
      setPrintTicket(null);
      setPrintingTicketId(null);
    }
  };

  // Trạng thái từng món đã nấu/ra món (lưu trong localStorage để polling không bị mất)
  const [servedItemIds, setServedItemIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem("kds_served_item_ids");
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  });

  const handleToggleServeItem = useCallback((itemId: string) => {
    setServedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      try {
        localStorage.setItem(
          "kds_served_item_ids",
          JSON.stringify(Array.from(next)),
        );
      } catch {}
      return next;
    });
  }, []);

  const handleServeAll = useCallback(
    async (ticket: KitchenTicket) => {
      // Đánh dấu tất cả món trong phiếu là đã ra
      setServedItemIds((prev) => {
        const next = new Set(prev);
        ticket.items.forEach((item) => next.add(item.id));
        try {
          localStorage.setItem(
            "kds_served_item_ids",
            JSON.stringify(Array.from(next)),
          );
        } catch {}
        return next;
      });
      // Hoàn tất và in phiếu chuyển sang Lịch sử bếp
      await handlePrint(ticket);
    },
    [handlePrint],
  );

  // Revert ticket from printed/history back to pending
  const handleUnprint = async (ticket: KitchenTicket) => {
    setError(null);
    try {
      const updated = await markKitchenTicketUnprinted(ticket.id);
      setTickets((current) =>
        current.map((t) => (t.id === updated.id ? updated : t)),
      );
      // Gỡ trạng thái đã ra món của các món trong phiếu này
      setServedItemIds((prev) => {
        const next = new Set(prev);
        ticket.items.forEach((item) => next.delete(item.id));
        try {
          localStorage.setItem(
            "kds_served_item_ids",
            JSON.stringify(Array.from(next)),
          );
        } catch {}
        return next;
      });
      if (selectedTicket?.id === updated.id) {
        setSelectedTicket(updated);
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Không thể chuyển đơn về trạng thái chưa nấu.",
      );
    }
  };

  const handleLogout = async () => {
    await logout();
    setAccessError("");
    setUser(null);
    setTickets([]);
  };

  const handleLogin = async (authenticatedUser: AuthUser) => {
    if (!hasPermission(authenticatedUser, "kitchen.use")) {
      await logout();
      throw new Error(
        "Tài khoản này chưa được cấp quyền sử dụng màn hình bếp.",
      );
    }
    setAccessError("");
    setUser(authenticatedUser);
    toast.success("Đăng nhập thành công.");
  };

  if (!user) {
    return <LoginScreen initialError={accessError} onLogin={handleLogin} />;
  }

  return (
    <div className={`kds-app ${isDarkMode ? "dark-theme" : ""}`}>
      {/* 1. UNIFIED HEADER (Khối Header liền mạch, chia bố cục thành 2 phần) */}
      <header className="kds-header-unified">
        <div className="kds-topbar">
          <div className="kds-topbar-left">
            <img
              className="kds-header-logo"
              src="/image/logo_icon1.png"
              alt="Logo"
            />
            {/* Screen Tabs (Order vs Lịch sử bếp) - Vuông vức, chia 2 ô, không số */}
            <nav className="kds-nav-tabs" role="tablist" aria-label="Bộ lọc phiếu">
              <button
                className={`kds-nav-tab ${activeTab === "order" ? "active" : ""}`}
                onClick={() => setActiveTab("order")}
                type="button"
                role="tab"
                aria-selected={activeTab === "order"}
              >
                <Flame size={15} />
                <span>Order</span>
              </button>
              <button
                className={`kds-nav-tab ${activeTab === "history" ? "active" : ""}`}
                onClick={() => setActiveTab("history")}
                type="button"
                role="tab"
                aria-selected={activeTab === "history"}
              >
                <CheckCircle2 size={15} />
                <span>Lịch sử bếp</span>
              </button>
            </nav>
          </div>

          {/* Search */}
          <div className="kds-topbar-center">
            <Search size={15} className="kds-search-icon" />
            <input
              className="kds-search-input"
              type="text"
              placeholder="Tìm bàn, mã phiếu, món..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm đơn bếp"
            />
          </div>

          {/* Right Info & Actions - Vuông vức đồng bộ với Order / Lịch sử bếp */}
          <div className="kds-topbar-right">
            {kitchenStations.length > 0 && (
              <div className="kds-station-wrapper">
                <button
                  type="button"
                  className={`kds-topbar-tab kds-station-btn ${isStationMenuOpen ? "open" : ""}`}
                  onClick={() => setIsStationMenuOpen((prev) => !prev)}
                  aria-expanded={isStationMenuOpen}
                  aria-haspopup="listbox"
                  title="Chọn trạm bếp"
                >
                  <span>{currentStationName}</span>
                  <ChevronDown
                    size={16}
                    className={`kds-station-arrow ${isStationMenuOpen ? "open" : ""}`}
                  />
                </button>

                {isStationMenuOpen && (
                  <>
                    <div
                      className="kds-dropdown-backdrop"
                      onClick={() => setIsStationMenuOpen(false)}
                    />
                    <div className="kds-station-menu" role="listbox">
                      <button
                        type="button"
                        className={`kds-station-item ${selectedStationId === "all" ? "active" : ""}`}
                        onClick={() => {
                          setSelectedStationId("all");
                          setIsStationMenuOpen(false);
                        }}
                        role="option"
                        aria-selected={selectedStationId === "all"}
                      >
                        <span>Tất cả trạm bếp</span>
                        {selectedStationId === "all" && <Check size={14} strokeWidth={2.5} />}
                      </button>
                      {kitchenStations.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          className={`kds-station-item ${selectedStationId === st.id ? "active" : ""}`}
                          onClick={() => {
                            setSelectedStationId(st.id);
                            setIsStationMenuOpen(false);
                          }}
                          role="option"
                          aria-selected={selectedStationId === st.id}
                        >
                          <span>{st.name}</span>
                          {selectedStationId === st.id && <Check size={14} strokeWidth={2.5} />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Toggle Chế độ tối - Vuông vức đồng bộ */}
            {(user.role === "admin" || (user.workspaces?.length ?? 0) > 1) && (
              <button
                type="button"
                className="kds-topbar-tab"
                onClick={() => window.location.assign("/workspace")}
                title="Đổi hệ thống"
              >
                <LayoutGrid size={16} />
                <span>Hệ thống</span>
              </button>
            )}

            {/* Toggle Chế độ tối - Vuông vức đồng bộ */}
            <label className="kds-topbar-tab kds-darkmode-tab" title="Chuyển chế độ giao diện">
              <input
                type="checkbox"
                checked={isDarkMode}
                onChange={(e) => setIsDarkMode(e.target.checked)}
              />
              <span className="kds-darkmode-slider" />
              <span>Chế độ tối</span>
            </label>

            <AccountMenu
              avatarText={user.fullName
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase()}
              email={user.email}
              name={user.fullName}
              onLogout={() => void handleLogout()}
              roleLabel={user.roleLabel}
            />
          </div>
        </div>

        {/* Dải thống kê và lọc món: text thuần "Đã nấu", "Chưa nấu" không bọc khung + các chip món */}
        <div className="kds-filters" aria-label="Thống kê và lọc món">
          <span className="kds-stat-text">
            Đã nấu: <strong>{historyTickets.length}</strong>
          </span>
          <span className="kds-stat-text">
            Chưa nấu: <strong>{activeTickets.length}</strong>
          </span>

          {dishFilterOptions.map(({ name, count }) => (
            <button
              key={name}
              className={`kds-filter-chip ${selectedDishFilter === name ? "active" : ""}`}
              onClick={() =>
                setSelectedDishFilter(selectedDishFilter === name ? "all" : name)
              }
              type="button"
            >
              <span>{name}</span>
              <span className="chip-count-text">{count}</span>
            </button>
          ))}
        </div>
      </header>

      {/* 3. TICKET BOARD (GRID RESPONSIVE 6/5/4/3 COLUMNS) */}
      <main className="kds-board">
        {isLoading && tickets.length === 0 ? (
          <div className="kds-board-empty">
            <RotateCw size={36} className="spin" color="currentColor" />
            <h3>Đang tải danh sách phiếu bếp...</h3>
            <p>Vui lòng đợi trong giây lát</p>
          </div>
        ) : displayedTickets.length === 0 ? (
          <div className="kds-board-empty">
            <ChefHat size={44} color="currentColor" />
            <h3>
              {searchQuery || selectedDishFilter !== "all"
                ? "Không tìm thấy phiếu bếp phù hợp với bộ lọc"
                : activeTab === "order"
                  ? "Bếp hiện chưa có phiếu order mới nào"
                  : "Chưa có phiếu nào trong lịch sử đã in"}
            </h3>
            <p>Khi quầy thu ngân gửi order, phiếu sẽ xuất hiện tức thời tại đây.</p>
          </div>
        ) : (
          <div className="kds-board-columns">
            {ticketColumns.map((colTickets, colIdx) => (
              <div key={colIdx} className="kds-column">
                {colTickets.map((ticket) => (
                  <KitchenTicketCard
                    key={ticket.id}
                    ticket={ticket}
                    onPrint={() => void handlePrint(ticket)}
                    onUnprint={() => void handleUnprint(ticket)}
                    onToggleServeItem={handleToggleServeItem}
                    onServeAll={() => void handleServeAll(ticket)}
                    servedItemIds={servedItemIds}
                    isPrinting={printingTicketId === ticket.id}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* 4. DETAIL MODAL */}
      {selectedTicket && (
        <TicketDetailModal
          ticket={selectedTicket}
          onClose={() => setSelectedTicket(null)}
          onPrint={() => void handlePrint(selectedTicket)}
          onUnprint={() => void handleUnprint(selectedTicket)}
          isPrinting={printingTicketId === selectedTicket.id}
        />
      )}

      {/* 5. HIDDEN PRINT SHEET (80mm KOT) */}
      {printTicket && <PrintSheet ticket={printTicket} />}
    </div>
  );
}

// ============================================================================
// KITCHEN TICKET CARD COMPONENT
// ============================================================================
function KitchenTicketCard({
  ticket,
  onPrint,
  onUnprint,
  onToggleServeItem,
  onServeAll,
  servedItemIds,
  isPrinting,
}: {
  ticket: KitchenTicket;
  onPrint: () => void;
  onUnprint?: () => void;
  onToggleServeItem: (itemId: string) => void;
  onServeAll: () => void;
  servedItemIds: Set<string>;
  isPrinting: boolean;
}) {
  const isUrgent = ticket.priority === "urgent";
  const isPrinted = ticket.print_status === "printed";
  const displayMinutes = getTicketDurationMinutes(ticket);
  // Chỉ cảnh báo trễ (đỏ) cho các đơn ĐANG CHỜ (Order). Đơn đã in (Lịch sử) đã hoàn tất nên không báo trễ.
  const isLate = !isPrinted && displayMinutes >= 10;
  const allServed =
    ticket.items.length > 0 &&
    ticket.items.every((it) => servedItemIds.has(it.id));

  return (
    <article
      className={`kds-ticket ${isUrgent ? "urgent" : ""} ${isLate ? "late" : ""}`}
    >
      {/* Badge Top Left */}
      <span
        className={`kds-ticket-badge ${isUrgent ? "urgent" : ""} ${isPrinted ? "printed" : ""}`}
      >
        {isUrgent ? "ƯU TIÊN" : isPrinted ? "ĐÃ IN" : "NEW"}
      </span>

      {/* Header Vàng (Khung vàng trên) */}
      <header className="kds-ticket-head">
        <div className="kds-ticket-head-left">
          <div className="kds-ticket-table">
            {ticket.table_name || "Khách mang về"}
          </div>
        </div>
        <div className="kds-ticket-head-right">
          <span className="kds-ticket-no">{formatTicketSeq(ticket.ticket_no)}</span>
        </div>
      </header>

      {/* Body Thân Nền Trắng (Phần Danh Sách Món Ăn) */}
      <div className="kds-ticket-body">
        {ticket.items.map((item) => {
          const isItemServed = servedItemIds.has(item.id) || isPrinted;
          return (
            <div
              className={`kds-ticket-item ${isItemServed ? "served" : ""}`}
              key={item.id}
            >
              {/* Cột trái: Tên món */}
              <div className="kds-ticket-name-wrap">
                <div className="kds-ticket-name-text">
                  <span className="kds-ticket-name">{item.item_name}</span>
                  {item.note && (
                    <span className="kds-ticket-modifier">• {item.note}</span>
                  )}
                </div>
              </div>

              {/* Cột giữa: Số lượng thuần */}
              <div className="kds-ticket-qty-col">
                <span className="kds-ticket-qty-num">{item.quantity}</span>
              </div>

              {/* Cột phải: Text Ra món */}
              <div className="kds-ticket-action-col">
                <button
                  type="button"
                  className={`kds-btn-serve-item ${isItemServed ? "served" : ""}`}
                  onClick={() => onToggleServeItem(item.id)}
                  title={
                    isItemServed
                      ? "Bấm để hoàn lại Chưa ra món"
                      : "Bấm xác nhận Ra món"
                  }
                >
                  {isItemServed ? (
                    <>
                      <Check size={12} strokeWidth={2.5} />
                      <span>Đã ra</span>
                    </>
                  ) : (
                    <span>Ra món</span>
                  )}
                </button>
              </div>
            </div>
          );
        })}

        {ticket.note && (
          <div className="kds-ticket-note">
            <FileText size={12} />
            <span>Lưu ý: {ticket.note}</span>
          </div>
        )}
      </div>

      {/* Footer Dưới Cùng (Phần Ghi Chú & Thời Gian) */}
      <footer className="kds-ticket-footer">
        <div className="kds-ticket-footer-left">
          <div
            className={`kds-ticket-wait-time ${isLate ? "late" : ""}`}
            title={
              isPrinted
                ? ticket.printed_at
                  ? `In lúc ${formatClock(ticket.printed_at)} (Thời gian làm: ${displayMinutes}m)`
                  : `Thời gian chế biến: ${displayMinutes}m`
                : `Thời gian chờ: ${displayMinutes}m`
            }
          >
            <Clock size={13} />
            <span>{displayMinutes}m</span>
          </div>
        </div>

        <div className="kds-ticket-footer-actions">
          {isPrinted && onUnprint ? (
            <button
              className="kds-ticket-action-btn unprint"
              onClick={onUnprint}
              type="button"
              title="Đưa đơn quay lại mục Chưa nấu"
            >
              <RotateCcw size={13} />
              <span>Chưa nấu</span>
            </button>
          ) : null}

          <button
            className={`kds-ticket-action-btn main-action ${isPrinted ? "printed" : allServed ? "ready" : ""}`}
            onClick={isPrinted ? onPrint : onServeAll}
            disabled={isPrinting}
            type="button"
            title={
              isPrinted
                ? "In lại phiếu bếp"
                : "Ra hết món & In phiếu"
            }
          >
            {isPrinted ? (
              <>
                <Printer size={13} />
                <span>In lại</span>
              </>
            ) : (
              <>
                <CheckCheck size={14} />
                <span>{isPrinting ? "Đang in..." : "Ra hết"}</span>
              </>
            )}
          </button>
        </div>
      </footer>
    </article>
  );
}

// ============================================================================
// DETAIL MODAL COMPONENT
// ============================================================================
function TicketDetailModal({
  ticket,
  onClose,
  onPrint,
  onUnprint,
  isPrinting,
}: {
  ticket: KitchenTicket;
  onClose: () => void;
  onPrint: () => void;
  onUnprint?: () => void;
  isPrinting: boolean;
}) {
  return (
    <div
      className="kds-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ticket-title"
    >
      <div className="kds-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="kds-modal-head">
          <div>
            <h2 className="kds-modal-title" id="modal-ticket-title">
              {ticket.table_name || "Mang về"} · #{ticket.ticket_no}
            </h2>
            <p className="kds-modal-sub">
              {ticket.print_status === "printed" ? (
                <>
                  Nhận lúc {formatFullTime(ticket.opened_at)} · Đã in lúc{" "}
                  {ticket.printed_at ? formatFullTime(ticket.printed_at) : formatClock(ticket.updated_at)}{" "}
                  (hoàn tất trong {getTicketDurationMinutes(ticket)}m)
                </>
              ) : (
                <>
                  Nhận lúc {formatFullTime(ticket.opened_at)} ({elapsedMinutesLabel(ticket.elapsed_minutes)} trước)
                </>
              )}
            </p>
          </div>
          <button
            className="kds-modal-close"
            onClick={onClose}
            type="button"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </header>

        <div className="kds-modal-body">
          <div className="kds-modal-meta-grid">
            <div className="kds-modal-meta-item">
              <span className="kds-modal-meta-label">Loại phục vụ</span>
              <span className="kds-modal-meta-val">
                {ticket.order_type === "dine_in"
                  ? "Tại bàn"
                  : ticket.order_type === "takeaway"
                    ? "Mang đi"
                    : "Giao hàng"}
              </span>
            </div>
            <div className="kds-modal-meta-item">
              <span className="kds-modal-meta-label">Người gửi order</span>
              <span className="kds-modal-meta-val">{ticket.created_by || "Quầy thu ngân"}</span>
            </div>
            <div className="kds-modal-meta-item">
              <span className="kds-modal-meta-label">Trạng thái in</span>
              <span className="kds-modal-meta-val">
                {ticket.print_status === "printed" ? "Đã in phiếu" : "Chưa in"}
              </span>
            </div>
            <div className="kds-modal-meta-item">
              <span className="kds-modal-meta-label">Số lần in</span>
              <span className="kds-modal-meta-val">{ticket.print_count} lần</span>
            </div>
          </div>

          <div>
            <h4
              style={{
                margin: "0 0 8px 0",
                fontSize: "14px",
                fontWeight: 700,
                color: "var(--kds-text-strong)",
              }}
            >
              Danh sách món cần làm ({ticket.items.reduce((s, i) => s + i.quantity, 0)} món)
            </h4>
            <div className="kds-modal-item-list">
              {ticket.items.map((item) => (
                <div className="kds-modal-item-row" key={item.id}>
                  <span
                    style={{
                      fontSize: "15px",
                      fontWeight: 700,
                      color: "var(--kds-text-strong)",
                      minWidth: "32px",
                    }}
                  >
                    {item.quantity}×
                  </span>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                    <span
                      style={{
                        fontSize: "14.5px",
                        fontWeight: 600,
                        color: "var(--kds-text-strong)",
                      }}
                    >
                      {item.item_name}
                    </span>
                    {item.note && (
                      <span
                        style={{
                          fontSize: "12.5px",
                          fontWeight: 500,
                          color: "#b91c1c",
                          marginTop: "2px",
                        }}
                      >
                        Ghi chú: {item.note}
                      </span>
                    )}
                    {item.station_name && (
                      <span style={{ fontSize: "11px", color: "var(--kds-text-muted)" }}>
                        Trạm: {item.station_name}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {ticket.note && (
            <div className="kds-ticket-note" style={{ fontSize: "13px", padding: "8px 12px" }}>
              <strong>Lưu ý đặc biệt cho đơn:</strong> {ticket.note}
            </div>
          )}

          {ticket.printed_at && (
            <p style={{ margin: 0, fontSize: "12px", color: "var(--kds-text-muted)" }}>
              In gần nhất lúc {formatFullTime(ticket.printed_at)} bởi{" "}
              {ticket.last_printed_by || "nhân viên bếp"}.
            </p>
          )}
        </div>

        <footer className="kds-modal-foot">
          <button className="kds-btn-secondary" onClick={onClose} type="button">
            Đóng
          </button>
          {ticket.print_status === "printed" && onUnprint && (
            <button
              className="kds-btn-secondary"
              onClick={() => {
                onUnprint();
                onClose();
              }}
              type="button"
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <RotateCcw size={15} />
              <span>Chuyển về Chưa nấu</span>
            </button>
          )}
          <button
            className="kds-btn-primary"
            onClick={onPrint}
            disabled={isPrinting}
            type="button"
          >
            <Printer size={16} />
            <span>
              {isPrinting
                ? "Đang in..."
                : ticket.print_status === "printed"
                  ? "In lại phiếu KOT"
                  : "In phiếu bếp (KOT)"}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}

// ============================================================================
// PRINT SHEET (PHIẾU MÓN - BẾP & TIẾP THỰC KẸP DƯỚI ĐĨA)
// ============================================================================
function PrintSheet({ ticket }: { ticket: KitchenTicket }) {
  const printTime = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const printDate = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(new Date());

  // Trích xuất Khu từ tên bàn nếu có (ví dụ "Khu A - Bàn 1" -> "A")
  const areaName = ticket.table_name && ticket.table_name.toLowerCase().includes("khu")
    ? ticket.table_name.replace(/khu/i, "").trim().split(/[\s-]+/)[0].toUpperCase()
    : "A";

  // Máy in nhiệt 80 mm dùng cuộn giấy liên tục. Đặt chiều cao vừa đủ theo
  // nội dung để không kéo thừa cả một đoạn giấy 200 mm sau phiếu ngắn.
  const itemHeight = ticket.items.reduce((total, item) => {
    const nameLines = Math.max(1, Math.ceil(item.item_name.length / 28));
    const noteLines = item.note ? Math.max(1, Math.ceil(item.note.length / 31)) : 0;
    return total + 5 + nameLines * 5 + noteLines * 4;
  }, 0);
  const paperHeightMm = Math.min(180, Math.max(64, 43 + itemHeight + (ticket.note ? 8 : 0)));

  return (
    <>
      <style media="print">{`@page { size: 80mm ${paperHeightMm}mm; margin: 0; }`}</style>
      <section className="print-sheet">
      <div className="print-brand">NOIRISE</div>
      <div className="print-title">PHIẾU MÓN</div>

      <div className="print-meta-grid">
        <div className="print-meta-row">
          <span>Khu: <strong>{areaName}</strong></span>
          <span>Giờ in: {printTime}</span>
        </div>
        <div className="print-meta-row">
          <span>Bàn: <strong className="print-table-highlight">{ticket.table_name || "Mang về"}</strong></span>
          <span>Ngày: {printDate}</span>
        </div>
      </div>

      <div className="print-divider" />

      <div className="print-items-table">
        <div className="print-items-head">
          <span>Tên món</span>
          <span>SL</span>
        </div>

        <div className="print-items-body">
          {ticket.items.map((item) => (
            <div key={item.id} className="print-item-entry">
              <div className="print-item-line">
                <span className="print-item-name">{item.item_name}</span>
                <span className="print-item-qty">{item.quantity}</span>
              </div>
              {item.note && (
                <div className="print-item-note">- Ghi chú: {item.note}</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {ticket.note && (
        <>
          <div className="print-divider" />
          <div className="print-general-note">* {ticket.note}</div>
        </>
      )}
      </section>
    </>
  );
}

// ============================================================================
// LOGIN SCREEN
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  useEffect(() => {
    setError(initialError ?? null);
  }, [initialError]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      await onLogin(await login(email, password));
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Đăng nhập thất bại.",
      );
    } finally {
      setIsSubmitting(false);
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
            id="kds-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Nhập tài khoản hoặc email"
            className="kf-login-input"
          />
        </Field>

        <Field label="Mật khẩu" className="kf-login-field">
          <div className="kf-login-password-wrap">
            <TextInput
              id="kds-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
          <div className="kf-login-error" role="alert">
            {error}
          </div>
        )}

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
