import { describe, expect, it } from "vitest";
import {
  accountStatusLabel,
  formatAge,
  formatDate,
  formatDecimal,
  formatNumber,
  initials,
} from "./format";

describe("format helpers", () => {
  it("formats integers and decimals with Vietnamese locale and suffix", () => {
    expect(formatNumber(150000, " đ")).toBe("150.000 đ");
    expect(formatNumber(null, " đ")).toBe("0 đ");
    expect(formatDecimal(38.46, "%")).toBe("38,5%");
    expect(formatDecimal(undefined, "%")).toBe("0%");
  });

  it("formats dates safely and handles empty input", () => {
    expect(formatDate(null)).toBe("Chưa có");
    expect(formatDate("2026-12-23")).toBe("23/12/2026");
  });

  it("computes initials cleanly", () => {
    expect(initials("Nguyen Van An")).toBe("NV");
    expect(initials("Noirise")).toBe("N");
    expect(initials("   ")).toBe("?");
  });

  it("returns localized account status labels", () => {
    expect(accountStatusLabel("active")).toBe("Hoạt động");
    expect(accountStatusLabel("disabled")).toBe("Vô hiệu hóa");
    expect(accountStatusLabel("")).toBe("Không rõ");
    expect(accountStatusLabel("pending")).toBe("pending");
  });

  it("handles invalid or missing birth dates in formatAge", () => {
    expect(formatAge(null)).toBe("Chưa cập nhật");
    expect(formatAge("not-a-date")).toBe("Chưa cập nhật");
  });
});
