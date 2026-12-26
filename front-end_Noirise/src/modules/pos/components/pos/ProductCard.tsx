import React, { useState } from "react";
import { type ProductItem } from "../../types";
import { resolveMediaUrl } from "../../api";
import { DishIcon } from "./DishIcon";

interface ProductCardProps {
  product: ProductItem;
  onSelect: (product: ProductItem) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
}) => {
  const [imgError, setImgError] = useState(false);
  const formattedPrice = new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(product.price);

  const mediaUrl = resolveMediaUrl(product.image_url, { width: 480 });

  return (
    <div
      className="pos-product-card"
      onClick={() => onSelect(product)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(product);
        }
      }}
      aria-label={`Thêm ${product.name} giá ${formattedPrice}`}
    >
      <div className="pos-product-card-img-wrap">
        {mediaUrl && !imgError ? (
          <img
            src={mediaUrl}
            alt={product.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="pos-product-card-img"
          />
        ) : (
          <DishIcon category={product.category} name={product.name} size={68} />
        )}
      </div>
      <div className="pos-product-card-info">
        <div className="pos-product-card-name" title={product.name}>
          {product.name}
        </div>
        <div className="pos-product-card-price">{formattedPrice}</div>
      </div>
    </div>
  );
};

