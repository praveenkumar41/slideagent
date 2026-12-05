import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { sniffImage, validateImage, assertPublicHttpsUrl, ImageValidationError } from "@/core/images";
import { safeJoin } from "@/core/paths";
import { readLocalImage } from "@/core/service";
import { fixture, setupTempDataDir } from "../helpers";

setupTempDataDir("safety");

describe("image intake", () => {
  it("detects formats by magic bytes, not names", () => {
    const jpg = fs.readFileSync(fixture("IMG_001.jpg"));
    expect(sniffImage(jpg)?.mime).toBe("image/jpeg");
    expect(validateImage(jpg)).toMatchObject({ width: 1080, height: 1350 });
    expect(() => validateImage(Buffer.from("<svg onload=alert(1)>"))).toThrow(ImageValidationError);
    expect(() => validateImage(Buffer.alloc(0))).toThrow(/empty/);
  });

  it("only reads image files from disk", () => {
    expect(() => readLocalImage("/etc/passwd")).toThrow(/Only .png/);
    expect(readLocalImage(fixture("IMG_002.jpg")).length).toBeGreaterThan(1000);
  });

  it("blocks non-https, credentialed and private URLs", async () => {
    await expect(assertPublicHttpsUrl("http://example.com/a.png")).rejects.toThrow(/https/);
    await expect(assertPublicHttpsUrl("https://localhost/a.png")).rejects.toThrow(/Local/);
    await expect(assertPublicHttpsUrl("https://127.0.0.1/a.png")).rejects.toThrow(/Private/);
    await expect(assertPublicHttpsUrl("https://10.1.2.3/a.png")).rejects.toThrow(/Private/);
    await expect(assertPublicHttpsUrl("https://user:pw@example.com/a.png")).rejects.toThrow(/credentials/);
  });
});

describe("path safety", () => {
  it("refuses traversal out of the data folders", () => {
    expect(() => safeJoin("assets", "../slideagent.db")).toThrow(/Unsafe/);
    expect(() => safeJoin("exports", "/etc/passwd")).toThrow(/Unsafe/);
    expect(() => safeJoin("inspiration", "a/../../b")).toThrow(/Unsafe/);
    expect(safeJoin("assets", "ok.png")).toMatch(/assets\/ok\.png$/);
  });
});
