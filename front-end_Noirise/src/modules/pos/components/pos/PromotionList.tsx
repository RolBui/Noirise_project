import React, { useMemo, useState } from "react";
import { Calendar, Coins, Gift, Percent, Ticket, Utensils, X } from "lucide-react";
import { ListToolbar, PageShell, Panel } from "@kitchenflow/ui";
import type { PosPromotion } from "../../api";

export type PromotionItem = PosPromotion;

interface PromotionListProps {
  promotions: PosPromotion[];
  currentOrderSubtotal: number;
  activePromoCode?: string;
  onApplyPromotion: (code: string) => void;
  onRemovePromotion: () => void;
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency", currency: "VND", maximumFractionDigits: 0,
  }).format(value);
}

function scheduleLabel(promotion: PosPromotion) {
  if (promotion.start_time || promotion.end_time) {
    return `${promotion.start_time || "00:00"} – ${promotion.end_time || "23:59"}`;
  }
  if (promotion.ends_at) {
    return `Đến ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" }).format(new Date(promotion.ends_at))}`;
  }
  return "Đang áp dụng";
}

function benefitLabel(promotion: PosPromotion) {
  if (promotion.discount_type === "percentage") return `Giảm ${promotion.discount_value}%`;
  if (promotion.discount_type === "fixed") return `Giảm ${formatVnd(promotion.discount_value)}`;
  if (promotion.gift_items.length) {
    return `Tặng ${promotion.gift_items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(", ")}`;
  }
  return `Tặng ${promotion.discount_value || 1} món / đồ uống`;
}

export const PromotionList: React.FC<PromotionListProps> = ({
  promotions, currentOrderSubtotal, activePromoCode, onApplyPromotion, onRemovePromotion,
}) => {
  const [typedCode, setTypedCode] = useState("");
  const normalizedTypedCode = typedCode.trim().toUpperCase();
  const hasOrder = currentOrderSubtotal > 0;
  const matchingTypedPromotion = useMemo(
    () => promotions.find((promotion) => promotion.code === normalizedTypedCode),
    [normalizedTypedCode, promotions],
  );

  return (
    <div
      className="pos-history-container pos-promotion-page"
      style={{ padding: 0, flex: 1, minHeight: 0 }}
    >
      <PageShell title="Chương trình khuyến mãi">
        <Panel className="pos-order-history-panel">
          <div className="border-b border-outline-variant">
            <ListToolbar
              value={typedCode}
              onChange={(value) => setTypedCode(value.toUpperCase())}
              placeholder="Nhập mã khuyến mãi"
              actions={(
                <button
                  type="button"
                  className="pos-promo-apply-btn"
                  disabled={!hasOrder || !matchingTypedPromotion}
                  onClick={() => matchingTypedPromotion && onApplyPromotion(matchingTypedPromotion.code)}
                >
                  Áp dụng
                </button>
              )}
            />
          </div>

          <div className="pos-promo-panel-body">

          <div className="pos-promo-grid">
            {promotions.map((promotion) => {
              const isApplied = activePromoCode === promotion.code;
              const isEligible = hasOrder && currentOrderSubtotal >= promotion.min_order_amt;
              return (
                <article key={promotion.id} className={`pos-promo-card ${isApplied ? "applied" : ""} ${!isEligible ? "disabled" : ""}`}>
                  <div className="pos-promo-voucher-top">
                    <span className="pos-promo-voucher-watermark" aria-hidden="true">
                      {promotion.discount_type === "percentage" ? <Percent size={54} /> : <Gift size={54} />}
                    </span>
                    <span className="pos-promo-voucher-kicker">
                      {promotion.discount_type === "percentage" ? <Percent size={13} /> : <Gift size={13} />}
                      PHIẾU ƯU ĐÃI
                    </span>
                    <div className="pos-promo-voucher-hero">{benefitLabel(promotion)}</div>
                  </div>
                  <div className="pos-promo-ticket-divider" aria-hidden="true">
                    <span className="pos-promo-notch left" />
                    <span className="pos-promo-dash" />
                    <span className="pos-promo-notch right" />
                  </div>
                  <div className="pos-promo-card-content">
                    <div className="pos-promo-top-tags">
                      <span className="pos-promo-code-tag">{promotion.code}</span>
                      <span className="pos-promo-time"><Calendar size={11} />{scheduleLabel(promotion)}</span>
                    </div>
                    <h3 className="pos-promo-name" title={promotion.name}>{promotion.name}</h3>
                    <div className="pos-promo-condition">
                      <span className="pos-promo-meta-row">
                        <Coins size={12} />
                        Đơn từ {formatVnd(promotion.min_order_amt)}
                      </span>
                      {!hasOrder ? (
                        <small className="pos-promo-meta-row">
                          <Utensils size={12} />
                          Thêm món để áp dụng
                        </small>
                      ) : !isEligible ? (
                        <small className="pos-promo-meta-row text-red-600">
                          <Utensils size={12} />
                          Thiếu {formatVnd(promotion.min_order_amt - currentOrderSubtotal)}
                        </small>
                      ) : null}
                    </div>
                    <div className="pos-promo-footer">
                      {isApplied ? (
                        <button type="button" className="pos-promo-apply-btn applied w-full" onClick={onRemovePromotion}>
                          <X size={14} />
                          Hủy áp dụng
                        </button>
                      ) : (
                        <button type="button" className="pos-promo-apply-btn w-full" disabled={!isEligible} onClick={() => onApplyPromotion(promotion.code)}>
                          <Ticket size={14} />
                          Áp dụng mã
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {!promotions.length && <div className="pos-promo-empty">Hiện chưa có chương trình khuyến mãi nào đang hiệu lực.</div>}
          </div>
        </Panel>
      </PageShell>
    </div>
  );
};
