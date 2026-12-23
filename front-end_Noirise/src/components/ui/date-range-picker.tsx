"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/src/lib/utils";

export interface DateRangeValue {
  from: string | null; // YYYY-MM-DD
  to: string | null; // YYYY-MM-DD
}

interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  className?: string;
  variant?: "default" | "ghost";
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const MONTH_NAMES = [
  "Tháng 1",
  "Tháng 2",
  "Tháng 3",
  "Tháng 4",
  "Tháng 5",
  "Tháng 6",
  "Tháng 7",
  "Tháng 8",
  "Tháng 9",
  "Tháng 10",
  "Tháng 11",
  "Tháng 12",
];

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatViDate(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

function buildCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  return Array.from({ length: 42 }, (_, idx) => {
    const cell = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + idx,
    );
    return {
      ymd: toYmd(cell),
      dayNumber: cell.getDate(),
      inCurrentMonth: cell.getMonth() === month && cell.getFullYear() === year,
    };
  });
}

export function DateRangePicker({
  value,
  onChange,
  className,
  variant = "default",
}: DateRangePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState<number>(() =>
    value.from
      ? Number(value.from.slice(0, 4)) || today.getFullYear()
      : today.getFullYear(),
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    value.from ? (Number(value.from.slice(5, 7)) || 1) - 1 : today.getMonth(),
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        containerRef.current &&
        target &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const calendarDays = useMemo(
    () => buildCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const yearOptions = useMemo(() => {
    const base = today.getFullYear();
    return Array.from({ length: 7 }, (_, i) => base - 3 + i);
  }, [today]);

  const handleSelectDay = (ymd: string) => {
    if (!value.from || (value.from && value.to)) {
      onChange({ from: ymd, to: null });
      return;
    }
    if (ymd < value.from) {
      onChange({ from: ymd, to: value.from });
    } else {
      onChange({ from: value.from, to: ymd });
    }
    setOpen(false);
  };

  const applyPreset = (days: number | "month") => {
    const end = new Date();
    const start =
      days === "month"
        ? new Date(end.getFullYear(), end.getMonth(), 1)
        : new Date(end.getFullYear(), end.getMonth(), end.getDate() - days);
    onChange({ from: toYmd(start), to: toYmd(end) });
    setViewYear(start.getFullYear());
    setViewMonth(start.getMonth());
    setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const hasValue = Boolean(value.from || value.to);
  const titleText =
    value.from && value.to
      ? `Khoảng ngày: ${formatViDate(value.from)} - ${formatViDate(value.to)}`
      : value.from
        ? `Từ ngày ${formatViDate(value.from)}`
        : "Lọc theo khoảng ngày";

  return (
    <div ref={containerRef} className={cn("relative shrink-0", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={titleText}
        aria-label={titleText}
        className={cn(
          "relative inline-flex min-h-0 items-center justify-center rounded-[6px] p-0 transition-colors",
          variant === "ghost" ? "h-8 w-8 border-0 bg-transparent" : "h-[40px] w-[40px] border",
          hasValue
            ? variant === "ghost"
              ? "text-primary hover:bg-surface-container-low"
              : "border-primary/50 bg-primary/10 text-primary"
            : variant === "ghost"
              ? "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
              : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface",
        )}
      >
        <Calendar className="size-4 shrink-0" />
        {hasValue && (
          <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-[calc(100%+6px)] z-40 w-[264px] rounded-[6px] border border-outline-variant bg-surface p-2.5 shadow-lg"
          role="dialog"
          aria-label="Chọn khoảng ngày"
        >
          {/* Month / Year header */}
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="inline-flex h-7 w-7 min-h-0 shrink-0 items-center justify-center rounded-[6px] border border-outline-variant p-0 text-on-surface-variant hover:bg-surface-container-low"
              aria-label="Tháng trước"
            >
              <ChevronLeft className="size-3.5" />
            </button>

            <div className="flex items-center gap-1">
              <select
                aria-label="Chọn tháng"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="h-7 min-h-0 w-auto rounded-[6px] border border-outline-variant bg-surface px-1.5 py-0 !text-[12px] font-semibold text-on-surface outline-none"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Chọn năm"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="h-7 min-h-0 w-auto rounded-[6px] border border-outline-variant bg-surface px-1.5 py-0 !text-[12px] font-semibold text-on-surface outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="inline-flex h-7 w-7 min-h-0 shrink-0 items-center justify-center rounded-[6px] border border-outline-variant p-0 text-on-surface-variant hover:bg-surface-container-low"
              aria-label="Tháng sau"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>

          {hasValue && (
            <div className="mb-1.5 rounded-[6px] bg-surface-container-low px-2 py-1 text-center text-[11px] font-medium text-on-surface-variant">
              {value.from ? formatViDate(value.from) : "..."}
              {" → "}
              {value.to ? formatViDate(value.to) : "Chọn ngày cuối"}
            </div>
          )}

          {/* Weekday headers */}
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-outline">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-0.5">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {calendarDays.map((cell) => {
              const isStart = value.from === cell.ymd;
              const isEnd = value.to === cell.ymd;
              const isInRange = Boolean(
                value.from &&
                  value.to &&
                  cell.ymd > value.from &&
                  cell.ymd < value.to,
              );
              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => handleSelectDay(cell.ymd)}
                  className={cn(
                    "h-7 min-h-0 w-full rounded-[6px] p-0 !text-[12px] font-normal leading-none transition-colors",
                    !cell.inCurrentMonth && "text-outline/50",
                    isStart || isEnd
                      ? "bg-primary !font-semibold text-on-primary"
                      : isInRange
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-on-surface hover:bg-surface-container-low",
                  )}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>

          {/* Quick presets */}
          <div className="mt-2 flex items-center justify-between gap-1 border-t border-outline-variant pt-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyPreset(0)}
                className="h-7 min-h-0 rounded-[6px] border border-outline-variant px-2 py-0 !text-[11px] font-medium whitespace-nowrap text-on-surface-variant hover:bg-surface-container-low"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => applyPreset(6)}
                className="h-7 min-h-0 rounded-[6px] border border-outline-variant px-2 py-0 !text-[11px] font-medium whitespace-nowrap text-on-surface-variant hover:bg-surface-container-low"
              >
                7 ngày
              </button>
              <button
                type="button"
                onClick={() => applyPreset("month")}
                className="h-7 min-h-0 rounded-[6px] border border-outline-variant px-2 py-0 !text-[11px] font-medium whitespace-nowrap text-on-surface-variant hover:bg-surface-container-low"
              >
                Tháng này
              </button>
            </div>
            {hasValue && (
              <button
                type="button"
                onClick={() => {
                  onChange({ from: null, to: null });
                  setOpen(false);
                }}
                className="h-7 min-h-0 rounded-[6px] px-2 py-0 !text-[11px] font-medium whitespace-nowrap text-error hover:bg-error/10"
              >
                Xóa
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
