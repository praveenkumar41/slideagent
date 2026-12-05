import type { InspirationAnalysis } from "@/core/analysis";

export interface AssetRow { id: string; originalName: string; mime: string; width: number; height: number; bytes: number; category: string; tags: string[]; createdAt: string }

export const CATEGORIES = [
  { value: "app-ui", label: "App screenshots" },
  { value: "logo", label: "Logo" },
  { value: "product", label: "Product shots" },
  { value: "background", label: "Backgrounds" },
  { value: "photo", label: "Photos" },
  { value: "icon", label: "Icons" },
  { value: "avatar", label: "Avatars" },
];

export interface InspirationLite {
  id: string; number: number; sourceUrl: string | null; platform: string; title: string; images: { file: string; width: number; height: number }[];
  analysis: InspirationAnalysis | null; notes: string; caption: string; author: string; createdAt: string;
}
