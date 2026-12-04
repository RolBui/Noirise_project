import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Grid2x2,
  Move,
  RotateCcw,
  RotateCw,
  Square,
  Circle,
  X,
} from "lucide-react";
import { ActionButton } from "@kitchenflow/ui";
import type {
  PosDiningArea,
  PosDiningTable,
  PosFloorPlan,
  PosTableShape,
  PosTableStatus,
} from "../../api";
import { generateSeatLayout } from "./seatLayout";

export interface DraftTableGeometry {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  shape: PosTableShape;
}

export interface FloorPlanSaveInput {
  version: number;
  canvas_width: number;
  canvas_height: number;
  entrance_x: number | null;
  entrance_y: number | null;
  entrance_rotation: number;
  tables: DraftTableGeometry[];
}

interface FloorPlanCanvasProps {
  area: PosDiningArea;
  tables: PosDiningTable[];
  matchingTableIds?: Set<string>;
  selectedTableId: string;
  onSelectTable: (table: PosDiningTable) => void;
  editMode: boolean;
  savingLayout?: boolean;
  onSaveLayout?: (payload: FloorPlanSaveInput) => Promise<void>;
  onCancelEdit?: () => void;
}

const GRID_STEP = 12;

const TABLE_STATUS_COLORS: Record<
  PosTableStatus,
  { fill: string; stroke: string; text: string; subtext: string }
> = {
  available: {
    fill: "#ffffff",
    stroke: "#cbd5e1",
    text: "#0f172a",
    subtext: "#64748b",
  },
  occupied: {
    fill: "#eef0ff",
    stroke: "#5865e8",
    text: "#312e81",
    subtext: "#4338ca",
  },
  payment_pending: {
    fill: "#fff7ed",
    stroke: "#f59e0b",
    text: "#9a3412",
    subtext: "#c2410c",
  },
  paid: {
    fill: "#f0fdf4",
    stroke: "#16a34a",
    text: "#166534",
    subtext: "#15803d",
  },
  cleaning: {
    fill: "#fef2f2",
    stroke: "#ef4444",
    text: "#991b1b",
    subtext: "#dc2626",
  },
  reserved: {
    fill: "#fffbeb",
    stroke: "#d97706",
    text: "#92400e",
    subtext: "#b45309",
  },
  disabled: {
    fill: "#f8fafc",
    stroke: "#cbd5e1",
    text: "#94a3b8",
    subtext: "#94a3b8",
  },
};

function formatCompactMoney(amount: number) {
  if (!amount) return "";
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${amount}đ`;
}

function defaultFloorPlan(area: PosDiningArea): PosFloorPlan {
  return (
    area.floor_plan ?? {
      id: `fp-${area.id}`,
      area_id: area.id,
      name: area.name,
      version: 1,
      canvas_width: 1120,
      canvas_height: 660,
      entrance_x: 72,
      entrance_y: 330,
      entrance_rotation: 0,
    }
  );
}

export function FloorPlanCanvas({
  area,
  tables,
  matchingTableIds,
  selectedTableId,
  onSelectTable,
  editMode,
  savingLayout = false,
  onSaveLayout,
  onCancelEdit,
}: FloorPlanCanvasProps) {
  const plan = useMemo(() => defaultFloorPlan(area), [area]);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 1200, height: 540 });

  const [snapToGrid, setSnapToGrid] = useState(true);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const effectiveWidth = Math.max(plan.canvas_width, viewportSize.width);
  const effectiveHeight = Math.max(480, viewportSize.height);

  const [draftTables, setDraftTables] = useState<Record<string, DraftTableGeometry>>({});
  const [entrancePos, setEntrancePos] = useState<{
    x: number;
    y: number;
    rotation: number;
  }>({
    x: plan.entrance_x ?? 72,
    y: plan.entrance_y ?? Math.round(plan.canvas_height / 2),
    rotation: plan.entrance_rotation ?? 0,
  });

  const dragRef = useRef<
    | {
        kind: "table";
        tableId: string;
        startPointerX: number;
        startPointerY: number;
        originX: number;
        originY: number;
        moved: boolean;
      }
    | {
        kind: "entrance";
        startPointerX: number;
        startPointerY: number;
        originX: number;
        originY: number;
      }
    | null
  >(null);

  const buildInitialDrafts = useCallback((): Record<string, DraftTableGeometry> => {
    const next: Record<string, DraftTableGeometry> = {};
    tables.forEach((tbl, index) => {
      const col = index % 4;
      const row = Math.floor(index / 4);
      const fallbackX = 110 + col * 220;
      const fallbackY = 96 + row * 190;
      next[tbl.id] = {
        id: tbl.id,
        x: tbl.layout?.x ?? fallbackX,
        y: tbl.layout?.y ?? fallbackY,
        width: tbl.layout?.width ?? 132,
        height: tbl.layout?.height ?? 92,
        rotation: tbl.layout?.rotation ?? 0,
        shape: tbl.layout?.shape ?? tbl.shape ?? "rectangle",
      };
    });
    return next;
  }, [tables]);

  useEffect(() => {
    setDraftTables(buildInitialDrafts());
    setEntrancePos({
      x: plan.entrance_x ?? 72,
      y: plan.entrance_y ?? Math.round(plan.canvas_height / 2),
      rotation: plan.entrance_rotation ?? 0,
    });
    setDirty(false);
  }, [buildInitialDrafts, plan, editMode]);

  const snapValue = useCallback(
    (value: number) => (snapToGrid ? Math.round(value / GRID_STEP) * GRID_STEP : Math.round(value)),
    [snapToGrid],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<SVGSVGElement>) => {
      const activeDrag = dragRef.current;
      if (!activeDrag) return;

      const svgRect = svgRef.current?.getBoundingClientRect();
      const scaleX =
        svgRect && svgRect.width > 0 ? svgRect.width / effectiveWidth : 1;
      const scaleY =
        svgRect && svgRect.height > 0 ? svgRect.height / effectiveHeight : 1;
      const uniformScale = Math.min(scaleX, scaleY) || 1;

      const dx = (event.clientX - activeDrag.startPointerX) / uniformScale;
      const dy = (event.clientY - activeDrag.startPointerY) / uniformScale;

      if (activeDrag.kind === "entrance") {
        const maxX = effectiveWidth - 36;
        const maxY = effectiveHeight - 36;
        setEntrancePos((prev) => ({
          ...prev,
          x: Math.max(36, Math.min(maxX, snapValue(activeDrag.originX + dx))),
          y: Math.max(36, Math.min(maxY, snapValue(activeDrag.originY + dy))),
        }));
        setDirty(true);
        return;
      }

      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        activeDrag.moved = true;
      }
      setDraftTables((prev) => {
        const current = prev[activeDrag.tableId];
        if (!current) return prev;
        const minX = 24;
        const minY = 24;
        const maxX = Math.max(minX, effectiveWidth - current.width - 24);
        const maxY = Math.max(minY, effectiveHeight - current.height - 24);
        return {
          ...prev,
          [activeDrag.tableId]: {
            ...current,
            x: Math.max(minX, Math.min(maxX, snapValue(activeDrag.originX + dx))),
            y: Math.max(minY, Math.min(maxY, snapValue(activeDrag.originY + dy))),
          },
        };
      });
      setDirty(true);
    },
    [effectiveHeight, effectiveWidth, snapValue],
  );

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  const selectedDraft = selectedTableId ? draftTables[selectedTableId] : undefined;

  const updateSelectedDraft = (patch: Partial<DraftTableGeometry>) => {
    if (!selectedTableId) return;
    setDraftTables((prev) => {
      const current = prev[selectedTableId];
      if (!current) return prev;
      return {
        ...prev,
        [selectedTableId]: {
          ...current,
          ...patch,
        },
      };
    });
    setDirty(true);
  };

  const handleSave = async () => {
    if (!onSaveLayout) return;
    await onSaveLayout({
      version: plan.version,
      canvas_width: effectiveWidth,
      canvas_height: effectiveHeight,
      entrance_x: entrancePos.x,
      entrance_y: entrancePos.y,
      entrance_rotation: entrancePos.rotation,
      tables: Object.values(draftTables),
    });
    setDirty(false);
  };

  return (
    <div className="pos-floor-canvas-shell">
      <div className="pos-floor-canvas-bar">
        <div className="pos-floor-canvas-bar-left">
          <span className="pos-floor-area-chip">{area.name}</span>
          <span className="pos-floor-count-text">{tables.length} bàn</span>
          {editMode && dirty && (
            <span className="pos-floor-unsaved-badge">Chưa lưu thay đổi</span>
          )}
        </div>

        <div className="pos-floor-canvas-bar-right">
          {editMode && (
            <>
              <button
                type="button"
                className={`pos-floor-tool-btn ${snapToGrid ? "is-active" : ""}`}
                onClick={() => setSnapToGrid((prev) => !prev)}
                title="Bám lưới 12px"
              >
                <Grid2x2 size={14} />
                Bám lưới
              </button>

              {selectedDraft && (
                <div className="pos-floor-selected-tools">
                  <button
                    type="button"
                    className="pos-floor-tool-btn"
                    onClick={() =>
                      updateSelectedDraft({
                        rotation: (selectedDraft.rotation - 15 + 360) % 360,
                      })
                    }
                    title="Xoay trái 15°"
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    className="pos-floor-tool-btn"
                    onClick={() =>
                      updateSelectedDraft({
                        rotation: (selectedDraft.rotation + 15) % 360,
                      })
                    }
                    title="Xoay phải 15°"
                  >
                    <RotateCw size={14} />
                  </button>
                  <button
                    type="button"
                    className="pos-floor-tool-btn"
                    onClick={() =>
                      updateSelectedDraft({
                        shape:
                          selectedDraft.shape === "circle" ? "rectangle" : "circle",
                      })
                    }
                    title="Đổi dáng bàn (Chữ nhật / Tròn)"
                  >
                    {selectedDraft.shape === "circle" ? (
                      <Square size={14} />
                    ) : (
                      <Circle size={14} />
                    )}
                    {selectedDraft.shape === "circle" ? "Tròn" : "Chữ nhật"}
                  </button>
                  <button
                    type="button"
                    className="pos-floor-tool-btn"
                    onClick={() =>
                      updateSelectedDraft({
                        width: Math.min(240, selectedDraft.width + 16),
                      })
                    }
                    title="Tăng chiều rộng bàn"
                  >
                    +Rộng
                  </button>
                  <button
                    type="button"
                    className="pos-floor-tool-btn"
                    onClick={() =>
                      updateSelectedDraft({
                        width: Math.max(92, selectedDraft.width - 16),
                      })
                    }
                    title="Thu hẹp chiều rộng bàn"
                  >
                    -Rộng
                  </button>
                </div>
              )}

              <button
                type="button"
                className="pos-floor-tool-btn"
                onClick={() => {
                  setEntrancePos((prev) => ({
                    ...prev,
                    rotation: (prev.rotation + 90) % 360,
                  }));
                  setDirty(true);
                }}
                title="Xoay hướng mũi tên Lối vào"
              >
                <Move size={14} />
                Xoay lối vào
              </button>
            </>
          )}

          {editMode && (
            <div className="pos-floor-edit-actions">
              <ActionButton
                variant="secondary"
                disabled={savingLayout}
                onClick={() => {
                  setDraftTables(buildInitialDrafts());
                  setDirty(false);
                  onCancelEdit?.();
                }}
              >
                <X size={15} />
                Thoát
              </ActionButton>
              <ActionButton
                variant="primary"
                disabled={savingLayout || !dirty}
                onClick={() => void handleSave()}
              >
                <Check size={15} />
                {savingLayout ? "Đang lưu..." : "Lưu sơ đồ"}
              </ActionButton>
            </div>
          )}
        </div>
      </div>

      <div ref={viewportRef} className="pos-floor-canvas-viewport">
        <svg
          ref={svgRef}
          className={`pos-floor-svg ${editMode ? "is-edit-mode" : ""}`}
          viewBox={`0 0 ${effectiveWidth} ${effectiveHeight}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <defs>
            <pattern
              id={`floor-grid-${area.id}`}
              width={GRID_STEP * 2}
              height={GRID_STEP * 2}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M ${GRID_STEP * 2} 0 L 0 0 0 ${GRID_STEP * 2}`}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
            </pattern>
          </defs>

          {/* Full-width floor surface */}
          <rect
            x={0}
            y={0}
            width={effectiveWidth}
            height={effectiveHeight}
            fill="#f8fafc"
          />

          {editMode && (
            <rect
              x={0}
              y={0}
              width={effectiveWidth}
              height={effectiveHeight}
              fill={`url(#floor-grid-${area.id})`}
              pointerEvents="none"
              opacity={0.8}
            />
          )}

          {/* Entrance marker */}
          <g
            transform={`translate(${entrancePos.x}, ${entrancePos.y}) rotate(${entrancePos.rotation})`}
            style={{ cursor: editMode ? "grab" : "default" }}
            onPointerDown={(event) => {
              if (!editMode) return;
              event.stopPropagation();
              dragRef.current = {
                kind: "entrance",
                startPointerX: event.clientX,
                startPointerY: event.clientY,
                originX: entrancePos.x,
                originY: entrancePos.y,
              };
            }}
          >
            <rect
              x={-28}
              y={-15}
              width={56}
              height={30}
              rx={6}
              fill="#ffffff"
              stroke={editMode ? "#5865e8" : "#cbd5e1"}
              strokeWidth={editMode ? 1.5 : 1}
              strokeDasharray={editMode ? "4 2" : undefined}
            />
            <path
              d="M -14 0 L 8 0 M 3 -4 L 8 0 L 3 4"
              fill="none"
              stroke="#5865e8"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x={0}
              y={-21}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#64748b"
            >
              Lối vào
            </text>
          </g>

          {/* Tables & detached seats */}
          {tables.map((table) => {
            const geom = draftTables[table.id] ?? {
              id: table.id,
              x: table.layout?.x ?? 100,
              y: table.layout?.y ?? 100,
              width: table.layout?.width ?? 132,
              height: table.layout?.height ?? 92,
              rotation: table.layout?.rotation ?? 0,
              shape: table.shape ?? "rectangle",
            };

            const isSelected = selectedTableId === table.id;
            const isMatched = matchingTableIds ? matchingTableIds.has(table.id) : true;
            const palette = TABLE_STATUS_COLORS[table.status] ?? TABLE_STATUS_COLORS.available;
            const guestCount =
              table.status === "occupied" ||
              table.status === "payment_pending" ||
              table.status === "paid"
                ? table.guest_count || table.session?.covers || 0
                : 0;

            const seatLayout = generateSeatLayout(
              geom.shape,
              table.capacity,
              geom.width,
              geom.height,
              guestCount,
            );

            const cx = geom.x + geom.width / 2;
            const cy = geom.y + geom.height / 2;
            const circleRadius = Math.min(geom.width, geom.height) / 2;

            const subLabel =
              table.status === "cleaning"
                ? "Chờ dọn"
                : table.status === "payment_pending"
                  ? `${guestCount}/${table.capacity} · Chờ TT`
                  : table.status === "paid"
                    ? `${guestCount}/${table.capacity} · Đã TT`
                    : table.status === "occupied"
                      ? `${guestCount}/${table.capacity} khách`
                      : table.status === "reserved"
                        ? `${table.capacity} ghế · Đã đặt`
                        : table.status === "disabled"
                          ? "Tạm khóa"
                          : `${table.capacity} ghế`;

            const amountLabel =
              table.current_total > 0 ? formatCompactMoney(table.current_total) : "";

            return (
              <g
                key={table.id}
                transform={`translate(${cx}, ${cy}) rotate(${geom.rotation})`}
                opacity={isMatched ? 1 : 0.28}
                style={{ cursor: editMode ? "grab" : "pointer" }}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  if (!editMode) {
                    onSelectTable(table);
                    return;
                  }
                  onSelectTable(table);
                  dragRef.current = {
                    kind: "table",
                    tableId: table.id,
                    startPointerX: event.clientX,
                    startPointerY: event.clientY,
                    originX: geom.x,
                    originY: geom.y,
                    moved: false,
                  };
                }}
              >
                {/* Detached rectangular chairs matching capacity */}
                {seatLayout.seats.map((seat) => {
                  const isDisabled = table.status === "disabled";
                  const seatFill = isDisabled
                    ? "#f1f5f9"
                    : seat.occupied
                      ? "#5865e8"
                      : "#ffffff";
                  const seatStroke = isDisabled
                    ? "#cbd5e1"
                    : seat.occupied
                      ? "#4338ca"
                      : "#cbd5e1";

                  return (
                    <g
                      key={seat.index}
                      transform={`translate(${seat.x}, ${seat.y}) rotate(${seat.rotation})`}
                    >
                      {/* Main chair rectangle */}
                      <rect
                        x={-seat.width / 2}
                        y={-seat.height / 2}
                        width={seat.width}
                        height={seat.height}
                        rx={3}
                        fill={seatFill}
                        stroke={seatStroke}
                        strokeWidth={1.15}
                      />
                      {/* Short outer backrest detail */}
                      <line
                        x1={-seat.width / 2 + 3}
                        y1={-seat.height / 2 + 2.5}
                        x2={seat.width / 2 - 3}
                        y2={-seat.height / 2 + 2.5}
                        stroke={seat.occupied ? "#e0e7ff" : "#94a3b8"}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}

                {/* Selection ring */}
                {isSelected &&
                  (geom.shape === "circle" ? (
                    <circle
                      cx={0}
                      cy={0}
                      r={circleRadius + 4}
                      fill="none"
                      stroke="#5865e8"
                      strokeWidth={2}
                      strokeDasharray={editMode ? "5 3" : undefined}
                    />
                  ) : (
                    <rect
                      x={-geom.width / 2 - 4}
                      y={-geom.height / 2 - 4}
                      width={geom.width + 8}
                      height={geom.height + 8}
                      rx={8}
                      fill="none"
                      stroke="#5865e8"
                      strokeWidth={2}
                      strokeDasharray={editMode ? "5 3" : undefined}
                    />
                  ))}

                {/* Table body */}
                {geom.shape === "circle" ? (
                  <circle
                    cx={0}
                    cy={0}
                    r={circleRadius}
                    fill={palette.fill}
                    stroke={isSelected ? "#5865e8" : palette.stroke}
                    strokeWidth={isSelected ? 1.8 : 1.3}
                    strokeDasharray={table.status === "disabled" ? "4 3" : undefined}
                  />
                ) : (
                  <rect
                    x={-geom.width / 2}
                    y={-geom.height / 2}
                    width={geom.width}
                    height={geom.height}
                    rx={6}
                    fill={palette.fill}
                    stroke={isSelected ? "#5865e8" : palette.stroke}
                    strokeWidth={isSelected ? 1.8 : 1.3}
                    strokeDasharray={table.status === "disabled" ? "4 3" : undefined}
                  />
                )}

                {/* Upright text inside rotated table so label remains readable */}
                <g transform={`rotate(${-geom.rotation})`}>
                  <text
                    x={0}
                    y={amountLabel ? -8 : -3}
                    textAnchor="middle"
                    fontSize="12.5"
                    fontWeight="700"
                    fill={palette.text}
                  >
                    {table.name}
                  </text>
                  <text
                    x={0}
                    y={amountLabel ? 7 : 12}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="500"
                    fill={palette.subtext}
                  >
                    {subLabel}
                  </text>
                  {amountLabel && (
                    <text
                      x={0}
                      y={21}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#5865e8"
                    >
                      {amountLabel}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
