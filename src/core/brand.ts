import { z } from "zod";
import { ColorSchema, FontKeySchema } from "./schema";

export const BrandProfileSchema = z.object({
  name: z.string().min(1).max(80),
  /** Identity shown on social-post templates (X post, Reddit, chat header). */
  persona: z.object({
    displayName: z.string().max(60),
    handle: z.string().max(40),
    avatarAssetId: z.string().uuid().optional(),
  }),
  logoAssetId: z.string().uuid().optional(),
  kit: z.object({
    colors: z.array(ColorSchema).max(10),
    headingFont: FontKeySchema,
    bodyFont: FontKeySchema,
  }),
  oneLiner: z.string().max(600),
  /** The goal every post serves; agents read this before writing anything. */
  contentObjective: z.string().max(3000).default(""),
  /** Verified product facts. Agents must not claim anything outside these. */
  facts: z.array(z.string().max(1000)).max(100),
  audiences: z.array(z.string().max(500)).max(100),
  voice: z.array(z.string().max(1000)).max(100),
  guardrails: z.array(z.string().max(1000)).max(100),
  /** What has worked or failed in this brand's own posting data. */
  learnings: z.array(z.string().max(1000)).max(200),
  ctaExamples: z.object({
    soft: z.array(z.string().max(500)).max(40),
    medium: z.array(z.string().max(500)).max(40),
    hard: z.array(z.string().max(500)).max(40),
  }),
});
export type BrandProfile = z.infer<typeof BrandProfileSchema>;
export type BrandProfileInput = z.input<typeof BrandProfileSchema>;

/**
 * Default brand on first run: "Sprig", a FICTIONAL plant-care reminder app used only as a demo.
 * Replace it with your own product under Brand & settings (or via the API) before making real posts.
 */
export const SAMPLE_BRAND: BrandProfile = {
  name: "Sprig (demo brand)",
  contentObjective: "Demo only. Replace with your goal, e.g. 'Get new followers who own 5+ houseplants; every post should be worth saving.'",
  persona: { displayName: "Sprig", handle: "@sprig.demo" },
  kit: { colors: ["#14281D", "#FFFFFF", "#7BC47F", "#F2C14E", "#F4F1EA"], headingFont: "inter", bodyFont: "inter" },
  oneLiner:
    "Sprig is a fictional demo app: it gives every houseplant its own watering reminder, so you stop guessing which plant needs water.",
  facts: [
    "This is a fictional demo brand. Replace every fact here with verified facts about your own product.",
    "Each plant gets its own watering interval and its own reminder.",
    "If the soil is still wet, you can push a plant's reminder back a day.",
    "Free for the first 5 plants (demo pricing, not a real offer).",
  ],
  audiences: ["People with 5+ houseplants who keep losing track", "First-time plant owners", "People who have 'killed every plant they owned'"],
  voice: [
    "Short sentences. Social-native, lowercase is fine. Sounds like a person, not a brand.",
    "Relatable first, product second. Most slides should work with the product removed.",
    "Specific, concrete moments (the crunchy fern, the third basil, the plant on the top shelf).",
    "No corporate words (unlock, elevate, game-changer, revolutionize), no hashtags inside slides.",
  ],
  guardrails: [
    "No invented statistics, studies or user counts.",
    "Do not claim features that are not listed in facts.",
    "Do not copy wording, logos, photos or illustrations from inspiration posts. Recreate the format only.",
  ],
  learnings: [
    "Example entries (replace with what your own posting data shows):",
    "Covers decide most of the outcome: watch how many viewers reach slide 2.",
    "Brand-free relatable covers usually beat product shots on slide 1.",
  ],
  ctaExamples: {
    soft: ["save this for your next plant shopping trip", "send this to the friend with the crunchy fern", "which one are you?"],
    medium: ["i fixed this with one reminder per plant", "the app is called sprig if you're curious"],
    hard: ["that's why i built sprig", "search \"sprig plants\" on the app store. first 5 plants are free"],
  },
};
