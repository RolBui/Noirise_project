import type { PosTableShape } from "../../api";

export interface SeatPosition {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees relative to local table coordinates so the chair backrest faces outward. */
  rotation: number;
  occupied: boolean;
}

export interface SeatLayoutResult {
  seats: SeatPosition[];
  boundsWidth: number;
  boundsHeight: number;
}

const CHAIR_WIDTH = 20;
const CHAIR_DEPTH = 13;
const SEAT_GAP = 7;

interface EdgeDistribution {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

function distributeRectSeats(capacity: number): EdgeDistribution {
  const safeCap = Math.max(1, Math.min(24, Math.floor(capacity)));
  if (safeCap === 1) return { top: 0, bottom: 1, left: 0, right: 0 };
  if (safeCap === 2) return { top: 1, bottom: 1, left: 0, right: 0 };
  if (safeCap === 3) return { top: 2, bottom: 1, left: 0, right: 0 };
  if (safeCap === 4) return { top: 2, bottom: 2, left: 0, right: 0 };
  if (safeCap === 5) return { top: 2, bottom: 2, left: 0, right: 1 };
  if (safeCap === 6) return { top: 3, bottom: 3, left: 0, right: 0 };
  if (safeCap === 7) return { top: 3, bottom: 3, left: 0, right: 1 };
  if (safeCap === 8) return { top: 3, bottom: 3, left: 1, right: 1 };

  const left = 1;
  const right = 1;
  const remaining = safeCap - left - right;
  const top = Math.ceil(remaining / 2);
  const bottom = remaining - top;
  return { top, bottom, left, right };
}

function spreadAlongSpan(span: number, count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const inset = Math.min(20, span * 0.16);
  const usable = Math.max(20, span - inset * 2);
  return Array.from({ length: count }, (_, idx) => {
    const ratio = idx / (count - 1);
    return -usable / 2 + ratio * usable;
  });
}

/**
 * Generates deterministic 2D chair positions detached cleanly from the table edge
 * so seats remain crisp, ordered, and never collide with the table body.
 */
export function generateSeatLayout(
  shape: PosTableShape,
  capacity: number,
  width: number,
  height: number,
  guestCount: number,
): SeatLayoutResult {
  const safeCap = Math.max(1, Math.floor(capacity));
  const safeGuests = Math.max(0, Math.min(safeCap, Math.floor(guestCount)));
  const seats: SeatPosition[] = [];

  if (shape === "circle") {
    const diameter = Math.max(width, height);
    const radius = diameter / 2 + SEAT_GAP + CHAIR_DEPTH / 2;
    const startAngleRad = -Math.PI / 2;
    for (let index = 0; index < safeCap; index += 1) {
      const angle = startAngleRad + (index * Math.PI * 2) / safeCap;
      const angleDeg = (angle * 180) / Math.PI;
      seats.push({
        index,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        width: CHAIR_WIDTH,
        height: CHAIR_DEPTH,
        // At rotation=0 the backrest is at top (away from table when placed above center);
        // rotating by angleDeg + 90 keeps backrest facing radially outward.
        rotation: angleDeg + 90,
        occupied: index < safeGuests,
      });
    }
    const outer = radius * 2 + CHAIR_WIDTH;
    return { seats, boundsWidth: outer, boundsHeight: outer };
  }

  const dist = distributeRectSeats(safeCap);
  let cursor = 0;

  // Top edge (chairs face downward toward table; backrest at top -> rotation 0)
  for (const offsetX of spreadAlongSpan(width, dist.top)) {
    seats.push({
      index: cursor,
      x: offsetX,
      y: -(height / 2 + SEAT_GAP + CHAIR_DEPTH / 2),
      width: CHAIR_WIDTH,
      height: CHAIR_DEPTH,
      rotation: 0,
      occupied: cursor < safeGuests,
    });
    cursor += 1;
  }

  // Right edge (backrest faces right -> rotation 90)
  for (const offsetY of spreadAlongSpan(height, dist.right)) {
    seats.push({
      index: cursor,
      x: width / 2 + SEAT_GAP + CHAIR_DEPTH / 2,
      y: offsetY,
      width: CHAIR_WIDTH,
      height: CHAIR_DEPTH,
      rotation: 90,
      occupied: cursor < safeGuests,
    });
    cursor += 1;
  }

  // Bottom edge (backrest faces bottom -> rotation 180)
  for (const offsetX of spreadAlongSpan(width, dist.bottom)) {
    seats.push({
      index: cursor,
      x: offsetX,
      y: height / 2 + SEAT_GAP + CHAIR_DEPTH / 2,
      width: CHAIR_WIDTH,
      height: CHAIR_DEPTH,
      rotation: 180,
      occupied: cursor < safeGuests,
    });
    cursor += 1;
  }

  // Left edge (backrest faces left -> rotation -90)
  for (const offsetY of spreadAlongSpan(height, dist.left)) {
    seats.push({
      index: cursor,
      x: -(width / 2 + SEAT_GAP + CHAIR_DEPTH / 2),
      y: offsetY,
      width: CHAIR_WIDTH,
      height: CHAIR_DEPTH,
      rotation: -90,
      occupied: cursor < safeGuests,
    });
    cursor += 1;
  }

  const extraX = (dist.left > 0 ? 1 : 0) + (dist.right > 0 ? 1 : 0);
  const extraY = (dist.top > 0 ? 1 : 0) + (dist.bottom > 0 ? 1 : 0);
  return {
    seats,
    boundsWidth: width + extraX * (SEAT_GAP + CHAIR_DEPTH),
    boundsHeight: height + extraY * (SEAT_GAP + CHAIR_DEPTH),
  };
}
