import { describe, expect, it } from "bun:test";
import {
  calculateCoverDimensions,
  clampCropOffset,
  computeSourceCropRect,
  getOutputMimeType,
} from "./image-crop";

describe("image-crop helpers", () => {
  it("calculates cover dimensions for portrait images without stretching", () => {
    const dims = calculateCoverDimensions(800, 1200, 256);
    expect(dims.width).toBe(256);
    expect(dims.height).toBe(384);
  });

  it("calculates cover dimensions for landscape images without stretching", () => {
    const dims = calculateCoverDimensions(1600, 800, 256);
    expect(dims.width).toBe(512);
    expect(dims.height).toBe(256);
  });

  it("clamps offset so image edges never expose empty space inside viewport", () => {
    const base = calculateCoverDimensions(800, 1200, 256);
    const clamped = clampCropOffset({ x: 100, y: -500 }, base, 256, 1);
    expect(clamped.x).toBe(0);
    expect(clamped.y).toBe(-64);
  });

  it("computes centered square source rect for portrait image at zoom 1", () => {
    const rect = computeSourceCropRect({
      naturalWidth: 800,
      naturalHeight: 1200,
      viewportSize: 256,
      zoom: 1,
      offset: { x: 0, y: 0 },
    });

    expect(rect.sx).toBeCloseTo(0, 4);
    expect(rect.sy).toBeCloseTo(200, 4);
    expect(rect.sWidth).toBeCloseTo(800, 4);
    expect(rect.sHeight).toBeCloseTo(800, 4);
  });

  it("shifts source rect when user pans upward/downward", () => {
    const rect = computeSourceCropRect({
      naturalWidth: 800,
      naturalHeight: 1200,
      viewportSize: 256,
      zoom: 1,
      offset: { x: 0, y: 64 },
    });

    expect(rect.sy).toBeCloseTo(0, 4);
    expect(rect.sWidth).toBeCloseTo(800, 4);
    expect(rect.sHeight).toBeCloseTo(800, 4);
  });

  it("keeps supported output mime types and converts gif to png", () => {
    expect(getOutputMimeType("image/jpeg")).toBe("image/jpeg");
    expect(getOutputMimeType("image/png")).toBe("image/png");
    expect(getOutputMimeType("image/webp")).toBe("image/webp");
    expect(getOutputMimeType("image/gif")).toBe("image/png");
  });
});
