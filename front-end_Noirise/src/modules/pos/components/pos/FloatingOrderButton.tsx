import React, { useState, useEffect, useRef } from "react";
import { ChevronLeft, ShoppingBag, GripVertical } from "lucide-react";

interface FloatingOrderButtonProps {
  onOpen: () => void;
  itemCount: number;
}

export const FloatingOrderButton: React.FC<FloatingOrderButtonProps> = ({
  onOpen,
  itemCount,
}) => {
  // Y position in pixels, saved in localStorage or default to center
  const [posY, setPosY] = useState<number>(380);
  const [isDragging, setIsDragging] = useState(false);

  // Keep tracking references across events
  const dragRef = useRef<{
    startY: number;
    initialPosY: number;
    hasMoved: boolean;
  }>({
    startY: 0,
    initialPosY: 0,
    hasMoved: false,
  });

  // Load initial position from localStorage once mounted
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("kf_pos_floating_btn_top");
    if (saved) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed >= 85 && parsed <= window.innerHeight - 80) {
        setPosY(parsed);
        return;
      }
    }
    setPosY(Math.round(window.innerHeight / 2));
  }, []);

  // Keep button within viewport on window resize
  useEffect(() => {
    const handleResize = () => {
      setPosY((prev) => {
        const minTop = 85;
        const maxTop = Math.max(minTop, window.innerHeight - 80);
        if (prev > maxTop) return maxTop;
        if (prev < minTop) return minTop;
        return prev;
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Only primary button or touch point
    if (e.button !== 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    dragRef.current = {
      startY: e.clientY,
      initialPosY: posY,
      hasMoved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging) return;

    const deltaY = e.clientY - dragRef.current.startY;
    if (Math.abs(deltaY) > 5) {
      dragRef.current.hasMoved = true;
    }

    const minTop = 85;
    const maxTop = Math.max(minTop, window.innerHeight - 80);
    const newY = Math.min(Math.max(dragRef.current.initialPosY + deltaY, minTop), maxTop);
    setPosY(newY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (dragRef.current.hasMoved) {
      // Persist the custom dragged position
      if (typeof window !== "undefined") {
        localStorage.setItem("kf_pos_floating_btn_top", posY.toString());
      }
    } else {
      // User tapped or clicked without dragging -> Open the order panel
      onOpen();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      className={`pos-floating-order-reopen-btn ${isDragging ? "is-dragging" : ""}`}
      style={{
        top: `${posY}px`,
        transform: isDragging ? "translateY(-50%) scale(1.04)" : "translateY(-50%)",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      title="Đè kéo lên xuống để đổi vị trí, chạm để mở đơn hàng ( < )"
      aria-label="Mở đơn hàng"
    >
      <GripVertical size={14} className="pos-floating-grip" />
      <ChevronLeft size={20} strokeWidth={2.4} />
      <ShoppingBag size={18} />
      <span className="pos-floating-reopen-text">Đơn hàng</span>
      {itemCount > 0 && (
        <span className="pos-floating-count-badge">{itemCount}</span>
      )}
    </button>
  );
};
