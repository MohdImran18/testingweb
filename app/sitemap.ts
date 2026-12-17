import type { MetadataRoute } from "next";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { asRecord, asString } from "@/lib/json-guards.cjs";

export const dynamic = "force-dynamic";

const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.clearbot.org").replace(/\/$/, "");
const originalPagesDir = path.join(process.cwd(), "public", "original");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pageEntries: MetadataRoute.Sitemap = [];

  try {
    const files = (await readdir(originalPagesDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".html"))
      .map((entry) => entry.name)
      .filter((name) => !["news.html"].includes(name.toLowerCase()))
      .sort((a, b) => a.localeCompare(b));

    for (const filename of files) {
      const fileStat = await stat(path.join(originalPagesDir, filename));
      const pathname =
        filename.toLowerCase() === "index.html" ? "/" : `/${filename.replace(/\.html$/i, "")}`;
      pageEntries.push({
        url: `${base}${pathname === "/" ? "" : pathname}`,
        lastModified: fileStat.mtime,
        changeFrequency: "monthly",
        priority: pathname === "/" ? 1 : 0.7,
      });
    }
  } catch (error) {
    console.error("Unable to discover legacy pages for sitemap:", error);
  }

  let blogs: { slug: string; updatedAt?: string; publishAt?: string }[] = [];
  try {
    const response = await fetch("http://127.0.0.1:3000/api/public/blogs", { cache: "no-store" });
    if (response.ok) {
      const payload: unknown = await response.json();
      const items = asRecord(payload)?.blogs;
      if (Array.isArray(items)) {
        blogs = items.flatMap((item) => {
          const slug = asString(asRecord(item)?.slug);
          if (!slug) return [];
          return [
            {
              slug,
              updatedAt: asString(asRecord(item)?.updatedAt),
              publishAt: asString(asRecord(item)?.publishAt),
            },
          ];
        });
      }
    }
  } catch {
    // The API may be unavailable during a static build or local tooling run.
  }

  const blogEntries: MetadataRoute.Sitemap = blogs
    .filter((blog) => typeof blog.slug === "string" && blog.slug.length > 0)
    .map((blog) => ({
      url: `${base}/blog/${encodeURIComponent(blog.slug)}`,
      lastModified: new Date(blog.updatedAt || blog.publishAt || Date.now()),
      changeFrequency: "monthly",
      priority: 0.6,
    }));

  return [...pageEntries, ...blogEntries];
}
