import { describe, expect, it } from "vitest";
import { compareVersions } from "./releases";

describe("release version comparison", () => {
  it("orders patch, minor and major releases", () => {
    expect(compareVersions("1.0.1", "1.0.0")).toBe(1);
    expect(compareVersions("1.2.0", "1.10.0")).toBe(-1);
    expect(compareVersions("2.0.0", "1.99.99")).toBe(1);
  });

  it("recognizes identical releases", () => {
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
  });
});
