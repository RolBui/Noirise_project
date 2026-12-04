import React, { useEffect, useRef } from "react";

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
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      const state = dragState.current;
      const el = scrollerRef.current;
      if (!state.active || !el) return;
      const dx = event.clientX - state.startX;
      if (Math.abs(dx) > 4) state.moved = true;
      el.scrollLeft = state.scrollLeft - dx;
    };

    const handleMouseUp = () => {
      if (!dragState.current.active) return;
      dragState.current.active = false;
      window.setTimeout(() => {
        dragState.current.moved = false;
      }, 0);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  return (
    <div className="pos-catalog-heading">
      <div className="pos-catalog-header">
        <h1 className="pos-catalog-title">{title}</h1>
      </div>

      {categories.length > 0 && onSelectCategory ? (
        <div
          ref={scrollerRef}
          className="pos-category-tabs"
          role="tablist"
          aria-label="Danh mục món"
          onWheel={(event) => {
            const el = scrollerRef.current;
            if (!el) return;
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              el.scrollLeft += event.deltaY;
            }
          }}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            const el = scrollerRef.current;
            if (!el) return;
            dragState.current = {
              active: true,
              startX: event.clientX,
              scrollLeft: el.scrollLeft,
              moved: false,
            };
          }}
        >
          {[{ id: "all", name: "Tất cả nhóm" }, ...categories].map((category) => (
            <button
              key={category.id}
              className={selectedCategory === category.id ? "active" : ""}
              onClick={() => {
                if (dragState.current.moved) return;
                onSelectCategory(category.id);
              }}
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
