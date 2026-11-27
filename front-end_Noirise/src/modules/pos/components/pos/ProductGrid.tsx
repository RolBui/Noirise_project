import React from "react";
import { type ProductItem } from "../../types";
import { ProductCard } from "./ProductCard";

interface ProductGridProps {
  products: ProductItem[];
  onSelectProduct: (product: ProductItem) => void;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  onSelectProduct,
}) => {
  if (products.length === 0) {
    return (
      <div className="pos-catalog-empty">
        <div className="pos-catalog-empty-icon" aria-hidden="true">🍽️</div>
        <h3>Không tìm thấy món ăn phù hợp</h3>
        <p>Vui lòng chọn danh mục khác hoặc thử tìm kiếm với từ khóa khác.</p>
      </div>
    );
  }

  return (
    <div className="pos-product-grid">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          onSelect={onSelectProduct}
        />
      ))}
    </div>
  );
};
