import React from "react";

interface CatalogOption {
  id: string;
  name: string;
}

interface CatalogHeaderProps {
  title?: string;
  categories?: CatalogOption[];
  selectedCategory?: string;
  onSelectCategory?: (categoryId: string) => void;
}

export const CatalogHeader: React.FC<CatalogHeaderProps> = ({
  title = "Thực đơn",
  categories = [],
  selectedCategory = "all",
  onSelectCategory,
}) => {
  return (
    <div className="pos-catalog-heading">
      <div className="pos-catalog-header">
        <h1 className="pos-catalog-title">{title}</h1>
      </div>

      {categories.length > 0 && onSelectCategory ? (
        <div className="pos-category-tabs" role="tablist" aria-label="Danh mục món">
          {[{ id: "all", name: "Tất cả nhóm" }, ...categories].map((category) => (
            <button
              key={category.id}
              className={selectedCategory === category.id ? "active" : ""}
              onClick={() => onSelectCategory(category.id)}
              type="button"
              role="tab"
              aria-selected={selectedCategory === category.id}
            >
              {category.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

