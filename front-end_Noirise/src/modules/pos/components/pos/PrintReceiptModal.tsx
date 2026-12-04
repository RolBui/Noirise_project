import React from "react";
import { Printer, X } from "lucide-react";
import { type CartLineItem } from "./OrderItem";
import { type TerminalConfig } from "./PosSettings";
import { formatVietnamDate, formatVietnamTime } from "../../date-time";

interface PrintReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartLineItem[];
  orderType: string;
  orderId?: string;
  cashierName?: string;
  taxRate?: number;
  discountAmt?: number;
  discountCode?: string;
  giftItems?: { menu_item_name: string; quantity: number }[];
  config?: TerminalConfig;
  terminalId?: string;
  paymentMethod?: "cash" | "qr" | "card" | null;
  cashReceivedAmount?: number | null;
  cashChangeAmount?: number | null;
  qrPayment?: {
    qrUrl: string;
    paymentCode: string;
    expiresAt: string;
    bankName: string;
    accountLastFour: string;
  } | null;
}

export const PrintReceiptModal: React.FC<PrintReceiptModalProps> = ({
  isOpen,
  onClose,
  items,
  orderType,
  orderId,
  cashierName = "Thu ngân Mai",
  taxRate = 0.1,
  discountAmt = 0,
  giftItems = [],
  config,
  terminalId = "POS-QUAY-01",
  paymentMethod,
  cashReceivedAmount,
  cashChangeAmount,
  qrPayment,
}) => {
  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, line) => sum + line.product.price * line.qty,
    0,
  );
  const discountedSubtotal = Math.max(0, subtotal - discountAmt);
  const tax = Math.round(discountedSubtotal * taxRate);
  const total = discountedSubtotal + tax;
  const now = new Date();

  const formatMoney = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const handlePrint = () => {
    window.print();
  };

  const storeName = config?.restaurantName || "NOIRISE RESTAURANT";
  const storeAddress = config?.restaurantAddress || "Quận 1, TP. Hồ Chí Minh";
  const storePhone = config?.restaurantPhone || "1900 6868";
  const footerNote = config?.receiptFooterNote || "*** CẢM ƠN QUÝ KHÁCH & HẸN GẶP LẠI ***";
  const is58mmPaper = config?.printerPaperSize === "58mm";
  const paperWidth = is58mmPaper ? "280px" : "340px";
  const paperWidthMm = is58mmPaper ? 58 : 80;
  const charactersPerLine = is58mmPaper ? 18 : 28;
  const itemHeight = items.reduce((totalHeight, line) => {
    const nameLines = Math.max(1, Math.ceil(line.product.name.length / charactersPerLine));
    const noteLines = line.note ? Math.max(1, Math.ceil(line.note.length / charactersPerLine)) : 0;
    return totalHeight + 5 + nameLines * 4 + noteLines * 4;
  }, 0);
  const paperHeightMm = Math.min(
    360,
    Math.max(
      qrPayment ? 175 : paymentMethod ? 105 : 88,
      (qrPayment ? 135 : paymentMethod ? 82 : 68) + itemHeight,
    ),
  );

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(17, 24, 39, 0.45)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "16px",
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-dialog-title"
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "6px",
          width: "100%",
          maxWidth: "440px",
          boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #eceef1",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Printer size={18} color="#f05256" />
            <h3 id="receipt-dialog-title" style={{ margin: 0, fontSize: "16px", fontWeight: "700", color: "#17191d" }}>
              Xem trước hóa đơn ({config?.printerPaperSize || "80mm"})
            </h3>
          </div>
          <button
            onClick={onClose}
            type="button"
            style={{
              background: "#f4f5f7",
              border: "none",
              borderRadius: "6px",
              width: "30px",
              height: "30px",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              color: "#5d6370",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Receipt Paper Preview */}
        <div style={{ padding: "20px", overflowY: "auto", maxHeight: "60vh", background: "#f8fafc" }}>
          <div
            className={`pos-receipt-paper pos-receipt-printable${is58mmPaper ? " pos-receipt-paper--58" : ""}`}
            style={{ width: paperWidth, maxWidth: "100%", margin: "0 auto" }}
          >
            <style media="print">{`@page { size: ${paperWidthMm}mm ${paperHeightMm}mm; margin: 0; }`}</style>
            <div className="pos-receipt-header">
              <div className="pos-receipt-brand">{storeName}</div>
              <div className="pos-receipt-meta">{storeAddress}</div>
              <div className="pos-receipt-meta">Hotline: {storePhone}</div>
              {orderId && (
                <div className="pos-receipt-meta" style={{ fontWeight: "700" }}>
                  MÃ ĐƠN: {orderId}
                </div>
              )}
              <div className="pos-receipt-meta">
                {formatVietnamDate(now)} · {formatVietnamTime(now)}
              </div>
              <div className="pos-receipt-meta" style={{ fontWeight: "700", marginTop: "4px" }}>
                PHỤC VỤ: {orderType.toUpperCase()}
              </div>
            </div>

            <table className="pos-receipt-table">
              <thead>
                <tr>
                  <th style={{ width: "50%" }}>TÊN MÓN</th>
                  <th style={{ width: "18%", textAlign: "center" }}>SL</th>
                  <th style={{ width: "32%", textAlign: "right" }}>TIỀN</th>
                </tr>
              </thead>
              <tbody>
                {items.map((line) => (
                  <tr key={line.product.id}>
                    <td>
                      <div>{line.product.name}</div>
                      {line.note && (
                        <div style={{ fontSize: "10px", color: "#666", fontStyle: "italic" }}>
                          - {line.note}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: "center" }}>{line.qty}</td>
                    <td style={{ textAlign: "right" }}>
                      {formatMoney(line.product.price * line.qty)}
                    </td>
                  </tr>
                ))}
                {giftItems.map((gift, index) => (
                  <tr key={`gift-${index}-${gift.menu_item_name}`}>
                    <td>
                      <div>{gift.menu_item_name}</div>
                      <div style={{ fontSize: "10px", fontStyle: "italic" }}>
                        - Món tặng khuyến mãi
                      </div>
                    </td>
                    <td style={{ textAlign: "center" }}>{gift.quantity}</td>
                    <td style={{ textAlign: "right" }}>{formatMoney(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pos-receipt-totals">
              <div style={{ display: "flex", justifyContent: "space-between", margin: "3px 0" }}>
                <span>Tạm tính:</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              {discountAmt > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", margin: "3px 0" }}>
                  <span>Giảm giá:</span>
                  <span>-{formatMoney(discountAmt)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", margin: "3px 0" }}>
                <span>Thuế VAT (10%):</span>
                <span>{formatMoney(tax)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: "800",
                  fontSize: "15px",
                  marginTop: "6px",
                  paddingTop: "6px",
                  borderTop: "1px dashed #000",
                }}
              >
                <span>TỔNG CỘNG:</span>
                <span>{formatMoney(total)}</span>
              </div>
            </div>

            {qrPayment ? (
              <div className="pos-payment-request-print">
                <img
                  src={qrPayment.qrUrl.replace(/([?&])template=[^&]*/i, "$1template=qronly")}
                  alt="Mã QR thanh toán"
                  style={{ display: "block", width: "180px", maxWidth: "100%", margin: "6px auto" }}
                />
              </div>
            ) : paymentMethod ? (
              <div className="pos-payment-request-print">
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>THANH TOÁN:</span>
                  <strong>{paymentMethod === "cash" ? "TIỀN MẶT" : "THẺ / POS"}</strong>
                </div>
                {paymentMethod === "cash" && cashReceivedAmount != null && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
                      <span>Khách đưa:</span>
                      <span>{formatMoney(cashReceivedAmount)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
                      <span>Tiền thối:</span>
                      <span>{formatMoney(cashChangeAmount || 0)}</span>
                    </div>
                  </>
                )}
              </div>
            ) : null}

            <div className="pos-receipt-footer">
              <div>{footerNote}</div>
              <div style={{ fontSize: "10px", marginTop: "4px", color: "#666" }}>
                Hóa đơn xuất từ Noirise POS
              </div>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div
          style={{
            padding: "14px 20px",
            borderTop: "1px solid #eceef1",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "10px",
            background: "#ffffff",
          }}
        >
          <button
            onClick={onClose}
            type="button"
            style={{
              padding: "10px 18px",
              borderRadius: "6px",
              border: "1px solid #dcdfe4",
              background: "#ffffff",
              fontSize: "13.5px",
              fontWeight: "600",
              color: "#4b525d",
              cursor: "pointer",
            }}
          >
            Đóng
          </button>
          <button
            onClick={handlePrint}
            type="button"
            style={{
              padding: "10px 24px",
              borderRadius: "6px",
              border: "none",
              background: "#f05256",
              color: "#ffffff",
              fontSize: "13.5px",
              fontWeight: "600",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 4px 12px rgba(240, 82, 86, 0.3)",
            }}
          >
            <Printer size={16} />
            <span>In ngay</span>
          </button>
        </div>
      </div>
    </div>
  );
};
