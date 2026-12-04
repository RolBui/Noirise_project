import { Clock3, Copy, Printer, QrCode, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { type SepayPaymentDto } from "../../api";

interface SepayPaymentModalProps {
  isOpen: boolean;
  payment: SepayPaymentDto | null;
  onClose: () => void;
  onPrintPaymentRequest: () => void;
  onCancelPaymentRequest: () => void;
  onRetryPaymentRequest: () => void;
  isWorking?: boolean;
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatRemaining(expiresAt: string) {
  const milliseconds = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const totalSeconds = Math.ceil(milliseconds / 1000);
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function paymentStatus(status: SepayPaymentDto["status"]) {
  if (status === "paid") return "Đã nhận thanh toán";
  if (status === "expired") return "Mã QR đã hết hạn";
  if (status === "amount_mismatch") return "Số tiền nhận được chưa khớp";
  if (status === "cancelled") return "Yêu cầu QR đã hủy";
  return "Đang chờ SePay xác nhận tiền về";
}

export function SepayPaymentModal({
  isOpen,
  payment,
  onClose,
  onPrintPaymentRequest,
  onCancelPaymentRequest,
  onRetryPaymentRequest,
  isWorking = false,
}: SepayPaymentModalProps) {
  const [, setClockTick] = useState(0);

  useEffect(() => {
    if (!isOpen || payment?.status !== "pending") return;
    const timer = window.setInterval(() => setClockTick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, payment?.status]);

  if (!isOpen || !payment) return null;

  const canCopy = typeof navigator !== "undefined" && navigator.clipboard;
  const canRetry = ["expired", "amount_mismatch", "cancelled"].includes(payment.status);
  const copyPaymentCode = async () => {
    if (!canCopy) return;
    await navigator.clipboard.writeText(payment.payment_code);
  };

  return (
    <div className="pos-modal-overlay" role="dialog" aria-modal="true" aria-label="Phiếu thanh toán QR">
      <div className="pos-sepay-modal">
        <div className="pos-checkout-header">
          <div>
            <h2>Phiếu thanh toán QR</h2>
            <p>Đưa phiếu này cho khách quét. Đơn sẽ tự hoàn tất khi tiền được SePay xác nhận.</p>
          </div>
          <button type="button" className="pos-checkout-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="pos-sepay-body">
          <div className="pos-sepay-amount">
            <span>Số tiền thanh toán</span>
            <strong>{formatVnd(payment.expected_amount)}</strong>
          </div>

          <div className="pos-sepay-bank">
            <span>{payment.bank_name || "Ngân hàng"}</span>
            {payment.account_last_four && <strong>••••{payment.account_last_four}</strong>}
          </div>

          <div className="pos-sepay-qr-wrap">
            <img className="pos-sepay-qr" src={payment.qr_url} alt={`Mã QR thanh toán ${formatVnd(payment.expected_amount)}`} />
          </div>

          <div className="pos-sepay-code">
            <div>
              <span>Nội dung chuyển khoản</span>
              <strong>{payment.payment_code}</strong>
            </div>
            <button type="button" onClick={() => void copyPaymentCode()} disabled={!canCopy}>
              <Copy size={16} />
              Sao chép
            </button>
          </div>

          {payment.status === "pending" && (
            <div className="pos-sepay-expiry">
              <Clock3 size={16} />
              <span>Mã còn hiệu lực {formatRemaining(payment.expires_at)}</span>
            </div>
          )}

          <div className={`pos-sepay-status ${payment.status}`}>
            {payment.status === "pending" ? <Clock3 size={17} /> : <QrCode size={17} />}
            <span>{paymentStatus(payment.status)}</span>
          </div>
        </div>

        <div className="pos-checkout-footer pos-sepay-footer">
          {payment.status === "pending" ? (
            <button type="button" className="btn-cancel" onClick={onCancelPaymentRequest} disabled={isWorking}>
              Hủy yêu cầu QR
            </button>
          ) : (
            <button type="button" className="btn-cancel" onClick={onClose}>Đóng</button>
          )}
          <button type="button" className="btn-secondary-pay" onClick={onPrintPaymentRequest}>
            <Printer size={16} />
            In phiếu QR
          </button>
          {canRetry && (
            <button type="button" className="btn-complete-pay" onClick={onRetryPaymentRequest} disabled={isWorking}>
              <RotateCcw size={16} />
              Tạo QR mới
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
