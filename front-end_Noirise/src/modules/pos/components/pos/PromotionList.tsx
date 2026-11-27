import React from "react";
import { Tag, Check, Percent, Gift, Calendar, ArrowRight } from "lucide-react";

export interface PromotionItem {
  id: string;
  code: string;
  title: string;
  description: string;
  type: "percentage" | "fixed";
  value: number; // e.g. 10 for 10%, or 50000 for 50k
  minOrderAmt: number;
  validUntil: string;
}

export const AVAILABLE_PROMOTIONS: PromotionItem[] = [
  {
    id: "p1",
    code: "VIP10",
    title: "Khách hàng thân thiết VIP",
    description: "Giảm 10% tổng hóa đơn cho khách thẻ VIP/hội viên.",
    type: "percentage",
    value: 10,
    minOrderAmt: 100000,
    validUntil: "Hôm nay",
  },
  {
    id: "p2",
    code: "HAPPY50K",
    title: "Happy Hour Giờ Vàng",
    description: "Giảm trực tiếp 50.000đ cho đơn hàng ăn trưa từ 300.000đ.",
    type: "fixed",
    value: 50000,
    minOrderAmt: 300000,
    validUntil: "11:00 - 14:00",
  },
  {
    id: "p3",
    code: "COMBO15",
    title: "Ưu đãi tiệc gia đình / Nhóm",
    description: "Giảm 15% khi tổng tiền đơn hàng đạt từ 800.000đ.",
    type: "percentage",
    value: 15,
    minOrderAmt: 800000,
    validUntil: "Hôm nay",
  },
  {
    id: "p4",
    code: "KHACHMOI",
    title: "Chào mừng khách mới",
    description: "Giảm 20.000đ cho khách hàng lần đầu trải nghiệm.",
    type: "fixed",
    value: 20000,
    minOrderAmt: 150000,
    validUntil: "Không giới hạn",
  },
];

interface PromotionListProps {
  currentOrderSubtotal: number;
  activePromoCode?: string;
  onApplyPromotion: (promo: PromotionItem) => void;
  onRemovePromotion: () => void;
  onSwitchToCatalog: () => void;
}

export const PromotionList: React.FC<PromotionListProps> = ({
  currentOrderSubtotal,
  activePromoCode,
  onApplyPromotion,
  onRemovePromotion,
  onSwitchToCatalog,
}) => {
  const formatVnd = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="pos-promo-container">
      <div className="pos-promo-header">
        <div>
          <h1 className="pos-catalog-title">Chương trình khuyến mãi</h1>
          <p style={{ margin: "4px 0 0 0", color: "#888c94", fontSize: "13.5px" }}>
            Tra cứu ưu đãi đang hiệu lực và chọn áp dụng trực tiếp vào đơn hàng hiện tại.
          </p>
        </div>

        <button
          type="button"
          className="pos-btn-back-catalog"
          onClick={onSwitchToCatalog}
        >
          <span>Quay lại Thực đơn</span>
          <ArrowRight size={15} />
        </button>
      </div>

      {activePromoCode && (
        <div className="pos-promo-active-banner">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="badge">ĐANG ÁP DỤNG</span>
            <strong>Mã: {activePromoCode}</strong>
          </div>
          <button
            type="button"
            className="pos-btn-remove-promo"
            onClick={onRemovePromotion}
          >
            Gỡ khuyến mãi
          </button>
        </div>
      )}

      {/* Grid of promotions */}
      <div className="pos-promo-grid">
        {AVAILABLE_PROMOTIONS.map((promo) => {
          const isApplied = activePromoCode === promo.code;
          const isEligible = currentOrderSubtotal >= promo.minOrderAmt;

          return (
            <div
              key={promo.id}
              className={`pos-promo-card ${isApplied ? "applied" : ""} ${!isEligible ? "disabled" : ""}`}
            >
              <div className="pos-promo-card-left">
                <div className="pos-promo-icon-box">
                  {promo.type === "percentage" ? (
                    <Percent size={24} />
                  ) : (
                    <Gift size={24} />
                  )}
                </div>
              </div>

              <div className="pos-promo-card-content">
                <div className="pos-promo-top-tags">
                  <span className="pos-promo-code-tag">{promo.code}</span>
                  <span className="pos-promo-time">
                    <Calendar size={12} /> {promo.validUntil}
                  </span>
                </div>

                <h3 className="pos-promo-name">{promo.title}</h3>
                <p className="pos-promo-desc">{promo.description}</p>

                <div className="pos-promo-condition">
                  <span>Điều kiện: Đơn từ {formatVnd(promo.minOrderAmt)}</span>
                  {currentOrderSubtotal > 0 && !isEligible && (
                    <small style={{ color: "#ef4444", fontWeight: 600 }}>
                      (Còn thiếu {formatVnd(promo.minOrderAmt - currentOrderSubtotal)})
                    </small>
                  )}
                </div>

                <div className="pos-promo-footer">
                  <span className="pos-promo-discount-val">
                    {promo.type === "percentage"
                      ? `Giảm ${promo.value}%`
                      : `Giảm ${formatVnd(promo.value)}`}
                  </span>

                  {isApplied ? (
                    <button
                      type="button"
                      className="pos-promo-apply-btn applied"
                      onClick={onRemovePromotion}
                    >
                      <Check size={14} />
                      Đã áp dụng
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="pos-promo-apply-btn"
                      disabled={currentOrderSubtotal > 0 && !isEligible}
                      onClick={() => onApplyPromotion(promo)}
                    >
                      Áp dụng mã
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

