import React, { useState, useEffect, useRef } from "react";
import { ChevronLeft, ShoppingBag, GripVertical } from "lucide-react";

interface FloatingOrderButtonProps {
  onOpen: () => void;
  itemCount: number;
}

const TOP_STORAGE_KEY = "kf_pos_floating_btn_top";
const MINIMIZED_STORAGE_KEY = "kf_pos_floating_btn_minimized";

export const FloatingOrderButton: React.FC<FloatingOrderButtonProps> = ({
  onOpen,
  itemCount,
}) => {
  const [posY, setPosY] = useState<number>(380);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragPreviewX, setDragPreviewX] = useState(0);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    initialPosY: number;
    currentPosY: number;
    hasMoved: boolean;
  }>({
    startX: 0,
    startY: 0,
    lastX: 0,
    initialPosY: 380,
    currentPosY: 380,
    hasMoved: false,
  });

  // Restore saved Y position & minimized dock state
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedTop = localStorage.getItem(TOP_STORAGE_KEY);
    if (savedTop) {
      const parsed = parseFloat(savedTop);
      if (!isNaN(parsed) && parsed >= 85 && parsed <= window.innerHeight - 80) {
        setPosY(parsed);
        dragRef.current.currentPosY = parsed;
      } else {
        const mid = Math.round(window.innerHeight / 2);
        setPosY(mid);
        dragRef.current.currentPosY = mid;
      }
    } else {
      const mid = Math.round(window.innerHeight / 2);
      setPosY(mid);
      dragRef.current.currentPosY = mid;
    }

    const savedMin = localStorage.getItem(MINIMIZED_STORAGE_KEY);
    if (savedMin === "true") {
      setIsMinimized(true);
    }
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
    if (e.button !== 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      initialPosY: posY,
      currentPosY: posY,
      hasMoved: false,
    };
    setDragPreviewX(0);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging) return;

    const deltaX = e.clientX - dragRef.current.startX;
    const deltaY = e.clientY - dragRef.current.startY;
    dragRef.current.lastX = e.clientX;

    if (Math.hypot(deltaX, deltaY) > 6) {
      dragRef.current.hasMoved = true;
    }

    // Update vertical position smoothly when moving up/down
    const minTop = 85;
    const maxTop = Math.max(minTop, window.innerHeight - 80);
    const nextY = Math.min(
      Math.max(dragRef.current.initialPosY + deltaY, minTop),
      maxTop,
    );
    dragRef.current.currentPosY = nextY;
    setPosY(nextY);

    // Tactile horizontal slide preview for POS touch swipe-dock
    if (!isMinimized) {
      // Swiping right tucks the bar toward the right screen edge
      setDragPreviewX(deltaX > 0 ? Math.min(68, deltaX) : Math.max(-14, deltaX * 0.25));
    } else {
      // Swiping left pulls the full tab back out
      setDragPreviewX(deltaX < 0 ? Math.max(-36, deltaX) : Math.min(8, deltaX * 0.2));
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    if (!isDragging) return;
    setIsDragging(false);
    setDragPreviewX(0);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (cancelled) return;

    if (!dragRef.current.hasMoved) {
      onOpen();
      return;
    }

    const totalDeltaX = dragRef.current.lastX - dragRef.current.startX;

    if (!isMinimized && totalDeltaX >= 28) {
      setIsMinimized(true);
      if (typeof window !== "undefined") {
        localStorage.setItem(MINIMIZED_STORAGE_KEY, "true");
      }
    } else if (isMinimized && totalDeltaX <= -24) {
      setIsMinimized(false);
      if (typeof window !== "undefined") {
        localStorage.setItem(MINIMIZED_STORAGE_KEY, "false");
      }
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(
        TOP_STORAGE_KEY,
        dragRef.current.currentPosY.toString(),
      );
    }
  };

  return (
    <button
      type="button"
      className={`pos-floating-order-reopen-btn ${isMinimized ? "is-minimized" : ""} ${isDragging ? "is-dragging" : ""}`}
      style={{
        top: `${posY}px`,
        transform: isDragging
          ? `translate(${dragPreviewX}px, -50%) scale(1.03)`
          : "translate(0, -50%)",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      title={
        isMinimized
          ? "Chạm để mở đơn hàng · Kéo sang trái để mở rộng · Kéo lên/xuống đổi vị trí"
          : "Chạm để mở đơn hàng · Kéo sang phải để thu gọn chỉ còn icon · Kéo lên/xuống đổi vị trí"
      }
      aria-label={isMinimized ? "Mở đơn hàng (thu gọn)" : "Mở đơn hàng"}
    >
      {!isMinimized && (
        <>
          <GripVertical size={14} className="pos-floating-grip" />
          <ChevronLeft size={19} strokeWidth={2.3} />
        </>
      )}

      <span className="pos-floating-icon-wrap">
        <ShoppingBag size={isMinimized ? 20 : 18} />
        {isMinimized && itemCount > 0 && (
          <span className="pos-floating-count-badge is-compact">
            {itemCount}
          </span>
        )}
      </span>

      {!isMinimized && (
        <>
          <span className="pos-floating-reopen-text">Đơn hàng</span>
          {itemCount > 0 && (
            <span className="pos-floating-count-badge">{itemCount}</span>
          )}
        </>
      )}
    </button>
  );
};
