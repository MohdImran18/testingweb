import type { Metadata } from "next";
import fs from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LegacyDocument from "@/components/LegacyDocument";
import QuickContactForm from "@/components/QuickContactForm";
import sanitizeBlogHtml from "@/lib/blog-sanitizer.cjs";
import { asRecord, asString, childString } from "@/lib/json-guards.cjs";
import { readSeoFields } from "@/lib/seo-fields.cjs";
import type { PublicBlogDetail } from "@/lib/public-api";

export const dynamic = "force-dynamic";
const ROOT = path.join(process.cwd(), "public", "original");
const API = "http://127.0.0.1:3000";

/** Fetch an API route and return the parsed JSON as an unverified value. */
async function apiJson(route: string): Promise<unknown> {
  try {
    const response = await fetch(`${API}${route}`, { cache: "no-store" });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

/** Read a `/api/public/blog/:slug` payload, preserving the previous optional-field shape. */
function readPublicBlog(payload: unknown): PublicBlogDetail | null {
  const blog = asRecord(asRecord(payload)?.blog);
  if (!blog) return null;
  const seo = asRecord(blog.seo);
  return {
    id: asString(blog.id),
    slug: asString(blog.slug) ?? "",
    title: asString(blog.title),
    excerpt: asString(blog.excerpt),
    category: asString(blog.category),
    author: asString(blog.author),
    featuredImage: asString(blog.featuredImage),
    imageAlt: asString(blog.imageAlt),
    status: asString(blog.status),
    publishAt: asString(blog.publishAt),
    updatedAt: asString(blog.updatedAt),
    content: asString(blog.content),
    seo: seo
      ? {
          title: asString(seo.title),
          description: asString(seo.description),
          keywords: asString(seo.keywords),
        }
      : undefined,
  };
}

function pagePath(slug: string[] = []) {
  return slug.length ? `/${slug.join("/")}` : "/";
}

async function getPage(file: string) {
  const safe = path.basename(file);
  if (!safe.endsWith(".html")) return null;
  try {
    const html = await fs.readFile(path.join(ROOT, safe), "utf8");
    const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || "";
    const rawBody = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || "";
    const styles = [...head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].flatMap((m) => {
      const css = m[1];
      return css === undefined ? [] : [css];
    });
    const links = [...head.matchAll(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi)]
      .flatMap((m) => {
        const href = m[1];
        return href === undefined ? [] : [href];
      })
      .filter((href) => /^(https?:)?\/\//.test(href));
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
      .map((m) => {
        const attributes = m[1] ?? "";
        const src = attributes.match(/src=["']([^"']+)["']/i)?.[1];
        const id = attributes.match(/id=["']([^"']+)["']/i)?.[1];
        const type = attributes.match(/type=["']([^"']+)["']/i)?.[1];
        return src ? { src, id, type } : { code: m[2] ?? "", id, type };
      })
      .filter(
        (item) =>
          !(
            item.code &&
            item.code.includes("hero-carousel") &&
            item.code.includes("data-hero-slide")
          ),
      );
    // Replace inline base64 image sources with the extracted, versioned public assets
    // before returning HTML to the browser. The browser-side image manager can still
    // apply an admin override afterwards using data-cb-image-key.
    const imageSources = new Map<string, string>();
    try {
      const manifestText = await fs.readFile(
        path.join(process.cwd(), "data", "site-image-manifest.json"),
        "utf8",
      );
      const manifest: unknown = JSON.parse(manifestText);
      if (Array.isArray(manifest)) {
        for (const item of manifest) {
          const id = childString(item, "id");
          const src = childString(item, "src");
          if (id && src) imageSources.set(id, src);
        }
      }
    } catch (error) {
      console.error("Unable to load site image manifest for legacy page:", error);
    }

    let imageIndex = 0;
    const body = rawBody
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<img\b[^>]*>/gi, (tag) => {
        const srcMatch = tag.match(/\bsrc\s*=\s*(["'])(.*?)\1/i);
        if (!srcMatch) return tag;
        const key = `${safe}::${imageIndex++}`;
        let updatedTag = tag;
        if (/^data:image\//i.test(srcMatch[2] ?? "")) {
          const replacement = imageSources.get(key);
          if (
            replacement &&
            /^(?:\/|https?:\/\/)/i.test(replacement) &&
            !/^data:/i.test(replacement)
          ) {
            const safeSource = replacement.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
            updatedTag = tag.replace(/\bsrc\s*=\s*(["']).*?\1/i, `src="${safeSource}"`);
          }
        }
        return /data-cb-image-key=/i.test(updatedTag)
          ? updatedTag
          : updatedTag.replace(/>$/, ` data-cb-image-key="${key}">`);
      });
    const title =
      html
        .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        ?.replace(/<[^>]+>/g, "")
        .trim() || "Clear Robotics";
    const description =
      head.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["'][^>]*>/i)?.[1] || "";
    return { body, styles, links, scripts, title, description };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const { slug = [] } = await params;
  const route = pagePath(slug);
  const seoResult = await apiJson(`/api/public/seo?path=${encodeURIComponent(route)}`);
  const seo = readSeoFields(seoResult);
  let blog: PublicBlogDetail | null = null;
  if (slug.length >= 2 && slug[0] === "blog") {
    const result = await apiJson(`/api/public/blog/${encodeURIComponent(slug.slice(1).join("/"))}`);
    blog = readPublicBlog(result);
  }
  const legacy = await getPage(slug.length ? `${slug.join("/")}.html` : "index.html");
  const title =
    seo.title ||
    blog?.seo?.title ||
    blog?.title ||
    legacy?.title ||
    "Clear Robotics | Cleaner Waterways for a Healthier Planet";
  const description =
    seo.description ||
    blog?.seo?.description ||
    blog?.excerpt ||
    legacy?.description ||
    "Unmanned electric and solar-powered waterway-cleanup vessels, aquatic weed collection and smart marine operations.";
  const canonical = seo.canonical || undefined;
  const robotsValue = seo.robots || "index,follow";
  const noindex = robotsValue.toLowerCase().includes("noindex");
  const nofollow = robotsValue.toLowerCase().includes("nofollow");
  const ogTitle = seo.ogTitle || blog?.seo?.title || title;
  const ogDescription = seo.ogDescription || description;
  const ogImage = seo.ogImage || blog?.featuredImage || undefined;
  return {
    title,
    description,
    keywords: seo.keywords || blog?.seo?.keywords || undefined,
    alternates: canonical ? { canonical } : undefined,
    robots: { index: !noindex, follow: !nofollow },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      images: ogImage ? [ogImage] : undefined,
      type: "website",
    },
  };
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  if (slug.length === 1 && slug[0] === "news.html") redirect("/blog");
  if (slug.length === 1 && slug[0] === "news") redirect("/blog");
  if (slug.length >= 2 && slug[0] === "blog") {
    const result = await apiJson(`/api/public/blog/${encodeURIComponent(slug.slice(1).join("/"))}`);
    const blog = readPublicBlog(result);
    if (!blog) notFound();
    return (
      <main className="cb-published-blog">
        <header className="cb-published-blog-header">
          <Link href="/">CLEARBOT</Link>
          <a href="/blog.html">Insights &amp; articles</a>
        </header>
        <article className="cb-published-blog-article">
          <div className="cb-published-blog-meta">
            {blog.category || "Clearbot Insights"} · {blog.author || "Clear Robotics"} ·{" "}
            {blog.publishAt ? new Date(blog.publishAt).toLocaleDateString("en-GB") : ""}
          </div>
          <h1>{blog.title}</h1>
          {blog.excerpt && <p className="cb-published-blog-excerpt">{blog.excerpt}</p>}
          {blog.featuredImage && (
            <img
              className="cb-published-blog-cover"
              src={blog.featuredImage}
              alt={blog.imageAlt || blog.title}
            />
          )}
          <div
            className="cb-published-blog-content"
            dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(blog.content || "") }}
          />
          <a className="cb-published-blog-back" href="/blog.html">
            ← Back to all insights
          </a>
        </article>
        <QuickContactForm />
        <footer className="cb-published-blog-footer">
          © {new Date().getFullYear()} Clear Robotics · Cleaner Waterways for a Healthier Planet
        </footer>
      </main>
    );
  }
  const file = slug.length ? `${slug.join("/")}.html` : "index.html";
  const page = await getPage(file);
  if (!page) {
    notFound();
    throw new Error("Requested website page was not found.");
  }
  return <LegacyDocument {...page} />;
}
