export function normalizeApiBaseUrl(value: string | undefined) {
  const base = (value?.trim() || "/api/v1").replace(/\/$/, "");
  if (base === "/api/v1") return base;
  return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
}

export const API_BASE_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_BASE_URL,
);

export function resolveMediaUrl(value: string | null | undefined) {
  if (!value) return null;
  if (/^(https?:|blob:|data:)/i.test(value)) return value;
  if (API_BASE_URL.startsWith("/")) {
    return value.startsWith("/") ? value : `/${value}`;
  }
  const origin = new URL(API_BASE_URL).origin;
  return `${origin}${value.startsWith("/") ? value : `/${value}`}`;
}
