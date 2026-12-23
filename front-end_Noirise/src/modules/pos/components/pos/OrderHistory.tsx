import React, { useEffect, useState } from "react";
import {
  Printer,
  RotateCcw,
  Ban,
  AlertCircle,
  Clock,
} from "lucide-react";
import {
  PageShell,
  Panel,
  ListToolbar,
  DataTableFrame,
  Modal,
  ActionButton,
  SelectInput,
  StatusBadge,
} from "@noirise/ui";
import { type CartLineItem } from "./OrderItem";
import { useClientPagination } from "../../../../lib/pagination";
import { Pagination } from "../../../../components/ui/app-pagination";
import {
  DateRangePicker,
  type DateRangeValue,
} from "../../../../components/ui/date-range-picker";

export interface CompletedOrder {
  id: string;
  code: string;
  tableId?: string | null;
  tableName: string;
  orderType: "dine_in" | "takeaway";
  items: CartLineItem[];
  subtotal: number;
  discountAmt: number;
  discountCode?: string;
  taxAmt: number;
  totalAmt: number;
  paymentMethod?: "cash" | "qr" | "card" | null;
  cashReceivedAmount?: number | null;
  cashChangeAmount?: number | null;
  paymentReference?: string | null;
  cashierName: string;
  createdAt: string;
  status: "serving" | "completed" | "cancelled" | "pending";
  cancelReason?: string;
  note?: string;
}

interface OrderHistoryProps {
  orders: CompletedOrder[];
  onReprint: (order: CompletedOrder) => void;
  onCancelOrder: (orderId: string, reason: string) => void;
  onReorder: (order: CompletedOrder) => void;
  onPayServingOrder?: (order: CompletedOrder) => void;
}

export const OrderHistory: React.FC<OrderHistoryProps> = ({
  orders,
  onReprint,
  onCancelOrder,
  onReorder,
  onPayServingOrder,
}) => {
  const [filterStatus, setFilterStatus] = useState<"all" | "serving" | "completed" | "cancelled">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    from: null,
    to: null,
  });
  const [viewingOrder, setViewingOrder] = useState<CompletedOrder | null>(null);
  const [cancelModalOrder, setCancelModalOrder] = useState<CompletedOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("Khách đổi ý");

  const formatVnd = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const getOrderDateKey = (createdAt: string) => {
    const match = createdAt.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!match) return null;
    const [, day, month, year] = match;
    return `${year}-${month}-${day}`;
  };

  const filteredOrders = orders.filter((o) => {
    const matchStatus = filterStatus === "all" || o.status === filterStatus;
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      o.code.toLowerCase().includes(q) ||
      o.tableName.toLowerCase().includes(q) ||
      o.cashierName.toLowerCase().includes(q) ||
      o.items.some((it) => it.product.name.toLowerCase().includes(q));
    const orderDate = getOrderDateKey(o.createdAt);
    const matchDate =
      (!dateRange.from || (orderDate !== null && orderDate >= dateRange.from)) &&
      (!dateRange.to || (orderDate !== null && orderDate <= dateRange.to));
    return matchStatus && matchQuery && matchDate;
  });
  const {
    page,
    totalPages,
    pageItems: paginatedOrders,
    setPage,
  } = useClientPagination(filteredOrders);

  useEffect(() => {
    setPage(1);
  }, [filterStatus, searchQuery, dateRange.from, dateRange.to, setPage]);

  return (
    <div className="pos-history-container" style={{ padding: 0, flex: 1, minHeight: 0 }}>
      <PageShell
        title="Lịch sử đơn hàng"
        actions={
          <div className="pos-filter-pill-group">
            <button
              type="button"
              className={`pos-filter-pill ${filterStatus === "all" ? "active" : ""}`}
              onClick={() => setFilterStatus("all")}
            >
              Tất cả ({orders.length})
            </button>
            <button
              type="button"
              className={`pos-filter-pill ${filterStatus === "serving" ? "active" : ""}`}
              onClick={() => setFilterStatus("serving")}
            >
              Đang phục vụ ({orders.filter((o) => o.status === "serving").length})
            </button>
            <button
              type="button"
              className={`pos-filter-pill ${filterStatus === "completed" ? "active" : ""}`}
              onClick={() => setFilterStatus("completed")}
            >
              Đã thanh toán ({orders.filter((o) => o.status === "completed").length})
            </button>
            <button
              type="button"
              className={`pos-filter-pill ${filterStatus === "cancelled" ? "active" : ""}`}
              onClick={() => setFilterStatus("cancelled")}
            >
              Đã hủy ({orders.filter((o) => o.status === "cancelled").length})
            </button>
          </div>
        }
      >
        <Panel className="pos-order-history-panel">
          <div className="border-b border-outline-variant">
            <ListToolbar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Tìm theo mã đơn (#1021), số bàn, tên món hoặc thu ngân..."
              actions={<DateRangePicker value={dateRange} onChange={setDateRange} />}
            />
          </div>

          <div className="pos-order-history-table-content">
            <DataTableFrame>
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">MÃ ĐƠN</th>
                      <th className="whitespace-nowrap">BÀN / HÌNH THỨC</th>
                      <th className="whitespace-nowrap">THỜI GIAN</th>
                      <th>CHI TIẾT MÓN ĂN</th>
                      <th className="whitespace-nowrap">THANH TOÁN</th>
                      <th className="whitespace-nowrap" style={{ textAlign: "right" }}>TỔNG TIỀN</th>
                      <th className="whitespace-nowrap" style={{ textAlign: "center" }}>TRẠNG THÁI</th>
                      <th className="whitespace-nowrap" style={{ textAlign: "right" }}>THAO TÁC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: "48px 20px" }}>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", color: "#888c94" }}>
                            <Clock size={36} style={{ opacity: 0.5 }} />
                            <strong style={{ fontSize: "14px", color: "#374151" }}>Chưa có đơn hàng nào</strong>
                            <span style={{ fontSize: "12.5px" }}>Các đơn thanh toán hoặc ghi nhận ca sẽ hiển thị tại đây.</span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((order: CompletedOrder) => {
                        return (
                          <tr
                            key={order.id}
                            onClick={() => setViewingOrder(order)}
                            style={{ cursor: "pointer" }}
                            className="pos-history-clickable-row"
                            title="Bấm vào dòng để xem chi tiết đơn hàng"
                          >
                            <td className="whitespace-nowrap">
                              <span className="pos-code-badge">{order.code}</span>
                            </td>
                            <td className="whitespace-nowrap">
                              <div style={{ fontWeight: 650, color: "var(--kf-text, #17181d)" }}>
                                {order.tableName}
                              </div>
                              <small style={{ color: "var(--kf-text-muted, #747887)", fontSize: "11.5px" }}>
                                TN: {order.cashierName}
                              </small>
                            </td>
                            <td className="whitespace-nowrap">
                              <span style={{ fontSize: "13px", color: "var(--kf-text-muted, #747887)" }}>
                                {order.createdAt}
                              </span>
                            </td>
                            <td>
                              <div className="pos-order-items-snippet" title={order.items.map((it: CartLineItem) => `${it.qty}x ${it.product.name}`).join(", ")}>
                                <span className="snippet-ellipsis-text">
                                  {order.items.map((it: CartLineItem) => `${it.qty}x ${it.product.name}`).join(", ")}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap">
                              <span className="pos-payment-tag">
                                {order.paymentMethod === "cash" && "Tiền mặt"}
                                {order.paymentMethod === "qr" && "QR chuyển khoản"}
                                {order.paymentMethod === "card" && "Quẹt thẻ"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap" style={{ textAlign: "right" }}>
                              <strong style={{ fontSize: "14px", fontWeight: 750 }}>
                                {formatVnd(order.totalAmt)}
                              </strong>
                              {order.discountAmt > 0 && (
                                <div style={{ fontSize: "11px", color: "var(--kf-success, #079669)" }}>
                                  Giảm {formatVnd(order.discountAmt)}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap" style={{ textAlign: "center" }}>
                              {order.status === "completed" ? (
                                <StatusBadge tone="success">Đã thanh toán</StatusBadge>
                              ) : order.status === "serving" ? (
                                <StatusBadge tone="warning">Đang phục vụ</StatusBadge>
                              ) : (
                                <StatusBadge tone="danger">Đã hủy</StatusBadge>
                              )}
                            </td>
                            <td className="whitespace-nowrap" style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                              <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                {order.status === "serving" && onPayServingOrder && (
                                  <ActionButton
                                    variant="primary"
                                    onClick={() => onPayServingOrder(order)}
                                    title="Thanh toán ngay"
                                    style={{ padding: "0 10px", height: "32px", fontSize: "12px", gap: "4px", whiteSpace: "nowrap" }}
                                  >
                                    <span>Thanh toán</span>
                                  </ActionButton>
                                )}
                                <ActionButton
                                  onClick={() => onReprint(order)}
                                  title={order.status === "serving" ? "In phiếu tạm tính" : "In lại hóa đơn 80mm"}
                                  style={{ padding: "0 10px", height: "32px", fontSize: "12px", gap: "4px", whiteSpace: "nowrap" }}
                                >
                                  <Printer size={14} />
                                  <span>{order.status === "serving" ? "Tạm tính" : "In bill"}</span>
                                </ActionButton>
                                {order.status !== "cancelled" ? (
                                  <ActionButton
                                    variant="danger"
                                    onClick={() => setCancelModalOrder(order)}
                                    title="Hủy đơn hàng"
                                    style={{ padding: "0 10px", height: "32px", fontSize: "12px", gap: "4px", whiteSpace: "nowrap" }}
                                  >
                                    <Ban size={14} />
                                    <span>Hủy</span>
                                  </ActionButton>
                                ) : (
                                  <ActionButton
                                    variant="success"
                                    onClick={() => onReorder(order)}
                                    title="Gọi lại món này"
                                    style={{ padding: "0 10px", height: "32px", fontSize: "12px", gap: "4px", whiteSpace: "nowrap" }}
                                  >
                                    <RotateCcw size={14} />
                                    <span>Gọi lại</span>
                                  </ActionButton>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </DataTableFrame>
          </div>
        </Panel>
      </PageShell>

      {viewingOrder && (
        <Modal
          open={Boolean(viewingOrder)}
          title={`Chi tiết đơn hàng ${viewingOrder.code}`}
          onClose={() => setViewingOrder(null)}
          size="sm"
          footer={
            <>
              <ActionButton onClick={() => setViewingOrder(null)}>Đóng</ActionButton>
              <ActionButton
                variant="primary"
                onClick={() => {
                  onReprint(viewingOrder);
                }}
              >
                <Printer size={16} />
                In lại hóa đơn
              </ActionButton>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", background: "var(--kf-surface-subtle, #f8fafc)", padding: "10px 12px", borderRadius: "6px", border: "1px solid var(--kf-border, #dde4ee)", fontSize: "12.5px" }}>
              <div>
                <span style={{ fontSize: "11.5px", color: "var(--kf-text-muted, #747887)" }}>Thời gian:</span>{" "}
                <strong>{viewingOrder.createdAt}</strong>
              </div>
              <div>
                <span style={{ fontSize: "11.5px", color: "var(--kf-text-muted, #747887)" }}>Phục vụ:</span>{" "}
                <strong>{viewingOrder.tableName}</strong>
              </div>
              <div>
                <span style={{ fontSize: "11.5px", color: "var(--kf-text-muted, #747887)" }}>Thu ngân:</span>{" "}
                <strong>{viewingOrder.cashierName}</strong>
              </div>
              <div>
                <span style={{ fontSize: "11.5px", color: "var(--kf-text-muted, #747887)" }}>Hình thức:</span>{" "}
                <strong>
                  {viewingOrder.paymentMethod === "cash" && "Tiền mặt"}
                  {viewingOrder.paymentMethod === "qr" && "Chuyển khoản QR"}
                  {viewingOrder.paymentMethod === "card" && "Quẹt thẻ POS"}
                  {!viewingOrder.paymentMethod && "Chưa thanh toán"}
                </strong>
              </div>
            </div>

            {viewingOrder.status === "cancelled" && viewingOrder.cancelReason && (
              <div style={{ background: "var(--kf-danger-soft, #fee2e2)", border: "1px solid #fecaca", borderRadius: "6px", padding: "8px 12px", color: "var(--kf-danger, #dc2626)", fontSize: "12.5px", display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertCircle size={15} />
                <span>Lý do hủy đơn: <strong>{viewingOrder.cancelReason}</strong></span>
              </div>
            )}

            <div>
              <h4 style={{ margin: "0 0 6px 0", fontSize: "12.5px", fontWeight: 700, color: "var(--kf-text, #17181d)" }}>
                Danh sách món ăn
              </h4>
              <div style={{ maxHeight: "170px", overflowY: "auto", border: "1px solid var(--kf-border, #dde4ee)", borderRadius: "6px" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                  <thead style={{ background: "var(--kf-surface-subtle, #f8fafc)", borderBottom: "1px solid var(--kf-border, #dde4ee)" }}>
                    <tr>
                      <th style={{ textAlign: "left", padding: "6px 10px" }}>Món</th>
                      <th style={{ textAlign: "center", width: "44px", padding: "6px" }}>SL</th>
                      <th style={{ textAlign: "right", padding: "6px 10px" }}>Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewingOrder.items.map((it, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px dashed var(--kf-border, #dde4ee)" }}>
                        <td style={{ padding: "6px 10px" }}>
                          <div>{it.product.name}</div>
                          {it.note && <small style={{ color: "var(--kf-danger, #dc2626)", fontStyle: "italic" }}>- {it.note}</small>}
                        </td>
                        <td style={{ textAlign: "center", padding: "6px" }}>{it.qty}</td>
                        <td style={{ textAlign: "right", padding: "6px 10px", fontWeight: 600 }}>
                          {formatVnd(it.product.price * it.qty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Calculations */}
            <div style={{ background: "var(--kf-surface-subtle, #f8fafc)", borderRadius: "6px", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12.5px", border: "1px solid var(--kf-border, #dde4ee)" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--kf-text-muted, #747887)" }}>Tạm tính:</span>
                <strong>{formatVnd(viewingOrder.subtotal)}</strong>
              </div>
              {viewingOrder.discountAmt > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--kf-success, #079669)" }}>
                  <span>Khuyến mãi ({viewingOrder.discountCode || "Voucher"}):</span>
                  <strong>-{formatVnd(viewingOrder.discountAmt)}</strong>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--kf-text-muted, #747887)" }}>Thuế VAT (10%):</span>
                <strong>{formatVnd(viewingOrder.taxAmt)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "14px", fontWeight: 800, color: "var(--kf-text, #17181d)", borderTop: "1px dashed var(--kf-border, #dde4ee)", paddingTop: "6px", marginTop: "2px" }}>
                <span>Tổng cộng:</span>
                <span style={{ color: "var(--accent, #f05256)" }}>{formatVnd(viewingOrder.totalAmt)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {cancelModalOrder && (
        <Modal
          open={Boolean(cancelModalOrder)}
          title={`Xác nhận hủy đơn ${cancelModalOrder.code}?`}
          onClose={() => setCancelModalOrder(null)}
          size="sm"
          footer={
            <>
              <ActionButton onClick={() => setCancelModalOrder(null)}>Đóng</ActionButton>
              <ActionButton
                variant="danger"
                onClick={() => {
                  onCancelOrder(cancelModalOrder.id, cancelReason);
                  setCancelModalOrder(null);
                }}
              >
                Xác nhận hủy đơn
              </ActionButton>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <label style={{ fontSize: "12.5px", fontWeight: 650, color: "var(--kf-text, #17181d)" }}>
              Lý do hủy đơn:
            </label>
            <SelectInput
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: "6px",
                border: "1px solid var(--kf-border, #dde4ee)",
                fontSize: "13.5px",
                outline: "none",
                background: "var(--kf-surface, #ffffff)",
              }}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            >
              <option value="Khách đổi ý không dùng">Khách đổi ý không dùng</option>
              <option value="Bếp hết nguyên liệu món">Bếp hết nguyên liệu món</option>
              <option value="Khách chuyển bàn khác">Khách chuyển bàn khác</option>
              <option value="Thu ngân tạo nhầm đơn">Thu ngân tạo nhầm đơn</option>
              <option value="Khác">Lý do khác</option>
            </SelectInput>
          </div>
        </Modal>
      )}
    </div>
  );
};
