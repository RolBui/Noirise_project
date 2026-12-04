export const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

type DateValue = Date | string | null | undefined;

/**
 * Timestamps persisted by the API are UTC. Older records omit the timezone
 * suffix, so append Z before parsing rather than treating them as browser-local.
 */
export function parseServerDate(value: DateValue): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }
  const normalized = value.trim();
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const date = new Date(hasZone ? normalized : `${normalized}Z`);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatVietnamTime(value: DateValue): string {
  const date = parseServerDate(value);
  if (!date) return "--";
  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: VIETNAM_TIME_ZONE,
  });
}

export function formatVietnamDate(value: DateValue): string {
  const date = parseServerDate(value);
  if (!date) return "--";
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: VIETNAM_TIME_ZONE,
  });
}
