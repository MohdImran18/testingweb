import type { SiteImage } from "../features/media/types";

export function dateText(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function makeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function imagePageTitle(page: string) {
  if (page === "index.html") return "Homepage";
  if (page === "about.html") return "About Us";
  const base = page
    .replace(/\.html$/i, "")
    .replace(/^(project|service)-/i, "$1 — ")
    .replace(/-/g, " ");
  return base.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function imageSource(slot: SiteImage) {
  if (!slot || typeof slot.src !== "string" || !slot.src.trim()) return "";
  if (typeof slot.url === "string" && slot.url) return slot.url;
  if (/^(https?:|data:|blob:)/i.test(slot.src)) return slot.src;
  return `/${slot.src.replace(/^\.\//, "").replace(/^\//, "")}`;
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function imageFormat(src: string) {
  const dataMime = src.match(/^data:image\/([^;,]+)/i)?.[1];
  if (dataMime) return dataMime.toUpperCase().replace("JPEG", "JPG");
  try {
    const path = new URL(
      src,
      typeof window !== "undefined" ? window.location.origin : "https://clearbot.invalid",
    ).pathname;
    const ext = path.split(".").pop() || "image";
    return ext.toUpperCase() === "JPEG" ? "JPG" : ext.toUpperCase();
  } catch {
    return "IMAGE";
  }
}

export const homeHeroSlideNames = [
  "Waterway cleanup",
  "Alligator Neo",
  "Class 2 Skimmer",
  "Class 3 Skimmer",
  "Fetch Skimmer",
];
export function heroSlideNumber(slot: SiteImage) {
  if (slot.page !== "index.html") return 0;
  const match = slot.id.match(/^index\.html::([1-5])$/);
  return match ? Number(match[1]) : 0;
}
export function imageRequirement(slot: SiteImage) {
  const slide = heroSlideNumber(slot);
  if (slide)
    return {
      size: "1920 × 900 px",
      detail: "Homepage hero slider · wide 2.13:1 crop",
      minimumWidth: 1920,
    };
  const alt = (slot.alt || "").toLowerCase();
  if (/youtube|video|thumbnail/.test(alt) || /ytimg\.com/.test(slot.src))
    return { size: "1280 × 720 px", detail: "Video thumbnail · 16:9 crop", minimumWidth: 1280 };
  if (
    /logo|partner|client/.test(alt) ||
    /logo|partner|client/i.test(slot.src) ||
    /\.svg(?:$|\?)/i.test(slot.src)
  )
    return {
      size: "SVG or 600 × 300 px PNG",
      detail: "Transparent logo artwork",
      minimumWidth: 600,
    };
  return {
    size: "1200 px wide minimum",
    detail: "Keep the original image aspect ratio",
    minimumWidth: 1200,
  };
}
export function imageResolutionStatus(slot: SiteImage, actual: string) {
  const width = Number((actual || "").match(/^([\d,]+)/)?.[1]?.replace(/,/g, ""));
  if (!width) return "Checking actual resolution";
  return width >= imageRequirement(slot).minimumWidth
    ? "Meets recommendation"
    : "Below recommendation";
}
