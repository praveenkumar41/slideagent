import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { FONTS } from "@/core/fonts";

describe("fonts", () => {
  it("editor font imports match the exporter's font files exactly", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../src/app/fonts.ts"), "utf8");
    const imported = [...src.matchAll(/import "([^"]+)";/g)].map((m) => m[1]).sort();
    const exported = FONTS.flatMap((f) => f.cssFiles).slice().sort();
    expect(imported).toEqual(exported);
  });

  it("every font file exists locally (no network fonts)", () => {
    for (const f of FONTS) for (const css of f.cssFiles) expect(fs.existsSync(path.resolve(__dirname, "../../node_modules", css))).toBe(true);
  });
});
