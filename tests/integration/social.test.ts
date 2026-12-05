import { afterAll, describe, expect, it } from "vitest";
import { setupTempDataDir } from "../helpers";

setupTempDataDir("social");
const social = await import("@/core/social");
const repo = await import("@/core/repo");
const { closeDb } = await import("@/core/db");
const { parseProjectDoc } = await import("@/core/schema");
afterAll(() => closeDb());

describe("accounts, posts and the learning summary", () => {
  it("normalises handles and refuses bad ones", () => {
    const a = social.addAccount({ platform: "tiktok", handle: "@Demo_Brand" });
    expect(a.handle).toBe("demo_brand");
    expect(social.addAccount({ platform: "tiktok", handle: "demo_brand" }).id).toBe(a.id);
    expect(() => social.addAccount({ platform: "tiktok", handle: "no spaces!" })).toThrow();
    expect(social.getAccount("@demo_brand").id).toBe(a.id);
  });

  it("upserts posts, appends metric snapshots and auto-links by caption", () => {
    const acc = social.addAccount({ platform: "tiktok", handle: "second_demo" });
    const deck = repo.createProject({ doc: parseProjectDoc({ title: "deck", caption: "me at 6:31 turning it off again #alarm", slides: [] }) });
    repo.recordGeneration({ projectId: deck.id, hookType: "me-meme", templateId: "bold-caption", ctaType: "soft", slideCount: 4 });
    const first = social.recordPosts(acc.id, [
      { platformPostId: "111111111111111111", caption: "Me at 6:31 turning it off again!! #fyp", kind: "photo", metrics: { views: 250, shares: 1, slideReach: [1, 0.6, 0.4] } },
      { platformPostId: "222222222222222222", caption: "something else", metrics: { views: 90 } },
    ]);
    expect(first).toEqual({ received: 2, created: 2, autoLinked: 1 });
    const again = social.recordPosts(acc.id, [{ platformPostId: "111111111111111111", metrics: { views: 400 } }]);
    expect(again.created).toBe(0);
    const linked = social.listPosts({ projectId: deck.id });
    expect(linked).toHaveLength(1);
    expect(linked[0].metrics?.views).toBe(400);
    expect(linked[0].caption).toMatch(/turning it off/);
    expect(linked[0].linkMethod).toBe("caption");

    social.setManualMetrics(linked[0].id, { downloads: 3, purchases: 1 });
    const m = social.listPosts({ projectId: deck.id })[0].metrics!;
    expect(m).toMatchObject({ views: 400, downloads: 3, purchases: 1 });

    const s = social.performanceSummary();
    expect(s.linkedPostsWithMetrics).toBe(1);
    expect(s.byHookType[0]).toMatchObject({ key: "me-meme", posts: 1, medianViews: 400 });
    expect(s.note).toMatch(/anecdotes/);

    const other = social.listPosts({ accountId: acc.id }).find((p) => p.platformPostId === "222222222222222222")!;
    social.linkPost(other.id, deck.id);
    expect(social.listPosts({ projectId: deck.id })).toHaveLength(2);
    social.linkPost("222222222222222222", null);
    expect(social.listPosts({ projectId: deck.id })).toHaveLength(1);
  });

  it("rejects malformed post ids and out-of-range metrics", () => {
    const acc = social.addAccount({ platform: "instagram", handle: "demo_insta" });
    expect(() => social.recordPosts(acc.id, [{ platformPostId: "../../x" }])).toThrow();
    expect(() => social.recordPosts(acc.id, [{ platformPostId: "ABC123", metrics: { slideReach: [1.5] } }])).toThrow();
  });

  it("removing an account removes its posts", () => {
    const acc = social.addAccount({ platform: "instagram", handle: "temp_acc" });
    social.recordPosts(acc.id, [{ platformPostId: "TEMP1", metrics: { likes: 1 } }]);
    social.removeAccount(acc.id);
    expect(social.listPosts().some((p) => p.platformPostId === "TEMP1")).toBe(false);
  });
});
