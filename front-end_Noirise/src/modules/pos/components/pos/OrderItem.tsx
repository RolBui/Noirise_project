import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { type ProductItem } from "../../types";
import { resolveMediaUrl } from "../../api";
import { DishIcon } from "./DishIcon";

export interface CartLineItem {
  product: ProductItem;
  qty: number;
  note?: string;
}

interface OrderItemProps {
  item: CartLineItem;
  onIncrement: () => void;
  onDecrement: () => void;
  onRemove: () => void;
}

export const OrderItem: React.FC<OrderItemProps> = ({
  item,
  onIncrement,
  onDecrement,
}) => {
  const [imgError, setImgError] = useState(false);
  const formatMoney = (val: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const mediaUrl = resolveMediaUrl(item.product.image_url, { width: 160 });

  return (
    <div className="pos-order-item-card">
      <div className="pos-order-item-thumb">
        {mediaUrl && !imgError ? (
          <img
            src={mediaUrl}
            alt={item.product.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="pos-order-item-img"
          />
        ) : (
          <DishIcon category={item.product.category} name={item.product.name} size={48} />
        )}
      </div>

      <div className="pos-order-item-details">
        <div className="pos-order-item-name" title={item.product.name}>
          {item.product.name}
        </div>
        <div className="pos-order-item-price">
          {formatMoney(item.product.price)}
        </div>
        {item.note && (
          <div className="pos-order-item-note" title={item.note}>
            📝 {item.note}
          </div>
        )}
      </div>

      <div className="pos-order-item-actions">
        <div className="pos-qty-stepper">
          <button
            type="button"
            className="pos-qty-btn pos-qty-minus"
            onClick={onDecrement}
            title="Giảm số lượng"
            aria-label="Giảm số lượng"
          >
            <Minus size={15} />
          </button>
          <span className="pos-qty-val">{item.qty}</span>
          <button
            type="button"
            className="pos-qty-btn pos-qty-plus"
            onClick={onIncrement}
            title="Tăng số lượng"
            aria-label="Tăng số lượng"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};

