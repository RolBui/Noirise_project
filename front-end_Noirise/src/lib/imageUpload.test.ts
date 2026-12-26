import { describe, expect, it } from "vitest";
import { computeConstrainedSize } from "./imageUpload";

describe("computeConstrainedSize", () => {
  it("keeps images already within maxDimension unchanged", () => {
    expect(computeConstrainedSize(800, 600, 1200)).toEqual({
      width: 800,
      height: 600,
    });
    expect(computeConstrainedSize(1200, 1200, 1200)).toEqual({
      width: 1200,
      height: 1200,
    });
  });

  it("scales landscape images down proportionally", () => {
    expect(computeConstrainedSize(2400, 1600, 1200)).toEqual({
      width: 1200,
      height: 800,
    });
  });

  it("scales portrait images down proportionally", () => {
    expect(computeConstrainedSize(1000, 2000, 1200)).toEqual({
      width: 600,
      height: 1200,
    });
  });

  it("guards against zero or negative dimensions", () => {
    expect(computeConstrainedSize(0, 0, 1200)).toEqual({
      width: 1,
      height: 1,
    });
  });
});
