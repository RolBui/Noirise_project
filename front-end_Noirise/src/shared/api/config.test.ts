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

  it("optimizes raw Cloudinary upload URLs without double-transforming", () => {
    expect(
      resolveMediaUrl(
        "https://res.cloudinary.com/demo/image/upload/v1700/noirise/menu-items/dish.png",
      ),
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_600/v1700/noirise/menu-items/dish.png",
    );
    expect(
      resolveMediaUrl(
        "https://res.cloudinary.com/demo/image/upload/noirise/menu-items/dish.png",
        { width: 200 },
      ),
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_200/noirise/menu-items/dish.png",
    );
    expect(
      resolveMediaUrl(
        "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_800/v1700/dish.webp",
      ),
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_800/v1700/dish.webp",
    );
  });

  it("passes through non-upload absolute, blob, and data media URLs unchanged", () => {
    expect(resolveMediaUrl(null)).toBeNull();
    expect(resolveMediaUrl("https://res.cloudinary.com/demo/a.jpg")).toBe(
      "https://res.cloudinary.com/demo/a.jpg",
    );
    expect(resolveMediaUrl("https://example.com/image/upload/a.jpg")).toBe(
      "https://example.com/image/upload/a.jpg",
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
