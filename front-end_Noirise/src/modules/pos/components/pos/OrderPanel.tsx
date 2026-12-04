import React from "react";
import { ChevronRight, Printer, ShoppingBag, Send, CreditCard } from "lucide-react";
import { type CartLineItem, OrderItem } from "./OrderItem";

interface OrderPanelProps {
  items: CartLineItem[];
  orderType?: string;
  taxRate?: number;
  discountAmt?: number;
  discountCode?: string;
  giftSummary?: string;
  onClearOrder: () => void;
  onClose?: () => void;
  onIncrementItem: (productId: string) => void;
  onDecrementItem: (productId: string) => void;
  onRemoveItem: (productId: string) => void;
  onPrintBills: () => void;
  onSendKitchen?: () => void;
  canSendKitchen?: boolean;
  onOpenCheckout?: () => void;
  onOpenPromotions?: () => void;
}

export const OrderPanel: React.FC<OrderPanelProps> = ({
  items,
  orderType = "Mang về",
  taxRate = 0.1,
  discountAmt = 0,
  giftSummary,
  onClearOrder,
  onClose,
  onIncrementItem,
  onDecrementItem,
  onRemoveItem,
  onPrintBills,
  onSendKitchen,
  canSendKitchen = false,
  onOpenCheckout,
  onOpenPromotions,
}) => {
  const subtotal = items.reduce(
    (sum, line) => sum + line.product.price * line.qty,
    0,
  );
  const discountedSubtotal = Math.max(0, subtotal - discountAmt);
  const tax = Math.round(discountedSubtotal * taxRate);
  const total = discountedSubtotal + tax;

  const formatMoney = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <aside className="pos-order-panel">
      {/* Order Header */}
      <div className="pos-order-header">
        <div className="pos-order-header-text">
          <h2 className="pos-order-title">Đơn hàng</h2>
          <span className="pos-order-takeout">{orderType}</span>
        </div>
        <button
          className="pos-order-close-btn"
          onClick={onClose || onClearOrder}
          type="button"
          aria-label="Thu gọn đơn hàng"
          title="Thu gọn đơn hàng qua phải ( > )"
        >
          <ChevronRight size={20} strokeWidth={2.4} />
        </button>
      </div>

      {/* Cart Items List */}
      <div className="pos-order-list">
        {items.length === 0 ? (
          <div className="pos-order-empty">
            <ShoppingBag size={36} strokeWidth={1.5} color="#9aa0a9" />
            <span>
              Chưa có món trong đơn.
              <br />
              Chạm vào món bất kỳ để gọi món.
            </span>
          </div>
        ) : (
          items.map((line) => (
            <OrderItem
              key={line.product.id}
              item={line}
              onIncrement={() => onIncrementItem(line.product.id)}
              onDecrement={() => onDecrementItem(line.product.id)}
              onRemove={() => onRemoveItem(line.product.id)}
            />
          ))
        )}
      </div>

      {/* Fixed Sticky Order Footer */}
      <div className="pos-order-footer">
        <div className="pos-summary-line">
          <span>Tạm tính</span>
          <strong>{formatMoney(subtotal)}</strong>
        </div>

        {discountAmt > 0 && (
          <div className="pos-summary-line" style={{ color: "#059669" }}>
            <span>Giảm giá</span>
            <strong>-{formatMoney(discountAmt)}</strong>
          </div>
        )}

        {giftSummary && (
          <div className="pos-summary-line" style={{ color: "#059669" }}>
            <span>Tặng kèm</span>
            <strong>{giftSummary}</strong>
          </div>
        )}

        <div className="pos-summary-line">
          <span>Thuế VAT (10%)</span>
          <strong>{formatMoney(tax)}</strong>
        </div>

        <div className="pos-dashed-separator" />

        <div className="pos-total-line">
          <span>Tổng cộng</span>
          <span className="pos-total-amt">{formatMoney(total)}</span>
        </div>

        {canSendKitchen && onSendKitchen && (
          <button
            onClick={onSendKitchen}
            disabled={items.length === 0}
            type="button"
            className="pos-send-kitchen-btn"
          >
            <Send size={15} />
            <span>Gửi xuống bếp</span>
          </button>
        )}

        {/* Primary Checkout Button */}
        {onOpenCheckout ? (
          <button
            className="pos-print-btn pos-checkout-btn"
            onClick={onOpenCheckout}
            disabled={items.length === 0}
            type="button"
          >
            <CreditCard size={18} />
            <span>Thanh toán</span>
          </button>
        ) : (
          <button
            className="pos-print-btn"
            onClick={onPrintBills}
            disabled={items.length === 0}
            type="button"
            aria-label="In hóa đơn thanh toán"
          >
            <Printer size={18} />
            <span>In hóa đơn</span>
          </button>
        )}
      </div>
    </aside>
  );
};
