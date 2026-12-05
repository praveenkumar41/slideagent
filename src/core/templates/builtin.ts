/**
 * Built-in templates. Geometry is in canvas pixels at the template's aspect.
 * 9:16 templates keep text inside TikTok's safe area (roughly y 200–1500,
 * x 88–960) so captions and the action rail don't cover it.
 *
 * Social-post formats deliberately show no like/upvote/view counts: a mock-up
 * with invented engagement numbers reads as a real post with real traction.
 */
import { TemplateSpecSchema, type TemplateSpec, type TemplateSpecInput } from "./engine";

const W = 1080;
const M = 88;
const INNER = W - M * 2;

type El = Record<string, unknown>;
const text = (id: string, props: El): El => ({ id, type: "text", ...props });
const shape = (id: string, props: El): El => ({ id, type: "shape", ...props });
const image = (id: string, props: El): El => ({ id, type: "image", ...props });
const icon = (id: string, props: El): El => ({ id, type: "icon", ...props });

const avatar = (x: number, y: number, size: number, bg = "#111111"): El[] => [
  image("avatar", { slot: "avatar", x, y, w: size, h: size, mask: "circle", name: "Avatar" }),
  shape("avatar-fallback", { unless: "avatar", x, y, w: size, h: size, shape: "ellipse", fill: bg, name: "Avatar" }),
  text("avatar-initial", {
    unless: "avatar", x, y, w: size, h: size, text: "{{brand.initial}}", fontSize: Math.round(size * 0.46),
    fontWeight: 700, color: "#FFFFFF", textAlign: "center", verticalAlign: "middle", fit: "none", name: "Avatar initial",
  }),
];

const minimalText: TemplateSpecInput = {
  id: "minimal-text",
  name: "Minimal text",
  description: "Plain background, one centered thought per slide. The classic TikTok slideshow.",
  agentNotes:
    "Best for relatable one-liners and short lists. Cover: hook in `title` (≤12 words) + optional `body` 'me' line. Body slides: 1–3 short sentences in `body`. Keep each slide readable in 2 seconds.",
  tags: ["text", "tiktok", "minimal"],
  designSystem: { background: "#FFFFFF", headingFont: "tiktok-sans", bodyFont: "tiktok-sans", textColor: "#111111", secondaryColor: "#6B7280", accentColor: "#F5A524", cornerRadius: 0, margin: M, spacing: "regular" },
  layouts: {
    cover: {
      background: "#FFFFFF",
      elements: [
        text("title", { slot: "title", x: M, y: 520, w: INNER, h: 560, fontFamily: "tiktok-sans", fontSize: 92, fontWeight: 700, lineHeight: 1.15, textAlign: "center", verticalAlign: "bottom", color: "#111111", accentColor: "#F5A524", name: "Hook" }),
        text("body", { slot: "body", x: M, y: 1130, w: INNER, h: 300, fontFamily: "tiktok-sans", fontSize: 60, fontWeight: 400, lineHeight: 1.25, textAlign: "center", color: "#3F3F46", name: "Subline" }),
      ],
    },
    body: {
      background: "#FFFFFF",
      elements: [
        text("title", { slot: "title", x: M, y: 330, w: INNER, h: 360, fontFamily: "tiktok-sans", fontSize: 76, fontWeight: 700, lineHeight: 1.15, textAlign: "center", verticalAlign: "bottom", color: "#111111", accentColor: "#F5A524", name: "Heading" }),
        text("body", { slot: "body", x: M, y: 740, w: INNER, h: 760, fontFamily: "tiktok-sans", fontSize: 62, fontWeight: 400, lineHeight: 1.3, textAlign: "center", color: "#111111", accentColor: "#F5A524", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", title: "signs your plants don't hate you", body: "me with 14 plants and no system:" },
    { purpose: "problem", title: "1.", body: "you water them all on sunday \"to be safe\"" },
    { purpose: "insight", title: "2.", body: "you can't remember which one you watered" },
    { purpose: "cta", title: "3.", body: "you need a reminder per plant, not per week" },
  ],
};

const boldCaption: TemplateSpecInput = {
  id: "bold-caption",
  name: "Bold caption meme",
  description: "Full-bleed photo with a big outlined TikTok caption and a lowercase 'me' line.",
  agentNotes:
    "Meme-caption format: cover = 2–4 word hook in `title` + lowercase 'me:' / 'my roommate:' line in `body`, no product on the cover. Needs a photo in `image`; without one a dark gradient is used. Body slides: one punchy caption each.",
  tags: ["meme", "photo", "tiktok", "hook"],
  designSystem: { background: "#111111", headingFont: "tiktok-sans", bodyFont: "tiktok-sans", textColor: "#FFFFFF", secondaryColor: "#E5E7EB", accentColor: "#FACC15", cornerRadius: 0, margin: M, spacing: "tight" },
  layouts: {
    cover: {
      background: { type: "linear", angle: 180, stops: [{ color: "#1F2937", at: 0 }, { color: "#0B0B0C", at: 100 }] },
      elements: [
        image("photo", { slot: "image", x: 0, y: 0, w: W, h: 1920, overlay: { fill: "#000000", opacity: 0.22 }, name: "Photo" }),
        text("title", { slot: "title", x: M, y: 300, w: INNER, h: 420, fontFamily: "tiktok-sans", fontSize: 104, fontWeight: 800, lineHeight: 1.08, textAlign: "center", verticalAlign: "bottom", color: "#FFFFFF", stroke: { width: 10, color: "#000000" }, name: "Hook" }),
        text("body", { slot: "body", x: M, y: 760, w: INNER, h: 300, fontFamily: "tiktok-sans", fontSize: 70, fontWeight: 600, lineHeight: 1.15, textAlign: "center", color: "#FFFFFF", stroke: { width: 8, color: "#000000" }, name: "Me line" }),
      ],
    },
    body: {
      background: { type: "linear", angle: 180, stops: [{ color: "#1F2937", at: 0 }, { color: "#0B0B0C", at: 100 }] },
      elements: [
        image("photo", { slot: "image", x: 0, y: 0, w: W, h: 1920, overlay: { fill: "#000000", opacity: 0.3 }, name: "Photo" }),
        text("title", { slot: "title", x: M, y: 420, w: INNER, h: 360, fontFamily: "tiktok-sans", fontSize: 84, fontWeight: 800, lineHeight: 1.1, textAlign: "center", verticalAlign: "bottom", color: "#FFFFFF", stroke: { width: 9, color: "#000000" }, name: "Caption" }),
        text("body", { slot: "body", x: M, y: 820, w: INNER, h: 620, fontFamily: "tiktok-sans", fontSize: 64, fontWeight: 600, lineHeight: 1.2, textAlign: "center", color: "#FFFFFF", stroke: { width: 7, color: "#000000" }, name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", title: "my new monstera", body: "me on day 3 already forgetting it exists:" },
    { purpose: "problem", title: "week 3", body: "\"it's fine, it's a hardy plant\" (it is not fine)" },
    { purpose: "cta", title: "what finally worked", body: "a reminder for each plant, timed to that plant" },
  ],
};

const notesApp: TemplateSpecInput = {
  id: "notes-app",
  name: "Notes app",
  description: "A phone-notes page: amber back link, bold title, plain body. Feels personal, not branded.",
  agentNotes:
    "Use for confessions, lists and 'things I wish I knew' content. `title` ≤ 8 words, `body` up to ~60 words or `bullets`. Reads like a personal note — first person works best.",
  tags: ["notes", "list", "personal"],
  designSystem: { background: "#FFFFFF", headingFont: "inter", bodyFont: "inter", textColor: "#111111", secondaryColor: "#8E8E93", accentColor: "#E3A21A", cornerRadius: 0, margin: M, spacing: "regular" },
  layouts: {
    cover: {
      background: "#FFFFFF",
      elements: [
        icon("back", { x: 54, y: 150, w: 60, h: 60, icon: "chevron-left", color: "#E3A21A", strokeWidth: 2.6, name: "Back icon" }),
        text("back-label", { x: 112, y: 150, w: 300, h: 60, text: "Notes", fontSize: 46, fontWeight: 500, color: "#E3A21A", verticalAlign: "middle", fit: "none", name: "Back label" }),
        icon("more", { x: 950, y: 152, w: 58, h: 58, icon: "more-horizontal", color: "#E3A21A", strokeWidth: 2.4, name: "More icon" }),
        text("kicker", { slot: "kicker", x: M, y: 270, w: INNER, h: 50, fontSize: 32, color: "#8E8E93", textAlign: "center", fit: "none", name: "Date line" }),
        text("title", { slot: "title", x: M, y: 360, w: INNER, h: 520, fontSize: 96, fontWeight: 800, lineHeight: 1.1, color: "#111111", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 64 }, x: M, y: 920, w: INNER, h: 560, fontSize: 54, lineHeight: 1.4, color: "#1C1C1E", name: "Body" }),
      ],
    },
    body: {
      background: "#FFFFFF",
      elements: [
        icon("back", { x: 54, y: 150, w: 60, h: 60, icon: "chevron-left", color: "#E3A21A", strokeWidth: 2.6, name: "Back icon" }),
        text("back-label", { x: 112, y: 150, w: 300, h: 60, text: "Notes", fontSize: 46, fontWeight: 500, color: "#E3A21A", verticalAlign: "middle", fit: "none", name: "Back label" }),
        icon("more", { x: 950, y: 152, w: 58, h: 58, icon: "more-horizontal", color: "#E3A21A", strokeWidth: 2.4, name: "More icon" }),
        text("title", { slot: "title", x: M, y: 290, w: INNER, h: 260, fontSize: 72, fontWeight: 800, lineHeight: 1.12, color: "#111111", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 48 }, x: M, y: 590, w: INNER, h: 900, fontSize: 52, lineHeight: 1.42, color: "#1C1C1E", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", kicker: "Sunday 9:12 AM", title: "plant crimes i have committed", body: "a list, for accountability" },
    { purpose: "problem", title: "1. the guilt flood", body: "\"i forgot for two weeks so i'll give it double\"" },
    { purpose: "insight", title: "2. the windowsill graveyard", bullets: ["basil", "basil again", "a cactus (somehow)", "the fern (rip)"] },
    { purpose: "cta", title: "3. what fixed it", body: "one reminder per plant, on its own schedule. i stopped guessing." },
  ],
};

const xPost: TemplateSpecInput = {
  id: "x-post",
  name: "X-style post",
  description: "A text post with avatar, name and handle on a clean background. Great for numbered threads.",
  agentNotes:
    "Thread format: each slide is one post. Put the post text in `body` (≤ 55 words). Cover `body` is the hook. Uses the brand persona's name/handle; set the brand avatar asset for a real photo, otherwise an initial is shown. No engagement counts are shown, on purpose.",
  tags: ["x", "twitter", "thread", "text"],
  designSystem: { background: "#FFFFFF", headingFont: "inter", bodyFont: "inter", textColor: "#0F1419", secondaryColor: "#536471", accentColor: "#1D9BF0", cornerRadius: 0, margin: M, spacing: "regular" },
  layouts: {
    cover: {
      background: "#FFFFFF",
      elements: [
        ...avatar(M, 560, 120),
        text("name", { x: 236, y: 568, w: 700, h: 56, text: "{{brand.displayName}}", fontSize: 44, fontWeight: 700, color: "#0F1419", fit: "none", name: "Name" }),
        text("handle", { x: 236, y: 624, w: 700, h: 50, text: "{{brand.handle}}", fontSize: 38, color: "#536471", fit: "none", name: "Handle" }),
        text("body", { slot: "body", x: M, y: 730, w: INNER, h: 760, fontSize: 64, lineHeight: 1.3, color: "#0F1419", accentColor: "#1D9BF0", name: "Post" }),
      ],
    },
    body: {
      background: "#FFFFFF",
      elements: [
        ...avatar(M, 460, 110),
        text("name", { x: 226, y: 466, w: 700, h: 54, text: "{{brand.displayName}}", fontSize: 42, fontWeight: 700, color: "#0F1419", fit: "none", name: "Name" }),
        text("handle", { x: 226, y: 518, w: 700, h: 48, text: "{{brand.handle}}", fontSize: 36, color: "#536471", fit: "none", name: "Handle" }),
        text("body", { slot: "body", x: M, y: 620, w: INNER, h: 880, fontSize: 54, lineHeight: 1.35, color: "#0F1419", accentColor: "#1D9BF0", name: "Post" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", body: "i killed 9 houseplants in 2 years. here's what actually changed it (in order):" },
    { purpose: "insight", body: "1. i wasn't lazy, i was guessing.\n\nevery plant wants water on a different rhythm. one weekly habit can't cover that." },
    { purpose: "solution", body: "2. give each plant its own reminder.\n\nthe snake plant every 3 weeks, the basil every 2 days. the phone remembers so i don't have to." },
    { purpose: "cta", body: "3. that's why i built sprig.\n\nit's free for your first 5 plants if you want to try it." },
  ],
};

const textThread: TemplateSpecInput = {
  id: "text-thread",
  name: "Text thread",
  description: "A chat conversation (me vs them). Relatable morning drama told as messages.",
  agentNotes:
    "Fill `messages` with 3–8 short lines alternating `them` / `me`. `kicker` is the contact name at the top (e.g. 'my roommate', 'boss'). Cover can add a short hook in `title` above the thread. The joke should land on the last message.",
  tags: ["chat", "imessage", "story", "relatable"],
  designSystem: { background: "#FFFFFF", headingFont: "inter", bodyFont: "inter", textColor: "#111111", secondaryColor: "#8E8E93", accentColor: "#0A84FF", cornerRadius: 36, margin: M, spacing: "regular" },
  layouts: {
    cover: {
      background: "#FFFFFF",
      elements: [
        text("title", { slot: "title", x: M, y: 210, w: INNER, h: 300, fontFamily: "tiktok-sans", fontSize: 76, fontWeight: 700, lineHeight: 1.12, textAlign: "center", verticalAlign: "bottom", color: "#111111", name: "Hook" }),
        shape("contact-dot", { x: 495, y: 560, w: 90, h: 90, shape: "ellipse", fill: { type: "linear", angle: 180, stops: [{ color: "#A1A1AA", at: 0 }, { color: "#71717A", at: 100 }] }, name: "Contact avatar" }),
        text("kicker", { slot: "kicker", fallback: "them", x: M, y: 660, w: INNER, h: 50, fontSize: 32, color: "#111111", textAlign: "center", fit: "none", name: "Contact name" }),
        { id: "thread", type: "chat", slot: "messages", x: 56, y: 760, w: 968, h: 760, style: "imessage", fontSize: 46, name: "Thread" },
      ],
    },
    body: {
      background: "#FFFFFF",
      elements: [
        shape("contact-dot", { x: 495, y: 200, w: 90, h: 90, shape: "ellipse", fill: { type: "linear", angle: 180, stops: [{ color: "#A1A1AA", at: 0 }, { color: "#71717A", at: 100 }] }, name: "Contact avatar" }),
        text("kicker", { slot: "kicker", fallback: "them", x: M, y: 300, w: INNER, h: 50, fontSize: 32, color: "#111111", textAlign: "center", fit: "none", name: "Contact name" }),
        { id: "thread", type: "chat", slot: "messages", x: 56, y: 420, w: 968, h: 1100, style: "imessage", fontSize: 48, name: "Thread" },
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", title: "my roommate, again", kicker: "roommate", messages: [{ from: "them", text: "did you water the fern" }, { from: "me", text: "yes" }, { from: "them", text: "it is crunchy. it is audibly crunchy" }] },
    { purpose: "cta", kicker: "roommate", messages: [{ from: "them", text: "why does your phone say \"basil is thirsty\"" }, { from: "me", text: "every plant has its own reminder now" }, { from: "them", text: "honestly genius" }] },
  ],
};

const listicle: TemplateSpecInput = {
  id: "listicle",
  name: "Quiet list (dark)",
  description: "Dark background, oversized number, headline and supporting line. Calm, save-worthy.",
  agentNotes:
    "Educational lists ('5 reasons…', 'things that…'). Cover: `kicker` (small label) + `title`. Body slides: `number` ('01'), `title` (≤ 8 words), `body` (≤ 30 words). Last slide can be a soft CTA.",
  tags: ["list", "dark", "educational", "save"],
  designSystem: { background: "#0E0E10", headingFont: "archivo-black", bodyFont: "inter", textColor: "#FAFAFA", secondaryColor: "#A1A1AA", accentColor: "#F5A524", cornerRadius: 0, margin: M, spacing: "airy" },
  layouts: {
    cover: {
      background: "#0E0E10",
      elements: [
        text("kicker", { slot: "kicker", x: M, y: 520, w: INNER, h: 60, fontSize: 34, fontWeight: 700, letterSpacing: 18, uppercase: true, color: "#F5A524", fit: "none", name: "Kicker" }),
        text("title", { slot: "title", x: M, y: 610, w: INNER, h: 640, fontFamily: "archivo-black", fontSize: 108, lineHeight: 1.04, color: "#FAFAFA", accentColor: "#F5A524", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 48 }, x: M, y: 1290, w: INNER, h: 200, fontSize: 44, lineHeight: 1.35, color: "#A1A1AA", name: "Subtitle" }),
      ],
    },
    body: {
      background: "#0E0E10",
      elements: [
        text("number", { slot: "number", x: M, y: 330, w: INNER, h: 260, fontFamily: "anton", fontSize: 240, lineHeight: 1, color: "#F5A524", fit: "none", name: "Number" }),
        text("title", { slot: "title", x: M, y: 640, w: INNER, h: 400, fontFamily: "archivo-black", fontSize: 80, lineHeight: 1.08, color: "#FAFAFA", name: "Heading" }),
        text("body", { slot: "body", below: { id: "title", gap: 40 }, x: M, y: 1080, w: INNER, h: 420, fontSize: 48, lineHeight: 1.4, color: "#A1A1AA", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", kicker: "save this", title: "4 reasons your plants keep dying", body: "(it's not that you have a brown thumb)" },
    { purpose: "insight", number: "01", title: "you water on a schedule, not on need", body: "a cactus and a fern don't want the same sunday." },
    { purpose: "insight", number: "02", title: "the pot has no drainage", body: "water pools at the bottom and the roots sit in it." },
    { purpose: "cta", number: "03", title: "nothing reminds you", body: "out of sight is out of mind, especially for the plant on the top shelf." },
  ],
};

const textOverPhoto: TemplateSpecInput = {
  id: "text-over-photo",
  name: "Fade cover (photo)",
  description: "Photo with a dark fade at the bottom and an editorial serif headline.",
  agentNotes:
    "Needs a photo in `image` for every slide (falls back to a dark gradient). `title` ≤ 10 words sits low on the slide; optional `body` one sentence. Moody, story-like.",
  tags: ["photo", "editorial", "story"],
  designSystem: { background: "#0B0B0C", headingFont: "playfair", bodyFont: "inter", textColor: "#FFFFFF", secondaryColor: "#E4E4E7", accentColor: "#FCD34D", cornerRadius: 0, margin: M, spacing: "regular" },
  layouts: {
    cover: {
      background: { type: "linear", angle: 160, stops: [{ color: "#3F3F46", at: 0 }, { color: "#0B0B0C", at: 100 }] },
      elements: [
        image("photo", { slot: "image", x: 0, y: 0, w: W, h: 1920, name: "Photo" }),
        shape("fade", { x: 0, y: 760, w: W, h: 1160, fill: { type: "linear", angle: 180, stops: [{ color: "rgba(0,0,0,0)", at: 0 }, { color: "rgba(0,0,0,0.88)", at: 70 }] }, name: "Fade" }),
        text("kicker", { slot: "kicker", x: M, y: 1000, w: INNER, h: 56, fontSize: 32, fontWeight: 600, letterSpacing: 14, uppercase: true, color: "#FCD34D", fit: "none", name: "Kicker" }),
        text("title", { slot: "title", x: M, y: 1070, w: INNER, h: 330, fontFamily: "playfair", fontSize: 96, fontWeight: 700, lineHeight: 1.05, color: "#FFFFFF", verticalAlign: "top", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 28 }, x: M, y: 1410, w: INNER, h: 120, fontSize: 40, lineHeight: 1.35, color: "#E4E4E7", name: "Body" }),
      ],
    },
    body: {
      background: { type: "linear", angle: 160, stops: [{ color: "#3F3F46", at: 0 }, { color: "#0B0B0C", at: 100 }] },
      elements: [
        image("photo", { slot: "image", x: 0, y: 0, w: W, h: 1920, name: "Photo" }),
        shape("fade", { x: 0, y: 700, w: W, h: 1220, fill: { type: "linear", angle: 180, stops: [{ color: "rgba(0,0,0,0)", at: 0 }, { color: "rgba(0,0,0,0.9)", at: 60 }] }, name: "Fade" }),
        text("title", { slot: "title", x: M, y: 1000, w: INNER, h: 260, fontFamily: "playfair", fontSize: 78, fontWeight: 700, lineHeight: 1.08, color: "#FFFFFF", verticalAlign: "bottom", name: "Title" }),
        text("body", { slot: "body", x: M, y: 1290, w: INNER, h: 230, fontSize: 44, lineHeight: 1.38, color: "#E4E4E7", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", kicker: "a plant story", title: "I killed the same basil 4 times" },
    { purpose: "problem", title: "It wasn't the light.", body: "It sat in the sunniest window. I just never remembered it." },
    { purpose: "cta", title: "So I gave it a reminder.", body: "Now my phone tells me when that one plant needs water." },
  ],
};

const redditPost: TemplateSpecInput = {
  id: "reddit-post",
  name: "Forum post card",
  description: "A community-post card (subreddit style) with title and body on a grey page. No vote counts.",
  agentNotes:
    "Confession / AITA / advice-request energy. `kicker` = community name like 'r/houseplants', `title` = post title (≤ 16 words), `body` ≤ 70 words. Continuation slides can be replies: put them in `body`. No logos and no vote counts are rendered.",
  tags: ["reddit", "forum", "confession", "story"],
  designSystem: { background: "#DAE0E6", headingFont: "inter", bodyFont: "inter", textColor: "#1A1A1B", secondaryColor: "#787C7E", accentColor: "#FF4500", cornerRadius: 28, margin: M, spacing: "regular" },
  layouts: {
    cover: {
      background: "#DAE0E6",
      elements: [
        shape("card", { x: 56, y: 360, w: 968, h: 1150, fill: "#FFFFFF", borderRadius: 28, shadow: { x: 0, y: 10, blur: 40, spread: 0, color: "rgba(0,0,0,0.08)" }, name: "Card" }),
        shape("community-dot", { x: 104, y: 412, w: 76, h: 76, shape: "ellipse", fill: "#FF4500", name: "Community icon" }),
        text("kicker", { slot: "kicker", fallback: "r/houseplants", x: 200, y: 410, w: 760, h: 44, fontSize: 34, fontWeight: 700, color: "#1A1A1B", fit: "none", name: "Community" }),
        text("byline", { x: 200, y: 452, w: 760, h: 40, text: "posted by u/brown_thumb_tbh", fontSize: 28, color: "#787C7E", fit: "none", name: "Byline" }),
        text("title", { slot: "title", x: 104, y: 530, w: 872, h: 400, fontSize: 64, fontWeight: 700, lineHeight: 1.2, color: "#1A1A1B", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 40 }, x: 104, y: 960, w: 872, h: 420, fontSize: 42, lineHeight: 1.42, color: "#1A1A1B", name: "Body" }),
        icon("up", { x: 104, y: 1414, w: 50, h: 50, icon: "arrow-big-up", color: "#787C7E", name: "Up" }),
        icon("down", { x: 166, y: 1414, w: 50, h: 50, icon: "arrow-big-down", color: "#787C7E", name: "Down" }),
        icon("comment", { x: 268, y: 1416, w: 46, h: 46, icon: "message-circle", color: "#787C7E", name: "Comment" }),
        text("comment-label", { x: 326, y: 1414, w: 220, h: 50, text: "Comment", fontSize: 32, fontWeight: 600, color: "#787C7E", verticalAlign: "middle", fit: "none", name: "Comment label" }),
        icon("share", { x: 540, y: 1416, w: 46, h: 46, icon: "share", color: "#787C7E", name: "Share" }),
        text("share-label", { x: 598, y: 1414, w: 200, h: 50, text: "Share", fontSize: 32, fontWeight: 600, color: "#787C7E", verticalAlign: "middle", fit: "none", name: "Share label" }),
      ],
    },
    body: {
      background: "#DAE0E6",
      elements: [
        shape("card", { x: 56, y: 360, w: 968, h: 1150, fill: "#FFFFFF", borderRadius: 28, shadow: { x: 0, y: 10, blur: 40, spread: 0, color: "rgba(0,0,0,0.08)" }, name: "Card" }),
        shape("reply-dot", { x: 104, y: 412, w: 64, h: 64, shape: "ellipse", fill: "#0079D3", name: "Reply avatar" }),
        text("kicker", { slot: "kicker", fallback: "top reply", x: 188, y: 418, w: 760, h: 52, fontSize: 32, fontWeight: 700, color: "#1A1A1B", verticalAlign: "middle", fit: "none", name: "Reply author" }),
        text("title", { slot: "title", x: 104, y: 520, w: 872, h: 260, fontSize: 56, fontWeight: 700, lineHeight: 1.2, color: "#1A1A1B", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 40 }, x: 104, y: 800, w: 872, h: 650, fontSize: 46, lineHeight: 1.42, color: "#1A1A1B", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", kicker: "r/houseplants", title: "I forget to water my plants until they're crispy. How do people keep track of 12+ plants?", body: "Tried a weekly watering day, sticky notes, a spreadsheet. Some still drown and some still dry out." },
    { purpose: "solution", kicker: "top reply", title: "Stop using one watering day for every plant.", body: "Give each plant its own interval and let your phone remind you. Check the soil when the reminder fires, and adjust the interval if it's still wet." },
  ],
};

const screenshotCentered: TemplateSpecInput = {
  id: "screenshot-centered",
  name: "Screenshot centered",
  description: "Headline above a framed app screenshot on a warm background. For product education slides.",
  agentNotes:
    "Use sparingly — product-forward slides perform worse as covers. Good for the 'how it works' slide or CTA. `title` ≤ 9 words, optional `kicker`, and `image` = a product screenshot asset (category 'app-ui').",
  tags: ["product", "screenshot", "education", "cta"],
  designSystem: { background: "#F4F1EA", headingFont: "inter", bodyFont: "inter", textColor: "#111111", secondaryColor: "#57534E", accentColor: "#D97706", cornerRadius: 56, margin: M, spacing: "regular" },
  layouts: {
    body: {
      background: "#F4F1EA",
      elements: [
        text("kicker", { slot: "kicker", x: M, y: 180, w: INNER, h: 52, fontSize: 32, fontWeight: 700, letterSpacing: 12, uppercase: true, color: "#D97706", textAlign: "center", fit: "none", name: "Kicker" }),
        text("title", { slot: "title", x: M, y: 250, w: INNER, h: 240, fontSize: 70, fontWeight: 800, lineHeight: 1.1, color: "#111111", textAlign: "center", verticalAlign: "middle", name: "Title" }),
        text("body", { slot: "body", x: M, y: 500, w: INNER, h: 110, fontSize: 40, lineHeight: 1.3, color: "#57534E", textAlign: "center", name: "Body" }),
        image("shot", { slot: "image", x: 320, y: 640, w: 440, h: 954, frame: "phone", fit: "cover", focusY: 0, name: "Screenshot" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "solution", kicker: "how it works", title: "One reminder per plant", body: "each plant gets its own watering interval" },
    { purpose: "cta", kicker: "then", title: "Snooze it if the soil is wet", body: "the next reminder moves to match" },
  ],
};

const beforeAfter: TemplateSpecInput = {
  id: "before-after",
  name: "Before / after split",
  description: "Two halves: the old way on top, the new one below.",
  agentNotes:
    "`title` = the 'before' text, `body` = the 'after' text (each ≤ 18 words). `kicker` and `label` override the 'before' / 'after' labels. Works as a cover or a mid-deck turn.",
  tags: ["comparison", "before-after", "split"],
  designSystem: { background: "#18181B", headingFont: "tiktok-sans", bodyFont: "tiktok-sans", textColor: "#FFFFFF", secondaryColor: "#A1A1AA", accentColor: "#FDE68A", cornerRadius: 999, margin: M, spacing: "regular" },
  layouts: {
    body: {
      background: "#FEF3C7",
      elements: [
        shape("top", { x: 0, y: 0, w: W, h: 960, fill: "#18181B", name: "Before half" }),
        text("kicker", { slot: "kicker", fallback: "before", x: M, y: 300, w: 300, h: 72, fontSize: 34, fontWeight: 700, color: "#18181B", background: "#FFFFFF", borderRadius: 999, padding: 14, textAlign: "center", verticalAlign: "middle", hug: true, fit: "none", name: "Before label" }),
        text("title", { slot: "title", x: M, y: 400, w: INNER, h: 480, fontFamily: "tiktok-sans", fontSize: 74, fontWeight: 700, lineHeight: 1.15, color: "#FFFFFF", name: "Before text" }),
        text("label", { slot: "label", fallback: "after", x: M, y: 1040, w: 300, h: 72, fontSize: 34, fontWeight: 700, color: "#FEF3C7", background: "#18181B", borderRadius: 999, padding: 14, textAlign: "center", verticalAlign: "middle", hug: true, fit: "none", name: "After label" }),
        text("body", { slot: "body", x: M, y: 1140, w: INNER, h: 400, fontFamily: "tiktok-sans", fontSize: 74, fontWeight: 700, lineHeight: 1.15, color: "#18181B", name: "After text" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", title: "one watering day for 14 plants. 3 died.", body: "a reminder per plant. all 14 alive in spring." },
  ],
};

const storyCard: TemplateSpecInput = {
  id: "story-card",
  name: "Card over photo",
  description: "A white rounded card floating over a softly blurred photo. Step-by-step guides.",
  agentNotes:
    "Guides and step lists: `title` like 'Step 2: …' (≤ 9 words), `body` up to ~45 words or `bullets`. Uses `image` as a blurred backdrop (falls back to a soft gradient).",
  tags: ["guide", "steps", "card", "photo"],
  designSystem: { background: "#E7E5E4", headingFont: "inter", bodyFont: "inter", textColor: "#111111", secondaryColor: "#44403C", accentColor: "#EA580C", cornerRadius: 36, margin: M, spacing: "regular" },
  layouts: {
    body: {
      background: { type: "linear", angle: 160, stops: [{ color: "#E7E5E4", at: 0 }, { color: "#D6D3D1", at: 100 }] },
      elements: [
        image("photo", { slot: "image", x: -40, y: -40, w: 1160, h: 2000, filters: { brightness: 100, contrast: 100, saturate: 90, grayscale: 0, sepia: 0, blur: 10 }, overlay: { fill: "#FFFFFF", opacity: 0.15 }, name: "Backdrop" }),
        shape("card", { x: 90, y: 440, w: 900, h: 1020, fill: "#FFFFFF", borderRadius: 36, shadow: { x: 0, y: 24, blur: 60, spread: 0, color: "rgba(0,0,0,0.18)" }, name: "Card" }),
        text("title", { slot: "title", x: 150, y: 500, w: 780, h: 250, fontSize: 66, fontWeight: 800, lineHeight: 1.12, color: "#111111", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 40 }, x: 150, y: 780, w: 780, h: 620, fontSize: 44, lineHeight: 1.45, color: "#44403C", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", title: "how i stopped killing houseplants (3 steps)", body: "no green thumb involved. just better reminders." },
    { purpose: "solution", title: "Step 1: list every plant you own", bullets: ["where it sits", "how much light it gets", "when you last watered it"] },
  ],
};

const editorial: TemplateSpecInput = {
  id: "editorial",
  name: "Editorial",
  description: "Cream paper, serif headline, small caps label and page counter. Essay-like, save-worthy.",
  agentNotes:
    "Thoughtful essay or 'nobody talks about this' content. `kicker` small label, `title` serif (≤ 12 words), `body` ≤ 45 words. Page counter is automatic.",
  tags: ["editorial", "serif", "essay"],
  designSystem: { background: "#F5F0E8", headingFont: "playfair", bodyFont: "inter", textColor: "#1C1917", secondaryColor: "#57534E", accentColor: "#B45309", cornerRadius: 0, margin: M, spacing: "airy" },
  layouts: {
    body: {
      background: "#F5F0E8",
      elements: [
        text("kicker", { slot: "kicker", x: M, y: 240, w: 700, h: 50, fontSize: 30, fontWeight: 700, letterSpacing: 16, uppercase: true, color: "#B45309", fit: "none", name: "Kicker" }),
        text("counter", { x: 760, y: 240, w: 232, h: 50, text: "{{index}} / {{total}}", fontSize: 30, color: "#57534E", textAlign: "right", fit: "none", name: "Counter" }),
        shape("rule", { x: M, y: 310, w: INNER, h: 3, fill: "#1C1917", name: "Rule" }),
        text("title", { slot: "title", x: M, y: 380, w: INNER, h: 560, fontFamily: "playfair", fontSize: 100, fontWeight: 700, lineHeight: 1.05, color: "#1C1917", accentColor: "#B45309", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 56 }, x: M, y: 980, w: INNER, h: 520, fontSize: 46, lineHeight: 1.5, color: "#44403C", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "hook", kicker: "habits", title: "You don't have a discipline problem.", body: "You have a memory problem, and memory is the easiest thing to hand to a phone." },
    { purpose: "insight", kicker: "habits", title: "Willpower forgets. Reminders don't.", body: "Decide once, set it up once, and let the reminder do the remembering." },
  ],
};

const productEducation: TemplateSpecInput = {
  id: "product-education",
  name: "Clean product education",
  description: "Accent icon, bold headline and short explanation on white. Clear 'how it works' slides.",
  agentNotes:
    "Explain one mechanism per slide. `title` ≤ 7 words, `body` ≤ 30 words, optional `kicker` step label. Best as slides 3–5 of a deck after a relatable hook, not as the cover.",
  tags: ["education", "product", "how-it-works"],
  designSystem: { background: "#FFFFFF", headingFont: "inter", bodyFont: "inter", textColor: "#0A0A0A", secondaryColor: "#525252", accentColor: "#F5A524", cornerRadius: 40, margin: M, spacing: "airy" },
  layouts: {
    body: {
      background: "#FFFFFF",
      elements: [
        shape("badge", { x: M, y: 380, w: 170, h: 170, fill: "#FEF3C7", borderRadius: 44, name: "Icon badge" }),
        icon("icon", { x: M + 40, y: 420, w: 90, h: 90, icon: "bell", color: "#B45309", strokeWidth: 2.2, name: "Icon" }),
        text("kicker", { slot: "kicker", x: M, y: 620, w: INNER, h: 50, fontSize: 32, fontWeight: 700, letterSpacing: 10, uppercase: true, color: "#B45309", fit: "none", name: "Kicker" }),
        text("title", { slot: "title", x: M, y: 690, w: INNER, h: 360, fontSize: 88, fontWeight: 800, lineHeight: 1.06, letterSpacing: -2, color: "#0A0A0A", name: "Title" }),
        text("body", { slot: "body", below: { id: "title", gap: 40 }, x: M, y: 1080, w: INNER, h: 420, fontSize: 48, lineHeight: 1.42, color: "#525252", name: "Body" }),
      ],
    },
  },
  purposeMap: {},
  defaultLayout: "body",
  sample: [
    { purpose: "solution", kicker: "step 1", title: "Add your plants", body: "Name each plant and pick how often it needs water. Sprig suggests a starting interval." },
    { purpose: "solution", kicker: "step 2", title: "Get one nudge per plant", body: "Each plant reminds you on its own schedule. Soil still wet? Push it back a day." },
  ],
};

export const BUILTIN_TEMPLATES: TemplateSpec[] = [
  minimalText, boldCaption, notesApp, xPost, textThread, listicle, textOverPhoto, redditPost,
  storyCard, beforeAfter, editorial, screenshotCentered, productEducation,
].map((t) => TemplateSpecSchema.parse(t));
