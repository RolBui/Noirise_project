import React, { useState } from "react";
import { CreditCard, Banknote, QrCode, X, Check, Printer } from "lucide-react";
import { type CartLineItem } from "./OrderItem";

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartLineItem[];
  tableName: string;
  subtotal: number;
  discountAmt: number;
  discountCode?: string;
  taxAmt: number;
  totalAmt: number;
  onConfirmCheckout: (paymentMethod: "cash" | "qr" | "card", cashGiven?: number) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  tableName,
  subtotal,
  discountAmt,
  discountCode,
  taxAmt,
  totalAmt,
  onConfirmCheckout,
}) => {
  const [method, setMethod] = useState<"cash" | "qr" | "card">("cash");
  const [cashGiven, setCashGiven] = useState<number>(totalAmt);

  if (!isOpen) return null;

  const formatVnd = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const changeAmt = Math.max(0, cashGiven - totalAmt);

  const quickCashOptions = [
    totalAmt,
    Math.ceil(totalAmt / 50000) * 50000,
    Math.ceil(totalAmt / 100000) * 100000,
    Math.ceil(totalAmt / 200000) * 200000,
    Math.ceil(totalAmt / 500000) * 500000,
  ].filter((v, idx, arr) => arr.indexOf(v) === idx && v >= totalAmt);

  return (
    <div className="pos-modal-overlay">
      <div className="pos-checkout-modal">
        {/* Modal Header */}
        <div className="pos-checkout-header">
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>Thanh toán hóa đơn</h2>
            <p style={{ margin: "2px 0 0 0", color: "#6b7280", fontSize: "13px" }}>
              {tableName} • {items.reduce((s, it) => s + it.qty, 0)} món ăn
            </p>
          </div>
          <button type="button" className="pos-checkout-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="pos-checkout-body">
          {/* Amount Due Big Banner */}
          <div className="pos-checkout-amt-banner">
            <span>SỐ TIỀN CẦN THANH TOÁN</span>
            <strong>{formatVnd(totalAmt)}</strong>
            {discountAmt > 0 && (
              <small style={{ color: "#059669", fontWeight: 600 }}>
                (Đã giảm {formatVnd(discountAmt)} từ mã {discountCode})
              </small>
            )}
          </div>

          {/* Payment Method Tabs */}
          <div className="pos-checkout-methods">
            <button
              type="button"
              className={`pos-method-btn ${method === "cash" ? "active" : ""}`}
              onClick={() => {
                setMethod("cash");
                setCashGiven(totalAmt);
              }}
            >
              <Banknote size={22} />
              <span>Tiền mặt</span>
            </button>

            <button
              type="button"
              className={`pos-method-btn ${method === "qr" ? "active" : ""}`}
              onClick={() => setMethod("qr")}
            >
              <QrCode size={22} />
              <span>Chuyển khoản QR</span>
            </button>

            <button
              type="button"
              className={`pos-method-btn ${method === "card" ? "active" : ""}`}
              onClick={() => setMethod("card")}
            >
              <CreditCard size={22} />
              <span>Quẹt thẻ POS</span>
            </button>
          </div>

          {/* Cash details */}
          {method === "cash" && (
            <div className="pos-cash-section">
              <div className="cash-input-row">
                <label>Khách đưa:</label>
                <input
                  type="number"
                  value={cashGiven}
                  onChange={(e) => setCashGiven(Number(e.target.value))}
                  step="1000"
                />
              </div>

              {/* Quick Cash pills */}
              <div className="quick-cash-pills">
                {quickCashOptions.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={cashGiven === opt ? "active" : ""}
                    onClick={() => setCashGiven(opt)}
                  >
                    {formatVnd(opt)}
                  </button>
                ))}
              </div>

              {/* Change due */}
              <div className="change-due-box">
                <span>Tiền thối lại khách:</span>
                <strong style={{ color: changeAmt >= 0 ? "#10b981" : "#ef4444" }}>
                  {formatVnd(changeAmt)}
                </strong>
              </div>
            </div>
          )}

          {/* QR details */}
          {method === "qr" && (
            <div className="pos-qr-section">
              <div className="qr-box">
                <QrCode size={110} color="#1f2937" />
              </div>
              <p>Quét mã VietQR trên ứng dụng ngân hàng / ví điện tử để thanh toán.</p>
              <small>Hệ thống tự động ghi nhận khi tài khoản nhận được tiền.</small>
            </div>
          )}

          {/* Card details */}
          {method === "card" && (
            <div className="pos-card-section">
              <CreditCard size={44} color="#5865e8" />
              <p>Mời khách chạm hoặc quẹt thẻ trên máy POS quẹt thẻ phụ.</p>
              <small>Hỗ trợ thẻ ATM nội địa, Visa, Mastercard, JCB.</small>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="pos-checkout-footer">
          <button type="button" className="btn-cancel" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="btn-complete-pay"
            onClick={() => onConfirmCheckout(method, cashGiven)}
          >
            <Check size={18} />
            <span>Xác nhận & Hoàn tất (In bill)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

