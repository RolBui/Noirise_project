import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionButton,
  Field,
  FormGrid,
  Modal,
  SelectInput,
  TextAreaInput,
  TextInput,
} from "@kitchenflow/ui";
import {
  ArrowRightLeft,
  ChevronDown,
  Clock,
  Filter,
  LayoutGrid,
  List,
  MapPin,
  Minus,
  PencilRuler,
  Plus,
  Search,
  Users,
} from "lucide-react";
import type {
  PosDiningArea,
  PosDiningTable,
  PosTableStatus,
} from "../../api";
import {
  FloorPlanCanvas,
  type FloorPlanSaveInput,
} from "./FloorPlanCanvas";
import { TableDetailPanel } from "./TableDetailPanel";
import { formatVietnamTime } from "../../date-time";

interface TableManagementViewProps {
  areas: PosDiningArea[];
  tables: PosDiningTable[];
  canManageShiftTables: boolean;
  working: boolean;
  onRefresh: () => Promise<void>;
  onCreateArea: (name: string) => Promise<void>;
  onOpenAddTable: () => void;
  onEditTableInfo: (table: PosDiningTable) => void;
  onOpenTable: (
    table: PosDiningTable,
    payload: {
      guest_count: number;
      guest_name?: string;
      guest_phone?: string;
      note?: string;
    },
  ) => Promise<void>;
  onReserveTable: (
    table: PosDiningTable,
    payload: {
      guest_count: number;
      guest_name: string;
      guest_phone?: string;
      note?: string;
    },
  ) => Promise<void>;
  onCheckinReservedTable: (table: PosDiningTable) => Promise<void>;
  onQuickStartOrder: (table: PosDiningTable) => Promise<void>;
  onSelectForOrdering: (table: PosDiningTable) => void;
  onAdjustGuests: (table: PosDiningTable, delta: number) => Promise<void>;
  onTransferTable: (
    sourceTable: PosDiningTable,
    targetTableId: string,
  ) => Promise<void>;
  onRequestPayment: (table: PosDiningTable) => Promise<void>;
  onResumeOrdering: (table: PosDiningTable) => Promise<void>;
  onOpenCheckout: (table: PosDiningTable) => Promise<void>;
  onCheckoutTable: (table: PosDiningTable) => Promise<void>;
  onCancelEmptyTable: (table: PosDiningTable) => Promise<void>;
  onMarkCleaned: (table: PosDiningTable) => Promise<void>;
  onToggleServiceActive: (
    table: PosDiningTable,
    active: boolean,
  ) => Promise<void>;
  onSaveAreaLayout: (
    areaId: string,
    payload: FloorPlanSaveInput,
  ) => Promise<void>;
}

type ViewMode = "floor" | "list";
type TableFilter = "all" | PosTableStatus;

const STATUS_FILTERS: Array<{ value: TableFilter; label: string }> = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "available", label: "Trống" },
  { value: "occupied", label: "Đang phục vụ" },
  { value: "payment_pending", label: "Chờ thanh toán" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "cleaning", label: "Chờ dọn" },
  { value: "disabled", label: "Tạm khóa" },
];

const STATUS_BADGE_LABELS: Record<PosTableStatus, string> = {
  available: "Bàn trống",
  occupied: "Đang phục vụ",
  payment_pending: "Đang chờ thanh toán",
  paid: "Đã thanh toán",
  cleaning: "Đang chờ dọn bàn",
  reserved: "Đã đặt bàn",
  disabled: "Tạm khóa",
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLocaleLowerCase("vi-VN");
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function defaultReservationDateTime() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}T19:00`;
}

function formatReservationDateTime(value: string) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

export function TableManagementView({
  areas,
  tables,
  canManageShiftTables,
  working,
  onRefresh,
  onCreateArea,
  onOpenAddTable,
  onEditTableInfo,
  onOpenTable,
  onReserveTable,
  onCheckinReservedTable,
  onQuickStartOrder,
  onSelectForOrdering,
  onAdjustGuests,
  onTransferTable,
  onRequestPayment,
  onResumeOrdering,
  onOpenCheckout,
  onCheckoutTable,
  onCancelEmptyTable,
  onMarkCleaned,
  onToggleServiceActive,
  onSaveAreaLayout,
}: TableManagementViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("floor");
  const [selectedAreaId, setSelectedAreaId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<TableFilter>("all");
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [areaMenuOpen, setAreaMenuOpen] = useState(false);

  const areaDropdownRef = useRef<HTMLDivElement | null>(null);
  const statusDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        areaMenuOpen &&
        areaDropdownRef.current &&
        target &&
        !areaDropdownRef.current.contains(target)
      ) {
        setAreaMenuOpen(false);
      }
      if (
        statusMenuOpen &&
        statusDropdownRef.current &&
        target &&
        !statusDropdownRef.current.contains(target)
      ) {
        setStatusMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAreaMenuOpen(false);
        setStatusMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [areaMenuOpen, statusMenuOpen]);

  const [selectedTableId, setSelectedTableId] = useState<string>("");
  const [editLayoutMode, setEditLayoutMode] = useState(false);

  const [openModalTable, setOpenModalTable] = useState<PosDiningTable | null>(
    null,
  );
  const [openForm, setOpenForm] = useState({
    guest_count: 2,
    note: "",
  });

  const [reserveModalTable, setReserveModalTable] =
    useState<PosDiningTable | null>(null);
  const [reserveForm, setReserveForm] = useState({
    guest_count: 2,
    guest_name: "",
    guest_phone: "",
    arrival_time: defaultReservationDateTime(),
    note: "",
  });

  const [transferSourceTable, setTransferSourceTable] =
    useState<PosDiningTable | null>(null);
  const [transferTargetId, setTransferTargetId] = useState<string>("");

  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [newAreaName, setNewAreaName] = useState("Sảnh chính");

  useEffect(() => {
    if (
      selectedAreaId !== "all" &&
      !areas.some((area) => area.id === selectedAreaId)
    ) {
      setSelectedAreaId("all");
    }
  }, [areas, selectedAreaId]);

  useEffect(() => {
    if (selectedTableId && !tables.some((t) => t.id === selectedTableId)) {
      setSelectedTableId("");
    }
  }, [selectedTableId, tables]);

  const activeAreas = useMemo(() => {
    if (selectedAreaId === "all") return areas;
    return areas.filter((a) => a.id === selectedAreaId);
  }, [areas, selectedAreaId]);

  const filteredTables = useMemo(() => {
    const query = normalizeText(searchQuery.trim());
    return tables.filter((table) => {
      if (selectedAreaId !== "all" && table.area_id !== selectedAreaId) {
        return false;
      }
      if (statusFilter !== "all" && table.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        normalizeText(table.name).includes(query) ||
        normalizeText(table.code).includes(query) ||
        normalizeText(table.area_name).includes(query)
      );
    });
  }, [tables, selectedAreaId, statusFilter, searchQuery]);

  const matchingIdSet = useMemo(() => {
    const hasFilter =
      statusFilter !== "all" || searchQuery.trim().length > 0;
    if (!hasFilter) return undefined;
    return new Set(filteredTables.map((t) => t.id));
  }, [filteredTables, searchQuery, statusFilter]);

  const summary = useMemo(() => {
    const activeTables = tables.filter((t) => t.status !== "disabled");
    const availableCount = activeTables.filter(
      (t) => t.status === "available",
    ).length;
    const occupiedCount = activeTables.filter(
      (t) => t.status === "occupied",
    ).length;
    const billingCount = activeTables.filter(
      (t) => t.status === "payment_pending" || t.status === "paid",
    ).length;
    const currentGuests = activeTables.reduce(
      (acc, t) => acc + (t.guest_count || 0),
      0,
    );
    const totalCapacity = activeTables.reduce(
      (acc, t) => acc + t.capacity,
      0,
    );
    return {
      activeCount: activeTables.length,
      availableCount,
      occupiedCount,
      billingCount,
      currentGuests,
      totalCapacity,
    };
  }, [tables]);

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? null,
    [tables, selectedTableId],
  );

  const editingArea = useMemo(() => {
    if (!editLayoutMode) return null;
    if (selectedAreaId !== "all") {
      return areas.find((a) => a.id === selectedAreaId) ?? areas[0] ?? null;
    }
    return areas[0] ?? null;
  }, [areas, editLayoutMode, selectedAreaId]);

  const handleEnterEditLayout = () => {
    if (!areas.length) return;
    if (selectedAreaId === "all") {
      setSelectedAreaId(areas[0].id);
    }
    setViewMode("floor");
    setEditLayoutMode(true);
  };

  const handleOpenTableClick = (table: PosDiningTable) => {
    setOpenForm({
      guest_count: Math.min(2, Math.max(1, table.capacity)),
      note: "",
    });
    setOpenModalTable(table);
  };

  const handleSubmitOpenTable = async (event: FormEvent) => {
    event.preventDefault();
    if (!openModalTable) return;
    await onOpenTable(openModalTable, {
      guest_count: openForm.guest_count,
      note: openForm.note.trim() || undefined,
    });
    setOpenModalTable(null);
  };

  const handleReserveTableClick = (table: PosDiningTable) => {
    setReserveForm({
      guest_count: Math.min(2, Math.max(1, table.capacity)),
      guest_name: "",
      guest_phone: "",
      arrival_time: defaultReservationDateTime(),
      note: "",
    });
    setReserveModalTable(table);
  };

  const handleSubmitReserveTable = async (event: FormEvent) => {
    event.preventDefault();
    if (!reserveModalTable) return;
    const trimmedName = reserveForm.guest_name.trim();
    if (!trimmedName) return;
    const timeNote = reserveForm.arrival_time
      ? `Hẹn ${formatReservationDateTime(reserveForm.arrival_time)}`
      : "";
    const extraNote = reserveForm.note.trim();
    const combinedNote = [timeNote, extraNote].filter(Boolean).join(" · ") || undefined;
    await onReserveTable(reserveModalTable, {
      guest_count: reserveForm.guest_count,
      guest_name: trimmedName,
      guest_phone: reserveForm.guest_phone.trim() || undefined,
      note: combinedNote,
    });
    setReserveModalTable(null);
  };

  const handleOpenTransferClick = (table: PosDiningTable) => {
    const guestCount = table.guest_count || table.session?.covers || 1;
    const validTargets = tables.filter(
      (candidate) =>
        candidate.id !== table.id &&
        candidate.status === "available" &&
        candidate.capacity >= guestCount,
    );
    setTransferTargetId(validTargets[0]?.id ?? "");
    setTransferSourceTable(table);
  };

  const handleSubmitTransfer = async (event: FormEvent) => {
    event.preventDefault();
    if (!transferSourceTable || !transferTargetId) return;
    await onTransferTable(transferSourceTable, transferTargetId);
    setSelectedTableId(transferTargetId);
    setTransferSourceTable(null);
  };

  const transferCandidates = useMemo(() => {
    if (!transferSourceTable) return [];
    const guests =
      transferSourceTable.guest_count ||
      transferSourceTable.session?.covers ||
      1;
    return tables
      .filter(
        (candidate) =>
          candidate.id !== transferSourceTable.id &&
          candidate.status === "available",
      )
      .map((candidate) => ({
        table: candidate,
        valid: candidate.capacity >= guests,
        guests,
      }));
  }, [tables, transferSourceTable]);

  return (
    <div className="pos-tables-workspace">
      {/* Live capacity & status strip */}
      <div className="pos-tables-summary-strip">
        <div className="pos-tables-stat-card">
          <span className="pos-tables-stat-label">Tổng bàn mở</span>
          <strong className="pos-tables-stat-value">{summary.activeCount}</strong>
        </div>
        <div className="pos-tables-stat-card">
          <span className="pos-tables-stat-label">Bàn trống</span>
          <strong className="pos-tables-stat-value is-available">
            {summary.availableCount}
          </strong>
        </div>
        <div className="pos-tables-stat-card">
          <span className="pos-tables-stat-label">Đang phục vụ</span>
          <strong className="pos-tables-stat-value is-occupied">
            {summary.occupiedCount}
          </strong>
        </div>
        <div className="pos-tables-stat-card">
          <span className="pos-tables-stat-label">Chờ / Đã thanh toán</span>
          <strong className="pos-tables-stat-value is-payment">
            {summary.billingCount}
          </strong>
        </div>
        <div className="pos-tables-stat-card">
          <span className="pos-tables-stat-label">Khách / Tổng ghế</span>
          <strong className="pos-tables-stat-value">
            <Users size={15} style={{ display: "inline", marginRight: 5 }} />
            {summary.currentGuests}/{summary.totalCapacity}
          </strong>
        </div>
      </div>

      <section className="pos-tables-content-panel">
        {/* Main toolbar */}
        <div className="pos-tables-toolbar">
        <div className="pos-tables-toolbar-left">
          <div className="pos-view-switch" role="tablist" aria-label="Chế độ xem bàn">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "floor"}
              className={`pos-view-switch-btn ${viewMode === "floor" ? "is-active" : ""}`}
              onClick={() => setViewMode("floor")}
            >
              <LayoutGrid size={15} />
              Sơ đồ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "list"}
              className={`pos-view-switch-btn ${viewMode === "list" ? "is-active" : ""}`}
              onClick={() => {
                setEditLayoutMode(false);
                setViewMode("list");
              }}
            >
              <List size={15} />
              Danh sách
            </button>
          </div>

          <div className="pos-table-filter-wrap" ref={areaDropdownRef}>
            <button
              type="button"
              disabled={editLayoutMode}
              className={`pos-table-filter-btn ${selectedAreaId !== "all" ? "is-filtered" : ""}`}
              onClick={() => {
                setStatusMenuOpen(false);
                setAreaMenuOpen((open) => !open);
              }}
            >
              <MapPin size={14} />
              <span>
                {selectedAreaId === "all"
                  ? "Tất cả khu vực"
                  : areas.find((a) => a.id === selectedAreaId)?.name ||
                    "Tất cả khu vực"}
              </span>
              <ChevronDown size={14} />
            </button>
            {areaMenuOpen && !editLayoutMode && (
              <div className="pos-table-filter-menu is-left">
                <button
                  type="button"
                  className={`pos-table-filter-item ${selectedAreaId === "all" ? "is-active" : ""}`}
                  onClick={() => {
                    setSelectedAreaId("all");
                    setAreaMenuOpen(false);
                  }}
                >
                  Tất cả khu vực
                </button>
                {areas.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    className={`pos-table-filter-item ${selectedAreaId === area.id ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedAreaId(area.id);
                      setAreaMenuOpen(false);
                    }}
                  >
                    {area.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pos-tables-toolbar-right">
          <label className="pos-table-search-box">
            <Search size={15} />
            <input
              type="search"
              placeholder="Tìm mã hoặc tên bàn..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </label>

          <div className="pos-table-filter-wrap" ref={statusDropdownRef}>
            <button
              type="button"
              className={`pos-table-filter-btn ${statusFilter !== "all" ? "is-filtered" : ""}`}
              onClick={() => {
                setAreaMenuOpen(false);
                setStatusMenuOpen((open) => !open);
              }}
            >
              <Filter size={14} />
              <span>
                {STATUS_FILTERS.find((item) => item.value === statusFilter)?.label}
              </span>
              <ChevronDown size={14} />
            </button>
            {statusMenuOpen && (
              <div className="pos-table-filter-menu">
                {STATUS_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`pos-table-filter-item ${statusFilter === option.value ? "is-active" : ""}`}
                    onClick={() => {
                      setStatusFilter(option.value);
                      setStatusMenuOpen(false);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {canManageShiftTables && areas.length > 0 && !editLayoutMode && (
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={handleEnterEditLayout}
            >
              <PencilRuler size={15} />
              Sửa bố cục
            </ActionButton>
          )}

          {canManageShiftTables && !editLayoutMode && (
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => {
                setNewAreaName(areas.length === 0 ? "Sảnh chính" : "");
                setAreaModalOpen(true);
              }}
            >
              <Plus size={15} />
              Tạo khu vực
            </ActionButton>
          )}

          {canManageShiftTables && (
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={onOpenAddTable}
            >
              <Plus size={15} />
              Thêm bàn
            </ActionButton>
          )}
        </div>
        </div>

        <div className="pos-tables-content-body">
          {/* Empty state if backend has no areas / tables */}
          {areas.length === 0 ? (
        <div className="pos-tables-empty-state">
          <MapPin size={30} />
          <h3>Chưa có khu vực bàn nào</h3>
          <p>
            Hãy tạo khu vực bàn đầu tiên (ví dụ: Sảnh chính, Tầng 2, Quầy bar) hoặc bấm Thêm bàn để bắt đầu dựng sơ đồ 2D.
          </p>
          {canManageShiftTables && (
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <ActionButton
                variant="secondary"
                disabled={working}
                onClick={() => {
                  setNewAreaName("Sảnh chính");
                  setAreaModalOpen(true);
                }}
              >
                <Plus size={15} />
                Tạo khu vực mới
              </ActionButton>
              <ActionButton
                variant="primary"
                disabled={working}
                onClick={onOpenAddTable}
              >
                <Plus size={15} />
                Thêm bàn ngay
              </ActionButton>
            </div>
          )}
        </div>
          ) : tables.length === 0 ? (
        <div className="pos-tables-empty-state">
          <LayoutGrid size={30} />
          <h3>Chưa có bàn nào trong cơ sở</h3>
          <p>Thêm bàn mới hoặc tạo bàn trong trang Quản trị để bắt đầu phục vụ tại bàn.</p>
          {canManageShiftTables && (
            <ActionButton variant="primary" onClick={onOpenAddTable}>
              <Plus size={16} />
              Thêm bàn đầu tiên
            </ActionButton>
          )}
        </div>
          ) : (
        <div
          className={`pos-tables-main-split ${
            selectedTable && !editLayoutMode ? "has-detail" : ""
          }`}
        >
          <div className="pos-tables-canvas-column">
            {viewMode === "floor" ? (
              <div className="pos-floor-areas-stack">
                {(editLayoutMode && editingArea ? [editingArea] : activeAreas).map(
                  (area) => {
                    const areaTables = tables.filter(
                      (table) => table.area_id === area.id,
                    );
                    if (areaTables.length === 0 && selectedAreaId === "all") {
                      return null;
                    }
                    return (
                      <FloorPlanCanvas
                        key={area.id}
                        area={area}
                        tables={areaTables}
                        matchingTableIds={matchingIdSet}
                        selectedTableId={selectedTableId}
                        onSelectTable={(table) => setSelectedTableId(table.id)}
                        editMode={editLayoutMode && editingArea?.id === area.id}
                        savingLayout={working}
                        onSaveLayout={async (payload) => {
                          await onSaveAreaLayout(area.id, payload);
                          setEditLayoutMode(false);
                        }}
                        onCancelEdit={() => setEditLayoutMode(false)}
                      />
                    );
                  },
                )}
              </div>
            ) : filteredTables.length === 0 ? (
              <div className="pos-tables-empty-state">
                <Search size={26} />
                <h3>Không tìm thấy bàn phù hợp</h3>
                <p>Thử xóa từ khóa tìm kiếm hoặc chọn lại bộ lọc trạng thái.</p>
              </div>
            ) : (
              <div className="pos-table-list-grid">
                {filteredTables.map((table) => {
                  const isSelected = table.id === selectedTableId;
                  const guests = table.guest_count || table.session?.covers || 0;
                  return (
                    <button
                      key={table.id}
                      type="button"
                      className={`pos-table-list-card is-${table.status} ${
                        isSelected ? "is-selected" : ""
                      }`}
                      onClick={() => setSelectedTableId(table.id)}
                    >
                      <div className="pos-table-list-card-top">
                        <div>
                          <strong className="pos-table-list-name">
                            {table.name}
                          </strong>
                          <span className="pos-table-list-area">
                            {table.area_name}
                          </span>
                        </div>
                        <span
                          aria-label={STATUS_BADGE_LABELS[table.status]}
                          className={`pos-table-list-status-dot is-${table.status.replace("_", "-")}`}
                          role="img"
                          title={STATUS_BADGE_LABELS[table.status]}
                        />
                      </div>

                      <div className="pos-table-list-card-meta">
                        <span>
                          <Users size={13} /> {guests}/{table.capacity} ghế
                        </span>
                        {table.session?.opened_at && (
                          <span>
                            <Clock size={13} />{" "}
                            {formatVietnamTime(table.session.opened_at)}
                          </span>
                        )}
                      </div>

                      {table.current_total > 0 && (
                        <div className="pos-table-list-card-total">
                          {formatVnd(table.current_total)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedTable && !editLayoutMode && (
            <TableDetailPanel
              table={selectedTable}
              canManageShiftTables={canManageShiftTables}
              working={working}
              onClose={() => setSelectedTableId("")}
              onOpenTableModal={handleOpenTableClick}
              onReserveTableModal={handleReserveTableClick}
              onCheckinReservedTable={(table) => void onCheckinReservedTable(table)}
              onQuickStartOrder={(table) => void onQuickStartOrder(table)}
              onSelectForOrdering={onSelectForOrdering}
              onAdjustGuests={(table, delta) =>
                void onAdjustGuests(table, delta)
              }
              onOpenTransferModal={handleOpenTransferClick}
              onRequestPayment={(table) => void onRequestPayment(table)}
              onResumeOrdering={(table) => void onResumeOrdering(table)}
              onOpenCheckout={(table) => void onOpenCheckout(table)}
              onCheckoutTable={(table) => void onCheckoutTable(table)}
              onCancelEmptyTable={(table) => void onCancelEmptyTable(table)}
              onMarkCleaned={(table) => void onMarkCleaned(table)}
              onToggleServiceActive={(table, active) =>
                void onToggleServiceActive(table, active)
              }
              onEditTableInfo={onEditTableInfo}
            />
          )}
        </div>
          )}
        </div>
      </section>

      {/* Modal: Open table */}
      <Modal
        open={Boolean(openModalTable)}
        onClose={() => setOpenModalTable(null)}
        title={openModalTable ? `Mở bàn ${openModalTable.name}` : "Mở bàn"}
        size="sm"
        onSubmit={(event) => void handleSubmitOpenTable(event)}
        footer={
          <>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => setOpenModalTable(null)}
            >
              Hủy
            </ActionButton>
            <ActionButton variant="primary" disabled={working} type="submit">
              Xác nhận mở bàn
            </ActionButton>
          </>
        }
      >
        {openModalTable && (
          <div className="pos-modal-stack">
            <div className="pos-open-guests-box">
              <span>
                Số khách vào bàn (tối đa {openModalTable.capacity} ghế)
              </span>
              <div className="pos-table-guest-stepper-controls">
                <button
                  type="button"
                  className="pos-table-stepper-btn"
                  disabled={openForm.guest_count <= 1}
                  onClick={() =>
                    setOpenForm((prev) => ({
                      ...prev,
                      guest_count: Math.max(1, prev.guest_count - 1),
                    }))
                  }
                >
                  <Minus size={14} />
                </button>
                <span className="pos-table-stepper-value">
                  {openForm.guest_count} khách
                </span>
                <button
                  type="button"
                  className="pos-table-stepper-btn"
                  disabled={openForm.guest_count >= openModalTable.capacity}
                  onClick={() =>
                    setOpenForm((prev) => ({
                      ...prev,
                      guest_count: Math.min(
                        openModalTable.capacity,
                        prev.guest_count + 1,
                      ),
                    }))
                  }
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <Field label="Ghi chú bàn (tùy chọn)">
              <TextAreaInput
                rows={2}
                placeholder="VD: Yêu cầu ghế trẻ em, gần cửa sổ..."
                value={openForm.note}
                onChange={(event) =>
                  setOpenForm((prev) => ({ ...prev, note: event.target.value }))
                }
              />
            </Field>
          </div>
        )}
      </Modal>

      {/* Modal: Reserve table */}
      <Modal
        open={Boolean(reserveModalTable)}
        onClose={() => setReserveModalTable(null)}
        title={reserveModalTable ? `Đặt bàn trước · ${reserveModalTable.name}` : "Đặt bàn trước"}
        size="sm"
        onSubmit={(event) => void handleSubmitReserveTable(event)}
        footer={
          <>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => setReserveModalTable(null)}
            >
              Hủy
            </ActionButton>
            <ActionButton variant="primary" disabled={working} type="submit">
              Xác nhận
            </ActionButton>
          </>
        }
      >
        {reserveModalTable && (
          <div className="pos-modal-stack">
            <div className="pos-open-guests-box">
              <span>
                Số khách đặt (tối đa {reserveModalTable.capacity} ghế)
              </span>
              <div className="pos-table-guest-stepper-controls">
                <button
                  type="button"
                  className="pos-table-stepper-btn"
                  disabled={reserveForm.guest_count <= 1}
                  onClick={() =>
                    setReserveForm((prev) => ({
                      ...prev,
                      guest_count: Math.max(1, prev.guest_count - 1),
                    }))
                  }
                >
                  <Minus size={14} />
                </button>
                <span className="pos-table-stepper-value">
                  {reserveForm.guest_count} khách
                </span>
                <button
                  type="button"
                  className="pos-table-stepper-btn"
                  disabled={reserveForm.guest_count >= reserveModalTable.capacity}
                  onClick={() =>
                    setReserveForm((prev) => ({
                      ...prev,
                      guest_count: Math.min(
                        reserveModalTable.capacity,
                        prev.guest_count + 1,
                      ),
                    }))
                  }
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <FormGrid>
              <Field label="Tên khách đặt">
                <TextInput
                  placeholder="VD: Anh Minh"
                  value={reserveForm.guest_name}
                  onChange={(event) =>
                    setReserveForm((prev) => ({
                      ...prev,
                      guest_name: event.target.value,
                    }))
                  }
                  required
                />
              </Field>
              <Field label="Số điện thoại">
                <TextInput
                  placeholder="09xx..."
                  value={reserveForm.guest_phone}
                  onChange={(event) =>
                    setReserveForm((prev) => ({
                      ...prev,
                      guest_phone: event.target.value,
                    }))
                  }
                />
              </Field>
            </FormGrid>

            <Field label="Ngày & giờ hẹn đến">
              <TextInput
                type="datetime-local"
                value={reserveForm.arrival_time}
                onChange={(event) =>
                  setReserveForm((prev) => ({
                    ...prev,
                    arrival_time: event.target.value,
                  }))
                }
                required
              />
            </Field>

            <Field label="Ghi chú đặt bàn (tùy chọn)">
              <TextAreaInput
                rows={2}
                placeholder="VD: Đặt qua điện thoại, yêu cầu ghế trẻ em..."
                value={reserveForm.note}
                onChange={(event) =>
                  setReserveForm((prev) => ({ ...prev, note: event.target.value }))
                }
              />
            </Field>
          </div>
        )}
      </Modal>

      {/* Modal: Transfer table */}
      <Modal
        open={Boolean(transferSourceTable)}
        onClose={() => setTransferSourceTable(null)}
        title={
          transferSourceTable
            ? `Chuyển bàn từ ${transferSourceTable.name}`
            : "Chuyển bàn"
        }
        size="sm"
        onSubmit={(event) => void handleSubmitTransfer(event)}
        footer={
          <>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => setTransferSourceTable(null)}
            >
              Hủy
            </ActionButton>
            <ActionButton
              variant="primary"
              disabled={working || !transferTargetId}
              type="submit"
            >
              <ArrowRightLeft size={15} />
              Xác nhận chuyển bàn
            </ActionButton>
          </>
        }
      >
        {transferSourceTable && (
          <div className="pos-modal-stack">
            <div className="pos-table-notice-box">
              Đang chuyển{" "}
              <strong>
                {transferSourceTable.guest_count ||
                  transferSourceTable.session?.covers ||
                  1}{" "}
                khách
              </strong>{" "}
              cùng toàn bộ đơn và phiếu bếp sang bàn trống mới. Bàn cũ sẽ tự
              chuyển sang trạng thái <strong>Chờ dọn</strong>.
            </div>

            {transferCandidates.filter((c) => c.valid).length === 0 ? (
              <p className="pos-table-history-empty">
                Hiện không có bàn trống nào đủ sức chứa để chuyển.
              </p>
            ) : (
              <Field label="Chọn bàn đích">
                <SelectInput
                  value={transferTargetId}
                  onChange={(event) => setTransferTargetId(event.target.value)}
                >
                  {transferCandidates.map(({ table, valid, guests }) => (
                    <option key={table.id} value={table.id} disabled={!valid}>
                      {table.name} ({table.area_name} · {table.capacity} ghế)
                      {!valid ? ` — Cần tối thiểu ${guests} ghế` : ""}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Quick create dining area */}
      <Modal
        open={areaModalOpen}
        onClose={() => setAreaModalOpen(false)}
        title="Tạo khu vực bàn mới"
        size="sm"
        onSubmit={async (event) => {
          event.preventDefault();
          const trimmed = newAreaName.trim();
          if (!trimmed) return;
          await onCreateArea(trimmed);
          setAreaModalOpen(false);
        }}
        footer={
          <>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => setAreaModalOpen(false)}
            >
              Hủy
            </ActionButton>
            <ActionButton
              variant="primary"
              disabled={working || !newAreaName.trim()}
              type="submit"
            >
              <Plus size={15} />
              Tạo khu vực
            </ActionButton>
          </>
        }
      >
        <Field label="Tên khu vực">
          <TextInput
            placeholder="Ví dụ: Sảnh chính, Tầng 2, Sân vườn..."
            value={newAreaName}
            onChange={(event) => setNewAreaName(event.target.value)}
            required
          />
        </Field>
      </Modal>
    </div>
  );
}
