import { describe, expect, it } from "vitest";
import { normalizeApiBaseUrl, resolveMediaUrl } from "./config";

describe("API config helpers", () => {
  it("normalizes empty or trailing-slash API base URLs", () => {
    expect(normalizeApiBaseUrl(undefined)).toBe("/api");
    expect(normalizeApiBaseUrl("   ")).toBe("/api");
    expect(normalizeApiBaseUrl("/api/")).toBe("/api");
    expect(normalizeApiBaseUrl("https://api.rolbui.ap.vn/")).toBe(
      "https://api.rolbui.ap.vn",
    );
  });

  it("passes through absolute, blob, and data media URLs unchanged", () => {
    expect(resolveMediaUrl(null)).toBeNull();
    expect(resolveMediaUrl("https://res.cloudinary.com/demo/a.jpg")).toBe(
      "https://res.cloudinary.com/demo/a.jpg",
    );
    expect(resolveMediaUrl("blob:https://rolbui.ap.vn/123")).toBe(
      "blob:https://rolbui.ap.vn/123",
    );
    expect(resolveMediaUrl("data:image/png;base64,abc")).toBe(
      "data:image/png;base64,abc",
    );
  });

  it("prefixes relative media paths with leading slash when API_BASE_URL is /api", () => {
    expect(resolveMediaUrl("media/menu/pho.jpg")).toBe("/media/menu/pho.jpg");
    expect(resolveMediaUrl("/media/menu/pho.jpg")).toBe("/media/menu/pho.jpg");
  });
});
