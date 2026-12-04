import React, { useEffect, useMemo, useState } from "react";
import { CreditCard, Banknote, QrCode, X, Check } from "lucide-react";
import { type CartLineItem } from "./OrderItem";

type PaymentMethod = "cash" | "qr" | "card";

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
  onConfirmCheckout: (
    paymentMethod: PaymentMethod,
    cashGiven?: number,
    cardReference?: string,
  ) => void;
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  tableName,
  discountAmt,
  discountCode,
  totalAmt,
  onConfirmCheckout,
}) => {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cashGiven, setCashGiven] = useState<number>(totalAmt);
  const [cardReference, setCardReference] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setMethod("cash");
    setCashGiven(totalAmt);
    setCardReference("");
  }, [isOpen, totalAmt]);

  const cashShortfall = Math.max(0, totalAmt - cashGiven);
  const changeAmt = Math.max(0, cashGiven - totalAmt);
  const quickCashOptions = useMemo(
    () =>
      [
        totalAmt,
        Math.ceil(totalAmt / 20_000) * 20_000,
        Math.ceil(totalAmt / 50_000) * 50_000,
        Math.ceil(totalAmt / 100_000) * 100_000,
        Math.ceil(totalAmt / 200_000) * 200_000,
        Math.ceil(totalAmt / 500_000) * 500_000,
      ].filter((value, index, values) => values.indexOf(value) === index),
    [totalAmt],
  );

  if (!isOpen) return null;

  const submitDisabled = method === "cash" && cashShortfall > 0;
  const ctaLabel =
    method === "cash"
      ? "Xác nhận tiền mặt"
      : method === "qr"
        ? `Tạo phiếu QR ${formatVnd(totalAmt)}`
        : "Xác nhận thanh toán thẻ";

  return (
    <div className="pos-modal-overlay">
      <div className="pos-checkout-modal" role="dialog" aria-modal="true" aria-label="Thanh toán hóa đơn">
        <div className="pos-checkout-header">
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>Thanh toán hóa đơn</h2>
            <p style={{ margin: "2px 0 0", color: "#6b7280", fontSize: "13px" }}>
              {tableName} · {items.reduce((sum, item) => sum + item.qty, 0)} món ăn
            </p>
          </div>
          <button type="button" className="pos-checkout-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="pos-checkout-body">
          <div className="pos-checkout-amt-banner">
            <span>SỐ TIỀN CẦN THANH TOÁN</span>
            <strong>{formatVnd(totalAmt)}</strong>
            {discountAmt > 0 && (
              <small style={{ color: "#059669", fontWeight: 600 }}>
                Đã giảm {formatVnd(discountAmt)}{discountCode ? ` từ mã ${discountCode}` : ""}
              </small>
            )}
          </div>

          <div className="pos-checkout-methods" role="tablist" aria-label="Phương thức thanh toán">
            <button type="button" className={`pos-method-btn ${method === "cash" ? "active" : ""}`} onClick={() => setMethod("cash")}>
              <Banknote size={22} />
              <span>Tiền mặt</span>
            </button>
            <button type="button" className={`pos-method-btn ${method === "qr" ? "active" : ""}`} onClick={() => setMethod("qr")}>
              <QrCode size={22} />
              <span>Chuyển khoản QR</span>
            </button>
            <button type="button" className={`pos-method-btn ${method === "card" ? "active" : ""}`} onClick={() => setMethod("card")}>
              <CreditCard size={22} />
              <span>Thẻ / POS</span>
            </button>
          </div>

          {method === "cash" && (
            <div className="pos-cash-section">
              <div className="cash-input-row">
                <label htmlFor="cash-given">Khách đưa</label>
                <input
                  id="cash-given"
                  type="number"
                  min={0}
                  step="1000"
                  value={Number.isFinite(cashGiven) ? cashGiven : ""}
                  onChange={(event) => setCashGiven(Number(event.target.value) || 0)}
                  inputMode="numeric"
                />
              </div>
              <div className="quick-cash-pills" aria-label="Chọn nhanh tiền khách đưa">
                {quickCashOptions.map((amount) => (
                  <button key={amount} type="button" className={cashGiven === amount ? "active" : ""} onClick={() => setCashGiven(amount)}>
                    {amount === totalAmt ? "Đủ tiền" : formatVnd(amount)}
                  </button>
                ))}
              </div>
              <div className={`change-due-box ${cashShortfall > 0 ? "is-short" : ""}`}>
                <span>{cashShortfall > 0 ? "Còn thiếu" : "Tiền thối khách"}</span>
                <strong>{formatVnd(cashShortfall > 0 ? cashShortfall : changeAmt)}</strong>
              </div>
            </div>
          )}

          {method === "qr" && (
            <div className="pos-qr-section pos-qr-intro">
              <QrCode size={38} aria-hidden="true" />
              <p>Hệ thống sẽ tạo phiếu thanh toán có QR động đúng số tiền và mã đơn.</p>
              <small>Đưa phiếu cho khách quét; đơn chỉ hoàn tất khi SePay xác nhận tiền về.</small>
            </div>
          )}

          {method === "card" && (
            <div className="pos-card-section">
              <CreditCard size={36} color="#5865e8" />
              <p>Xác nhận sau khi máy POS báo giao dịch thành công.</p>
              <label className="pos-card-reference" htmlFor="card-reference">
                <span>Mã giao dịch / 4 số cuối thẻ (không bắt buộc)</span>
                <input
                  id="card-reference"
                  value={cardReference}
                  onChange={(event) => setCardReference(event.target.value)}
                  maxLength={120}
                  placeholder="Ví dụ: 4821 hoặc mã POS"
                />
              </label>
            </div>
          )}
        </div>

        <div className="pos-checkout-footer">
          <button type="button" className="btn-cancel" onClick={onClose}>Hủy</button>
          <button
            type="button"
            className="btn-complete-pay"
            disabled={submitDisabled}
            onClick={() => onConfirmCheckout(method, cashGiven, cardReference.trim() || undefined)}
          >
            <Check size={18} />
            <span>{ctaLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
