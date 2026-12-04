import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  LockOpen,
  Minus,
  Pencil,
  Plus,
  Receipt,
  Sparkles,
  UserPlus,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { ActionButton } from "@kitchenflow/ui";
import {
  getTableHistory,
  type PosDiningTable,
  type PosTableEvent,
  type PosTableStatus,
} from "../../api";
import { formatVietnamTime, parseServerDate } from "../../date-time";

interface TableDetailPanelProps {
  table: PosDiningTable;
  canManageShiftTables: boolean;
  working: boolean;
  onClose: () => void;
  onOpenTableModal: (table: PosDiningTable) => void;
  onReserveTableModal: (table: PosDiningTable) => void;
  onCheckinReservedTable: (table: PosDiningTable) => void;
  onQuickStartOrder: (table: PosDiningTable) => void;
  onSelectForOrdering: (table: PosDiningTable) => void;
  onAdjustGuests: (table: PosDiningTable, delta: number) => void;
  onOpenTransferModal: (table: PosDiningTable) => void;
  onRequestPayment: (table: PosDiningTable) => void;
  onResumeOrdering: (table: PosDiningTable) => void;
  onOpenCheckout: (table: PosDiningTable) => void;
  onCheckoutTable: (table: PosDiningTable) => void;
  onCancelEmptyTable: (table: PosDiningTable) => void;
  onMarkCleaned: (table: PosDiningTable) => void;
  onToggleServiceActive: (table: PosDiningTable, active: boolean) => void;
  onEditTableInfo: (table: PosDiningTable) => void;
}

const STATUS_META: Record<
  PosTableStatus,
  { label: string; badgeClass: string }
> = {
  available: { label: "Bàn trống", badgeClass: "is-available" },
  occupied: { label: "Đang phục vụ", badgeClass: "is-occupied" },
  payment_pending: { label: "Đang chờ thanh toán", badgeClass: "is-payment-pending" },
  paid: { label: "Đã thanh toán", badgeClass: "is-paid" },
  cleaning: { label: "Đang chờ dọn bàn", badgeClass: "is-cleaning" },
  reserved: { label: "Đã đặt bàn", badgeClass: "is-reserved" },
  disabled: { label: "Tạm khóa", badgeClass: "is-disabled" },
};

const EVENT_LABELS: Record<string, string> = {
  TABLE_OPENED: "Mở bàn đón khách",
  TABLE_RESERVED: "Đặt bàn trước",
  TABLE_CHECKED_IN: "Khách đặt bàn đã đến",
  GUEST_COUNT_UPDATED: "Cập nhật số khách",
  TABLE_TRANSFERRED: "Chuyển bàn",
  PAYMENT_REQUESTED: "Yêu cầu tính tiền",
  SESSION_RESUMED: "Quay lại phục vụ",
  PAYMENT_COMPLETED: "Hoàn tất thanh toán",
  SESSION_CLOSED: "Xác nhận trả bàn",
  TABLE_OPEN_CANCELLED: "Hủy mở bàn (khách rời, chưa gọi món)",
  CLEANING_COMPLETED: "Hoàn tất dọn bàn",
};

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDurationMinutes(openedAt?: string | null) {
  if (!openedAt) return "--";
  const openedDate = parseServerDate(openedAt);
  if (!openedDate) return "--";
  const diffMs = Date.now() - openedDate.getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "--";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Vừa mở";
  if (mins < 60) return `${mins} phút`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours}g ${rem}p` : `${hours} giờ`;
}

export function TableDetailPanel({
  table,
  canManageShiftTables,
  working,
  onClose,
  onOpenTableModal,
  onReserveTableModal,
  onCheckinReservedTable,
  onQuickStartOrder,
  onSelectForOrdering,
  onAdjustGuests,
  onOpenTransferModal,
  onRequestPayment,
  onResumeOrdering,
  onOpenCheckout,
  onCheckoutTable,
  onCancelEmptyTable,
  onMarkCleaned,
  onToggleServiceActive,
  onEditTableInfo,
}: TableDetailPanelProps) {
  const [showHistory, setShowHistory] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<PosTableEvent[]>([]);
  const [, setTick] = useState(0);

  useEffect(() => {
    setShowHistory(false);
    setHistoryItems([]);
  }, [table.id]);

  useEffect(() => {
    if (!table.session?.opened_at) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 30000);
    return () => window.clearInterval(timer);
  }, [table.session?.opened_at]);

  const loadHistory = async () => {
    if (showHistory) {
      setShowHistory(false);
      return;
    }
    setShowHistory(true);
    setHistoryLoading(true);
    try {
      const items = await getTableHistory(table.id);
      setHistoryItems(items);
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const meta = STATUS_META[table.status] ?? STATUS_META.available;
  const activeGuests = table.guest_count ?? table.session?.covers ?? 0;
  const rawCode = (table.code || "").replace(/^pos-/i, "").toUpperCase();
  const shortCode = rawCode.length > 8 ? rawCode.slice(0, 6) : rawCode;

  return (
    <aside className="pos-table-detail-panel" aria-label={`Chi tiết ${table.name}`}>
      <div className="pos-table-detail-head">
        <div className="pos-table-detail-title-wrap">
          <div className="pos-table-detail-title-row">
            <h3 className="pos-table-detail-name">{table.name}</h3>
            <span className={`pos-table-status-badge ${meta.badgeClass}`}>
              {meta.label}
            </span>
          </div>
          <span className="pos-table-detail-sub">
            #{shortCode} · {table.area_name} ·{" "}
            {table.shape === "circle" ? "Bàn tròn" : "Bàn chữ nhật"}
          </span>
        </div>

        <div className="pos-table-detail-head-actions">
          {canManageShiftTables && (
            <button
              type="button"
              className="pos-table-icon-btn"
              onClick={() => onEditTableInfo(table)}
              title="Chỉnh sửa thông tin bàn"
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            type="button"
            className="pos-table-icon-btn"
            onClick={onClose}
            title="Đóng bảng chi tiết"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="pos-table-detail-metrics">
        <div className="pos-table-metric-box">
          <span className="pos-table-metric-label">Khách / Ghế</span>
          <strong className="pos-table-metric-value">
            {activeGuests}/{table.capacity}
          </strong>
        </div>
        <div className="pos-table-metric-box">
          <span className="pos-table-metric-label">Ghế trống</span>
          <strong className="pos-table-metric-value">
            {Math.max(0, table.capacity - activeGuests)}
          </strong>
        </div>
        <div className="pos-table-metric-box">
          <span className="pos-table-metric-label">Tạm tính</span>
          <strong className="pos-table-metric-value is-money">
            {table.current_total > 0 ? formatVnd(table.current_total) : "0 đ"}
          </strong>
        </div>
        <div className="pos-table-metric-box">
          <span className="pos-table-metric-label">Thời gian ngồi</span>
          <strong className="pos-table-metric-value">
            <Clock size={13} style={{ display: "inline", marginRight: 4 }} />
            {formatDurationMinutes(table.session?.opened_at)}
          </strong>
        </div>
      </div>

      {table.session && (
        <div className="pos-table-session-info">
          {table.session.guest_name && (
            <div className="pos-table-session-row">
              <span>Khách hàng</span>
              <strong>
                {table.session.guest_name}
                {table.session.guest_phone ? ` · ${table.session.guest_phone}` : ""}
              </strong>
            </div>
          )}
          {table.session.server_name && (
            <div className="pos-table-session-row">
              <span>Phục vụ</span>
              <strong>{table.session.server_name}</strong>
            </div>
          )}
          {table.active_ticket_count > 0 && (
            <div className="pos-table-session-row">
              <span>Phiếu bếp đang xử lý</span>
              <strong>{table.active_ticket_count} phiếu</strong>
            </div>
          )}
          {table.session.note && (
            <div className="pos-table-session-note">{table.session.note}</div>
          )}
        </div>
      )}

      <div className="pos-table-detail-actions">
        {table.status === "available" && (
          <>
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={() => onOpenTableModal(table)}
              className="pos-table-action-full"
            >
              <UserPlus size={16} />
              Mở bàn đón khách
            </ActionButton>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => onReserveTableModal(table)}
              className="pos-table-action-full"
            >
              <CalendarClock size={16} />
              Đặt bàn trước
            </ActionButton>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => onQuickStartOrder(table)}
              className="pos-table-action-full"
            >
              <UtensilsCrossed size={16} />
              Gọi món nhanh
            </ActionButton>
          </>
        )}

        {table.status === "reserved" && (
          <>
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={() => onCheckinReservedTable(table)}
              className="pos-table-action-full"
            >
              <CheckCircle2 size={16} />
              Khách đã đến · Nhận bàn
            </ActionButton>
            <ActionButton
              variant="danger"
              disabled={working}
              onClick={() => onCancelEmptyTable(table)}
              className="pos-table-action-full"
            >
              <X size={16} />
              Hủy đặt bàn
            </ActionButton>
          </>
        )}

        {table.status === "occupied" && (
          <>
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={() => onSelectForOrdering(table)}
              className="pos-table-action-full"
            >
              <UtensilsCrossed size={16} />
              Gọi thêm món
            </ActionButton>

            <div className="pos-table-guest-stepper">
              <span className="pos-table-guest-stepper-label">Số khách đang ngồi</span>
              <div className="pos-table-guest-stepper-controls">
                <button
                  type="button"
                  className="pos-table-stepper-btn"
                  disabled={working || activeGuests <= 1}
                  onClick={() => onAdjustGuests(table, -1)}
                  title="Giảm 1 khách"
                >
                  <Minus size={14} />
                </button>
                <span className="pos-table-stepper-value">
                  {activeGuests}/{table.capacity}
                </span>
                <button
                  type="button"
                  className="pos-table-stepper-btn"
                  disabled={working || activeGuests >= table.capacity}
                  onClick={() => onAdjustGuests(table, 1)}
                  title="Thêm 1 khách"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <div className="pos-table-action-row">
              <ActionButton
                variant="secondary"
                disabled={working}
                onClick={() => onOpenTransferModal(table)}
              >
                <ArrowRightLeft size={15} />
                Chuyển bàn
              </ActionButton>
              <ActionButton
                variant="secondary"
                disabled={working}
                onClick={() => onRequestPayment(table)}
              >
                <Receipt size={15} />
                Tính tiền
              </ActionButton>
            </div>

            {table.current_total === 0 && table.active_ticket_count === 0 && (
              <ActionButton
                variant="danger"
                disabled={working}
                onClick={() => onCancelEmptyTable(table)}
                className="pos-table-action-full"
              >
                <X size={16} />
                Khách rời · hủy mở bàn
              </ActionButton>
            )}
          </>
        )}

        {table.status === "payment_pending" && (
          <>
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={() => onOpenCheckout(table)}
              className="pos-table-action-full"
            >
              <CreditCard size={16} />
              Thanh toán ngay
            </ActionButton>
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => onResumeOrdering(table)}
              className="pos-table-action-full"
            >
              Quay lại phục vụ
            </ActionButton>
          </>
        )}

        {table.status === "paid" && (
          <>
            <div className="pos-table-notice-box is-paid">
              Khách đã thanh toán đầy đủ. Xác nhận trả bàn khi khách rời đi để chuyển sang dọn vệ sinh.
            </div>
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={() => onCheckoutTable(table)}
              className="pos-table-action-full"
            >
              <CheckCircle2 size={16} />
              Trả bàn
            </ActionButton>
          </>
        )}

        {table.status === "cleaning" && (
          <>
            <div className="pos-table-notice-box is-cleaning">
              Bàn đang chờ thu dọn. Chưa thể mở khách mới cho tới khi xác nhận dọn xong.
            </div>
            <ActionButton
              variant="primary"
              disabled={working}
              onClick={() => onMarkCleaned(table)}
              className="pos-table-action-full"
            >
              <Sparkles size={16} />
              Dọn bàn xong
            </ActionButton>
          </>
        )}

        {table.status === "disabled" && (
          <>
            <div className="pos-table-notice-box is-disabled">
              Bàn này đang tạm khóa khỏi phục vụ ca hiện tại.
            </div>
            {canManageShiftTables && (
              <ActionButton
                variant="primary"
                disabled={working}
                onClick={() => onToggleServiceActive(table, true)}
                className="pos-table-action-full"
              >
                <LockOpen size={16} />
                Mở lại phục vụ
              </ActionButton>
            )}
          </>
        )}

        {canManageShiftTables &&
          table.status === "available" &&
          table.service_active && (
            <ActionButton
              variant="secondary"
              disabled={working}
              onClick={() => onToggleServiceActive(table, false)}
              className="pos-table-action-full"
            >
              Tạm khóa bàn
            </ActionButton>
          )}
      </div>

      <div className="pos-table-history-section">
        <button
          type="button"
          className="pos-table-history-toggle"
          onClick={() => void loadHistory()}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <History size={14} />
            Lịch sử bàn gần đây
          </span>
          <span>{showHistory ? "Thu gọn" : "Xem"}</span>
        </button>

        {showHistory && (
          <div className="pos-table-history-list">
            {historyLoading ? (
              <p className="pos-table-history-empty">Đang tải lịch sử...</p>
            ) : historyItems.length === 0 ? (
              <p className="pos-table-history-empty">Chưa có sự kiện nào cho bàn này.</p>
            ) : (
              historyItems.slice(0, 8).map((ev) => (
                <div key={ev.id} className="pos-table-history-item">
                  <div className="pos-table-history-event">
                    {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                  </div>
                  <div className="pos-table-history-meta">
                    {ev.performed_by} ·{" "}
                    {formatVietnamTime(ev.created_at)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
