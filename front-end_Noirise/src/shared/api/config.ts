export function normalizeApiBaseUrl(value: string | undefined) {
  return (value?.trim() || "/api").replace(/\/$/, "") || "/api";
}

export const API_BASE_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_BASE_URL,
);

const CLOUDINARY_UPLOAD_SEGMENT = "/image/upload/";
const CLOUDINARY_TRANSFORM_PATTERN =
  /(?:^|,)(?:f|q|w|h|c|dpr|ar|g|e|t)_[^/,]+/;

function optimizeCloudinaryUrl(url: string, width = 600): string {
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(url)) return url;
  const uploadIdx = url.indexOf(CLOUDINARY_UPLOAD_SEGMENT);
  if (uploadIdx === -1) return url;

  const prefix = url.slice(0, uploadIdx + CLOUDINARY_UPLOAD_SEGMENT.length);
  const rest = url.slice(uploadIdx + CLOUDINARY_UPLOAD_SEGMENT.length);
  const firstSegment = rest.split("/", 1)[0] ?? "";

  // Leave URLs untouched if they already include Cloudinary transformations.
  if (CLOUDINARY_TRANSFORM_PATTERN.test(firstSegment)) return url;

  return `${prefix}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

export function resolveMediaUrl(
  value: string | null | undefined,
  options?: { width?: number },
) {
  if (!value) return null;
  if (/^(https?:|blob:|data:)/i.test(value)) {
    return optimizeCloudinaryUrl(value, options?.width);
  }
  if (API_BASE_URL.startsWith("/")) {
    return value.startsWith("/") ? value : `/${value}`;
  }
  const origin = new URL(API_BASE_URL).origin;
  return `${origin}${value.startsWith("/") ? value : `/${value}`}`;
}
