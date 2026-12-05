import { describe, expect, it } from "vitest";
import { exportFolderName, slideFileName } from "@/core/exporter";
import { slugify, parseInline, plainText } from "@/core/text";

describe("export naming", () => {
  it("is deterministic", () => {
    const date = new Date(2026, 9, 4);
    expect(exportFolderName("sprig", "Plant Care 101!", date)).toBe("sprig-plant-care-101-2026-10-04");
    expect(slideFileName(0, "hook", "png")).toBe("01-hook.png");
    expect(slideFileName(9, "Call to action", "jpg")).toBe("10-call-to-action.jpg");
  });

  it("slugifies markup and unicode safely", () => {
    expect(slugify("**Why** you __snooze__ ☀️")).toBe("why-you-snooze");
    expect(slugify("../../etc/passwd")).toBe("etc-passwd");
    expect(slugify("")).toBe("untitled");
  });
});

describe("inline markup", () => {
  it("parses bold, accent and highlight", () => {
    expect(parseInline("a **b** __c__ ==d==")).toEqual([{ text: "a " }, { text: "b", bold: true }, { text: " " }, { text: "c", accent: true }, { text: " " }, { text: "d", highlight: true }]);
    expect(plainText("**x** y")).toBe("x y");
  });
});
