import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export interface SparklinePalette {
  stroke: string;
  fill: string;
}

export const KPI_PALETTES = {
  primary: { stroke: "#5865e8", fill: "rgba(88, 101, 232, 0.14)" },
  success: { stroke: "#10b981", fill: "rgba(16, 185, 129, 0.14)" },
  warning: { stroke: "#f59e0b", fill: "rgba(245, 158, 11, 0.14)" },
  danger: { stroke: "#ef4444", fill: "rgba(239, 68, 68, 0.14)" },
  info: { stroke: "#3b82f6", fill: "rgba(59, 130, 246, 0.14)" },
} as const satisfies Record<string, SparklinePalette>;

interface MetricSparklineCardProps {
  label: string;
  value: string;
  trend?: string;
  isUp?: boolean;
  subtext?: string;
  sparkline?: number[];
  palette: SparklinePalette;
}

function buildSmoothPath(points: { x: number; y: number }[]) {
  if (points.length === 0) {
    return "";
  }

  return points.reduce((path, point, index) => {
    if (index === 0) {
      return `M ${point.x} ${point.y}`;
    }

    const previous = points[index - 1];
    const controlX = (previous.x + point.x) / 2;
    return `${path} C ${controlX} ${previous.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`;
  }, "");
}

function MetricSparkline({
  values,
  stroke,
  fill,
}: {
  values: number[];
  stroke: string;
  fill: string;
}) {
  const width = 132;
  const height = 54;
  const padding = 5;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const points = values.map((value, index) => {
    const x = padding + (index / (values.length - 1)) * (width - padding * 2);
    const y =
      range === 0
        ? height / 2
        : height - padding - ((value - min) / range) * (height - padding * 2);
    return { x, y };
  });
  const linePath = buildSmoothPath(points);
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${
    height - padding
  } L ${points[0].x} ${height - padding} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-12 w-20 shrink-0"
      aria-hidden="true"
    >
      <path d={areaPath} fill={fill} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MetricSparklineCard({
  label,
  value,
  trend,
  isUp = true,
  subtext,
  sparkline,
  palette,
}: MetricSparklineCardProps) {
  const TrendIcon = isUp ? ArrowUpRight : ArrowDownRight;
  const numericFallback = Number(String(value).replace(/[^\d.-]/g, "")) || 0;
  const values =
    sparkline && sparkline.length >= 2
      ? sparkline
      : [numericFallback, numericFallback];

  return (
    <div className="bg-surface-container-lowest rounded-[6px] p-4 border border-surface-variant shadow-(--shadow-level-1) flex flex-col justify-between min-h-[132px]">
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p
            className="text-on-surface font-semibold text-sm leading-snug line-clamp-2"
            title={label}
          >
            {label}
          </p>
          <p
            className="text-xl font-bold text-on-surface mt-1.5 truncate"
            title={value}
          >
            {value}
          </p>
        </div>
        <MetricSparkline values={values} {...palette} />
      </div>
      {(trend || subtext) && (
        <div className="flex items-center gap-2 mt-3">
          {trend && (
            <div
              className={`flex items-center gap-1 text-xs font-semibold tracking-wide shrink-0 ${
                isUp ? "text-emerald-600" : "text-red-600"
              }`}
            >
              <TrendIcon className="w-3.5 h-3.5" />
              {trend}
            </div>
          )}
          {subtext && (
            <span className="text-xs text-on-surface-variant font-medium truncate">
              {subtext}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
