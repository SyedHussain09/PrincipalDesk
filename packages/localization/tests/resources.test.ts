import { describe, expect, it } from "vitest";
import { en, ur } from "../src";

function flattenKeys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, nested]) => {
    const path = prefix.length === 0 ? key : `${prefix}.${key}`;
    return typeof nested === "object" && nested !== null ? flattenKeys(nested, path) : [path];
  });
}

describe("translation resources", () => {
  it("keeps English and Urdu keys aligned", () => {
    expect(flattenKeys(ur).sort()).toEqual(flattenKeys(en).sort());
  });
});
