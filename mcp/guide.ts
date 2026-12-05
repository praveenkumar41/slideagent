/** Text handed to MCP clients: server instructions and the element reference. */
import { FONTS } from "@/core/fonts";
import { ICON_NAMES, HOOK_TYPES } from "@/core/schema";
import { SLOT_NAMES } from "@/core/templates/engine";

export const SERVER_INSTRUCTIONS = `SlideAgent: a local slideshow studio. You are the brain; this server stores projects, renders slides (1080px wide PNG/JPEG) and exports them. The user watches every change live in the editor at the project's editorUrl.

LEARN A FORMAT FROM A POST ("make a version of this carousel for my product")
1. Get the slide images: the user drops screenshots on the app's home page, or gives you file paths or image URLs for import_images({paths} or {urls}, sourceUrl). This server never logs in to or scrapes Instagram/TikTok.
2. get_inspiration(number) to see every slide. Analyse format, hook mechanism, storytelling structure, typography, layout and CTA. Save it with save_inspiration_analysis (paraphrase; never transcribe their text).
3. get_brand_context. Follow its contentObjective first. Only claim facts listed there. Follow its voice, learnings and guardrails.
4. Pick the visual approach:
   - A built-in template that matches the format (list_templates) → create_slideshow with templateId + content.
   - No good match → recreate the layout freeform: create_slideshow with slides[].elements positioned in canvas pixels (9:16 = 1080×1920, 4:5 = 1080×1350, 1:1 = 1080×1080). Match the original's composition, hierarchy, spacing, fonts (closest available) and colors, but replace logos, photos and wording.
5. Write ORIGINAL content: keep slide count, pacing, text length, hook mechanism and CTA mechanism; never copy sentences, creator stories, logos or photos. Generate 3–5 hookOptions (different hook types) and ctaOptions (soft/medium/hard); use the strongest on the slides.
6. preview_slideshow → check the image and the warnings; fix with targeted edits (set_text, update_element, update_elements). Never regenerate the whole deck to fix one slide.
7. Give the user the editorUrl. Export (export_slideshow) only when asked.

LEARNING FROM RESULTS: call get_performance_summary before planning new decks and lean toward hook types/templates with better slide-2 reach and shares (flag small samples). Metrics come from record_posts: numbers the user gives you, or that you read with their permission (e.g. TikTok Studio / Instagram Insights). Link posts to decks with link_post_to_project.

EDITING EXISTING PROJECTS: get_project first (slide positions are 1-based; elements can be addressed by id or role such as "title"/"body"). Make the smallest change that does the job.

TEXT MARKUP inside text elements: **bold**, __accent color__, ==highlight==, and line breaks. Text shrinks to fit its box automatically (fit:"shrink"); keep copy short so it stays large.
TikTok safe area for 9:16: keep text roughly within y 200–1500 and x 88–960.`;

export function formatReference() {
  return {
    canvas: { "9:16": "1080×1920", "4:5": "1080×1350", "1:1": "1080×1080", units: "pixels, origin top-left" },
    commonElementProps: "id, type, role?, name?, x, y, w, h, rotation=0, opacity=1, hidden=false, locked=false, below?{id,gap} (auto-stack under another element's rendered text; id may be an element id or a role like 'title')",
    elementTypes: {
      text: "text, fontFamily, fontSize (max; shrinks to fit), minFontSize?, fit 'shrink'|'none', fontWeight 100–900, italic, uppercase, lineHeight, letterSpacing (1/100 em), textAlign left|center|right, verticalAlign top|middle|bottom, color, accentColor (for __x__), highlightColor (for ==x==), background (fill), padding, borderRadius, border{width,color}, shadow{x,y,blur,spread,color}, stroke{width,color} (caption outline), textShadow, hug (box hugs text: pills/bubbles)",
      image: "src 'asset:<uuid>' (import_asset first), fit cover|contain, focusX/focusY 0–100, zoom 1–5 (crop), borderRadius, mask none|circle, border, shadow, filters{brightness,contrast,saturate,grayscale,sepia,blur}, overlay{fill,opacity}, frame none|phone (phone bezel for app screenshots)",
      shape: "shape rect|ellipse, fill (color or gradient), borderRadius, border, shadow, backdropBlur",
      icon: `icon one of: ${ICON_NAMES.join(", ")}; color, strokeWidth, filled`,
      chat: "messages[{from:'me'|'them', text}], style imessage|dm-dark, fontFamily, fontSize, gap, meColor, themColor (bubbles stack automatically)",
    },
    fill: "a color ('#111111', 'rgba(0,0,0,0.5)', 'white', 'transparent') or a gradient {type:'linear'|'radial', angle, stops:[{color, at:0–100}]}",
    fonts: FONTS.map((f) => ({ key: f.key, label: f.label })),
    templateSlots: SLOT_NAMES,
    hookTypes: HOOK_TYPES,
    ctaTiers: { soft: "save/share/comment ask, no product", medium: "mentions the product in passing", hard: "names the product and tells them where to get it" },
  };
}
