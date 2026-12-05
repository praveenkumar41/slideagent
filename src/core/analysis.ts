/**
 * Structured analysis of an inspiration post. Produced by a vision-capable AI
 * agent (via MCP) and validated here. Content structure and visual design are
 * kept in separate fields so either can be reused on its own.
 */
import { z } from "zod";
import { HookTypeSchema } from "./schema";

const BoxPct = z.object({
  x: z.number().min(-10).max(110),
  y: z.number().min(-10).max(110),
  w: z.number().min(0).max(120),
  h: z.number().min(0).max(120),
});

export const InspirationAnalysisSchema = z.object({
  summary: z.string().min(1).max(600),
  slideCount: z.number().int().min(1).max(20),
  aspect: z.enum(["9:16", "4:5", "1:1", "other"]),
  /** Short label for the format, e.g. "notes-app", "photo + bold caption". */
  formatName: z.string().min(1).max(80),
  closestBuiltinTemplate: z.string().max(80).optional(),
  hook: z.object({
    type: HookTypeSchema,
    /** The hook's mechanism in your own words (never the original sentence). */
    mechanism: z.string().max(400),
    wordCount: z.number().int().min(0).max(200).optional(),
  }),
  contentStructure: z
    .array(
      z.object({
        index: z.number().int().min(1).max(20),
        purpose: z.string().min(1).max(40),
        /** Paraphrase of what the slide does. Do not transcribe the original text. */
        role: z.string().max(300),
        approxWords: z.number().int().min(0).max(400).optional(),
      }),
    )
    .min(1)
    .max(20),
  cta: z.object({ tier: z.enum(["none", "soft", "medium", "hard"]), mechanism: z.string().max(300) }),
  design: z.object({
    background: z.string().max(200),
    palette: z.array(z.string().max(40)).max(10),
    typography: z
      .array(
        z.object({
          role: z.string().max(40),
          style: z.string().max(120),
          approxSizePx: z.number().min(6).max(400).optional(),
          weight: z.string().max(30).optional(),
          case: z.enum(["sentence", "lower", "upper", "title", "mixed"]).optional(),
        }),
      )
      .max(10),
    alignment: z.string().max(80),
    density: z.enum(["low", "medium", "high"]),
    imageTextBalance: z.string().max(120),
    decorations: z.array(z.string().max(120)).max(12).default([]),
    spacing: z.string().max(200).optional(),
  }),
  slides: z
    .array(
      z.object({
        index: z.number().int().min(1).max(20),
        layout: z.string().max(400),
        elements: z
          .array(
            z.object({
              kind: z.enum(["title", "subtitle", "body", "image", "photo", "screenshot", "card", "chat", "icon", "decoration", "cta", "logo", "other"]),
              box: BoxPct.optional(),
              notes: z.string().max(200).optional(),
            }),
          )
          .max(30)
          .default([]),
      }),
    )
    .max(20)
    .default([]),
  whyItWorks: z.array(z.string().max(300)).max(10).default([]),
  /** Specific phrases, logos or photos from the original that must not be reused. */
  doNotCopy: z.array(z.string().max(200)).max(20).default([]),
});
export type InspirationAnalysis = z.infer<typeof InspirationAnalysisSchema>;
