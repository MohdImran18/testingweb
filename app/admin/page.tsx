"use client";
import "./admin.css";
import { Field, Modal, Stat } from "./components/AdminPrimitives";
import { AdminShell } from "./components/AdminShell";
import { SettingsSection } from "./components/sections/SettingsSection";
import { LeadsSection } from "./components/sections/LeadsSection";
import {
  SeoSection,
  createDefaultSeoForm,
  type SeoFormValues,
} from "./components/sections/SeoSection";
import { ProjectsSection } from "./components/sections/ProjectsSection";
import { adminApi } from "./lib/admin-api";
import { readFileAsDataUrl } from "./lib/read-file";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  BookOpen,
  Check,
  CirclePlus,
  Images,
  FileText,
  Globe,
  ImagePlus,
  LayoutDashboard,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";

import type { DashboardSnapshot, AdminSettingsSnapshot } from "./features/dashboard/types";
import type { User } from "./features/team/types";
import type { Lead, LeadPatch } from "./features/leads/types";
import {
  leadStatuses as statuses,
  leadStatusLabels as statusLabels,
  emptyManualLead as emptyLead,
} from "./features/leads/types";
import type { Blog, Category } from "./features/blogs/types";
import { createEmptyBlog as emptyBlog } from "./features/blogs/types";
import type { Project } from "./features/projects/types";
import type { SeoPage } from "./features/seo/types";
import type { SiteImage, ClientPartner } from "./features/media/types";
import type { Section } from "./features/types";
import {
  dateText,
  makeSlug,
  imagePageTitle,
  imageSource,
  formatBytes,
  imageFormat,
  homeHeroSlideNames,
  heroSlideNumber,
  imageRequirement,
  imageResolutionStatus,
} from "./lib/formatters";

const api = adminApi;

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dashboard, setDashboard] = useState<DashboardSnapshot | null>(null);
  const [settings, setSettings] = useState<AdminSettingsSnapshot | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadSearch, setLeadSearch] = useState("");
  const [leadStatus, setLeadStatus] = useState("all");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({ ...emptyLead });
  const [leadNote, setLeadNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const emptyProject = (): Project => ({
    id: "",
    title: "",
    slug: "",
    location: "",
    category: "",
    summary: "",
    image: "",
    videoUrl: "",
    detailUrl: "",
    status: "draft",
  });
  const [project, setProject] = useState<Project>(emptyProject());
  const [editingProject, setEditingProject] = useState(false);
  const [siteImages, setSiteImages] = useState<SiteImage[]>([]);
  const [partners, setPartners] = useState<ClientPartner[]>([]);
  const emptyPartner = (): ClientPartner => ({
    id: "",
    name: "",
    image: "",
    alt: "",
    active: true,
    priority: 0,
    publishAt: "",
    unpublishAt: "",
  });
  const [partner, setPartner] = useState<ClientPartner>(emptyPartner());
  const [editingPartner, setEditingPartner] = useState(false);
  const [imageDimensions, setImageDimensions] = useState<Record<string, string>>({});
  const [imageFileSizes, setImageFileSizes] = useState<Record<string, string>>({});
  const [siteImageSearch, setSiteImageSearch] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [blog, setBlog] = useState<Blog>(emptyBlog());
  const [editingBlog, setEditingBlog] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const editorRef = useRef<HTMLDivElement>(null);
  const [seoPages, setSeoPages] = useState<SeoPage[]>([]);
  const [seoPath, setSeoPath] = useState("/");
  const [seoForm, setSeoForm] = useState<SeoFormValues>(() => createDefaultSeoForm());
  // Tracks the page whose saved SEO fields are currently in `seoForm`, so a
  // page switch rewrites the form without an extra render pass.
  const [seoSyncedKey, setSeoSyncedKey] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "sales" });
  const [newUserOpen, setNewUserOpen] = useState(false);

  const canLeads = user?.role === "super_admin" || user?.role === "sales";
  const canContent = user?.role === "super_admin" || user?.role === "marketing";
  const isSuper = user?.role === "super_admin";

  const loadAll = useCallback(async () => {
    setError("");
    const me = await api<{ user: User }>("/api/admin/auth/me");
    setUser(me.user);
    const base = await Promise.all([
      api<DashboardSnapshot>("/api/admin/dashboard"),
      api<AdminSettingsSnapshot>("/api/admin/settings"),
    ]);
    setDashboard(base[0]);
    setSettings(base[1]);
    if (me.user.role !== "marketing") {
      const l = await api<{ leads: Lead[] }>("/api/admin/leads");
      setLeads(l.leads);
    }
    if (me.user.role !== "sales") {
      const [b, p, c, s, im, pa] = await Promise.all([
        api<{ blogs: Blog[] }>("/api/admin/blogs"),
        api<{ projects: Project[] }>("/api/admin/projects"),
        api<{ categories: Category[] }>("/api/admin/categories"),
        api<{ pages: SeoPage[] }>("/api/admin/seo"),
        api<{ images: SiteImage[] }>("/api/admin/site-images"),
        api<{ partners: ClientPartner[] }>("/api/admin/client-partners"),
      ]);
      setBlogs(b.blogs);
      setProjects(p.projects);
      setCategories(c.categories);
      setSeoPages(s.pages);
      setSiteImages(im.images);
      setPartners(pa.partners);
    }
    if (me.user.role === "super_admin") {
      const u = await api<{ users: User[] }>("/api/admin/users");
      setUsers(u.users);
    }
  }, []);

  useEffect(() => {
    // The load is asynchronous, so it runs inside an async IIFE with its own
    // error handling rather than synchronously in the effect body.
    let cancelled = false;
    void (async () => {
      try {
        await loadAll();
      } catch {
        window.location.href = "/admin/login";
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAll]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  // Keep the SEO editor in sync with the selected page. Adjusting state during
  // render (instead of in an effect) avoids a second render with stale fields.
  const selectedSeoPage = seoPages.find((p) => p.path === seoPath);
  const seoSyncKey = `${seoPath}::${JSON.stringify(selectedSeoPage?.fields || {})}`;
  if (seoSyncedKey !== seoSyncKey) {
    setSeoSyncedKey(seoSyncKey);
    setSeoForm(createDefaultSeoForm(selectedSeoPage?.fields || {}));
  }
  useEffect(() => {
    if (editorRef.current && editingBlog) editorRef.current.innerHTML = blog.content || "";
  }, [editingBlog, blog.id, blog.content]);

  async function refreshLeads() {
    try {
      const r = await api<{ leads: Lead[] }>(
        `/api/admin/leads?status=${encodeURIComponent(leadStatus)}&q=${encodeURIComponent(leadSearch)}`,
      );
      setLeads(r.leads);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function openLead(lead: Lead) {
    setSelectedLead(lead);
    setFollowUp(lead.followUpAt || "");
    setLeadNote("");
  }
  async function saveLeadPatch(id: string, patch: LeadPatch) {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ lead: Lead }>(`/api/admin/leads/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setLeads((prev) => prev.map((x) => (x.id === id ? r.lead : x)));
      setSelectedLead(r.lead);
      setNotice("Lead updated successfully.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function addManualLead(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/leads", { method: "POST", body: JSON.stringify(manual) });
      setManual({ ...emptyLead });
      setManualOpen(false);
      await refreshLeads();
      const d = await api<DashboardSnapshot>("/api/admin/dashboard");
      setDashboard(d);
      setNotice("Manual enquiry saved. Check its notification status in the lead details.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function exportCsv() {
    const rows = [
      "Enquiry ID,Name,Email,Phone,Company,Country,Source,Status,Created At",
      ...leads.map((l) =>
        [l.id, l.fullName, l.email, l.phone, l.company, l.country, l.source, l.status, l.createdAt]
          .map((v) => `"${String(v || "").replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = "clearbot-leads.csv";
    a.click();
    URL.revokeObjectURL(href);
  }

  async function saveProject(e: FormEvent) {
    e.preventDefault();
    if (!project.title.trim()) {
      setError("Please enter a project title.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = { ...project, slug: project.slug || makeSlug(project.title) };
      const result = await api<{ project: Project }>(
        project.id
          ? `/api/admin/projects/${encodeURIComponent(project.id)}`
          : "/api/admin/projects",
        { method: project.id ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      setProjects((prev) =>
        project.id
          ? prev.map((p) => (p.id === result.project.id ? result.project : p))
          : [result.project, ...prev],
      );
      setProject(emptyProject());
      setEditingProject(false);
      setNotice("Project saved successfully.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function deleteProject(item: Project) {
    if (
      !window.confirm(
        `Delete "${item.title}"? This removes it from Admin and the public Projects page.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/projects/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      setProjects((prev) => prev.filter((p) => p.id !== item.id));
      setNotice("Project deleted.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleProject(item: Project) {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ project: Project }>(
        `/api/admin/projects/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: item.status === "published" ? "draft" : "published" }),
        },
      );
      setProjects((prev) => prev.map((p) => (p.id === item.id ? r.project : p)));
      setNotice(r.project.status === "published" ? "Project published." : "Project unpublished.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function refreshProjects() {
    try {
      const result = await api<{ projects: Project[] }>("/api/admin/projects");
      setProjects(result.projects);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function refreshPartners() {
    try {
      const result = await api<{ partners: ClientPartner[] }>("/api/admin/client-partners");
      setPartners(result.partners);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function createBlog() {
    setBlog(emptyBlog());
    setEditingBlog(true);
    setSection("blogs");
  }
  function editBlog(item: Blog) {
    setBlog({ ...item, seo: item.seo || { title: "", description: "", keywords: "" } });
    setEditingBlog(true);
  }
  async function saveBlog(status?: string) {
    const content = editorRef.current?.innerHTML || blog.content;
    const payload = {
      ...blog,
      content,
      status: status || blog.status,
      slug: blog.slug || makeSlug(blog.title),
      author: blog.author || user?.name,
    };
    if (!payload.title.trim()) {
      setError("Please enter a blog title.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let result;
      if (blog.id)
        result = await api<{ blog: Blog }>(`/api/admin/blogs/${blog.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      else
        result = await api<{ blog: Blog }>("/api/admin/blogs", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      setBlogs((prev) => [result.blog, ...prev.filter((b) => b.id !== result.blog.id)]);
      setBlog(result.blog);
      setNotice(
        result.blog.status === "published" ? "Blog published successfully." : "Blog draft saved.",
      );
      setEditingBlog(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function deleteBlog(item: Blog) {
    if (!confirm(`Delete â€œ${item.title}â€? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/blogs/${item.id}`, { method: "DELETE" });
      setBlogs((prev) => prev.filter((b) => b.id !== item.id));
      setNotice("Blog deleted.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function addCategory(e: FormEvent) {
    e.preventDefault();
    if (!categoryName.trim()) return;
    try {
      const r = await api<{ category: Category }>("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: categoryName }),
      });
      setCategories((prev) => [r.category, ...prev]);
      setCategoryName("");
      setNotice("Category added.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  /** Upload an image and insert it at the caret in the rich-text blog editor. */
  async function insertEditorImage(file?: File) {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, "Image read failed");
      const r = await api<{ url: string }>("/api/admin/uploads", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      editorRef.current?.focus();
      document.execCommand("insertImage", false, r.url);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function uploadImage(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const dataUrl = await readFileAsDataUrl(file, "Could not read image.");
      const r = await api<{ url: string }>("/api/admin/uploads", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      setBlog((prev) => ({
        ...prev,
        featuredImage: r.url,
        imageAlt: prev.imageAlt || file.name.replace(/\.[^.]+$/, ""),
      }));
      setNotice("Image uploaded.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function importOriginalPartners() {
    if (
      !window.confirm(
        "Import missing original homepage logos? Existing partner records will not be changed.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{
        imported: number;
        skipped: number;
        failed: number;
        errors?: { id: string; error: string }[];
      }>("/api/admin/client-partners/import-originals", { method: "POST" });
      const refreshed = await api<{ partners: ClientPartner[] }>("/api/admin/client-partners");
      setPartners(refreshed.partners);
      setNotice(
        `Original logos imported: ${result.imported}; already present: ${result.skipped}; failed: ${result.failed}.`,
      );
      if (result.errors?.length)
        setError(
          result.errors
            .slice(0, 3)
            .map((item) => `${item.id}: ${item.error}`)
            .join(" | "),
        );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function editPartner(item: ClientPartner) {
    setPartner({ ...item });
    setEditingPartner(true);
  }
  async function savePartner(e: FormEvent) {
    e.preventDefault();
    if (!partner.name.trim() || !partner.image) {
      setError("Partner name and logo are required.");
      return;
    }
    if (
      partner.publishAt &&
      partner.unpublishAt &&
      new Date(partner.unpublishAt) <= new Date(partner.publishAt)
    ) {
      setError("Hide date/time must be after publish date/time.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...partner,
        name: partner.name.trim(),
        alt: partner.alt.trim() || partner.name.trim(),
        priority: Number(partner.priority),
        publishAt: partner.publishAt ? new Date(partner.publishAt).toISOString() : "",
        unpublishAt: partner.unpublishAt ? new Date(partner.unpublishAt).toISOString() : "",
      };
      const result = await api<{ partner: ClientPartner }>(
        partner.id
          ? `/api/admin/client-partners/${encodeURIComponent(partner.id)}`
          : "/api/admin/client-partners",
        { method: partner.id ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      setPartners((prev) =>
        partner.id
          ? prev.map((x) => (x.id === result.partner.id ? result.partner : x))
          : [result.partner, ...prev],
      );
      setPartner(emptyPartner());
      setEditingPartner(false);
      setNotice("Client / partner saved successfully.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function uploadPartnerLogo(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (!/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(file.type))
        throw new Error("Use JPG, PNG, WEBP, GIF or SVG logo files.");
      if (file.size > 5 * 1024 * 1024) throw new Error("Logo must be 5 MB or smaller.");
      const dataUrl = await readFileAsDataUrl(file, "Could not read logo.");
      const uploaded = await api<{ url: string }>("/api/admin/uploads", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      setPartner((prev) => ({
        ...prev,
        image: uploaded.url,
        alt: prev.alt || prev.name || file.name.replace(/\\.[^.]+$/, ""),
      }));
      setNotice("Partner logo uploaded.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function deletePartner(item: ClientPartner) {
    if (!window.confirm(`Delete "${item.name}"? It will be removed from the homepage.`)) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/client-partners/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      setPartners((prev) => prev.filter((x) => x.id !== item.id));
      setNotice("Partner deleted.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function togglePartner(item: ClientPartner) {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ partner: ClientPartner }>(
        `/api/admin/client-partners/${encodeURIComponent(item.id)}`,
        { method: "PATCH", body: JSON.stringify({ active: !item.active }) },
      );
      setPartners((prev) => prev.map((x) => (x.id === item.id ? r.partner : x)));
      setNotice(r.partner.active ? "Partner activated." : "Partner deactivated.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadSiteImage(slot: SiteImage, file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type))
        throw new Error("Use JPG, PNG, WEBP or GIF images.");
      if (file.size > 5 * 1024 * 1024) throw new Error("Image must be 5 MB or smaller.");
      const dataUrl = await readFileAsDataUrl(file, "Could not read image.");
      const uploaded = await api<{ url: string }>("/api/admin/uploads", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      await api("/api/admin/site-images", {
        method: "PUT",
        body: JSON.stringify({ id: slot.id, url: uploaded.url }),
      });
      setSiteImages((prev) =>
        prev.map((item) => (item.id === slot.id ? { ...item, url: uploaded.url } : item)),
      );
      setNotice("Website image replaced successfully.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function uploadSiteVideo(slot: SiteImage, file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (!/^video\/(mp4|webm|quicktime)$/.test(file.type))
        throw new Error("Use MP4, WebM or MOV video.");
      if (file.size > 30 * 1024 * 1024) throw new Error("Video must be 30 MB or smaller.");
      const dataUrl = await readFileAsDataUrl(file, "Could not read video.");
      const uploaded = await api<{ url: string }>("/api/admin/uploads", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      await api("/api/admin/site-images", {
        method: "PUT",
        body: JSON.stringify({ id: slot.id, videoUrl: uploaded.url }),
      });
      setSiteImages((prev) =>
        prev.map((item) => (item.id === slot.id ? { ...item, videoUrl: uploaded.url } : item)),
      );
      setNotice("Product video uploaded successfully.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function resetSiteVideo(slot: SiteImage) {
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/site-images", {
        method: "PUT",
        body: JSON.stringify({ id: slot.id, videoUrl: "" }),
      });
      setSiteImages((prev) =>
        prev.map((item) => (item.id === slot.id ? { ...item, videoUrl: "" } : item)),
      );
      setNotice("Product video removed. Image fallback restored.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function resetSiteImage(slot: SiteImage) {
    setBusy(true);
    try {
      await api("/api/admin/site-images", {
        method: "PUT",
        body: JSON.stringify({ id: slot.id, url: "" }),
      });
      setSiteImages((prev) =>
        prev.map((item) => (item.id === slot.id ? { ...item, url: "" } : item)),
      );
      setNotice("Original image restored.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function recordSiteImageMeta(slot: SiteImage, img: HTMLImageElement) {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (width && height)
      setImageDimensions((prev) => ({
        ...prev,
        [slot.id]: `${width.toLocaleString()} × ${height.toLocaleString()} px · ${(width / height).toFixed(2)}:1`,
      }));
    const src = img.currentSrc || imageSource(slot);
    if (/^data:image\//i.test(src)) {
      const comma = src.indexOf(",");
      const payload = src.slice(comma + 1);
      const bytes = /;base64,/i.test(src)
        ? Math.max(
            0,
            Math.floor((payload.length * 3) / 4) -
              (payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0),
          )
        : new Blob([decodeURIComponent(payload)]).size;
      setImageFileSizes((prev) => ({ ...prev, [slot.id]: formatBytes(bytes) }));
      return;
    }
    try {
      const parsed = new URL(src, window.location.href);
      if (parsed.origin !== window.location.origin) {
        setImageFileSizes((prev) => ({ ...prev, [slot.id]: "External CDN" }));
        return;
      }
      const response = await fetch(parsed.toString(), {
        method: "HEAD",
        credentials: "same-origin",
        cache: "force-cache",
      });
      const length = Number(response.headers.get("content-length") || 0);
      if (response.ok && length > 0) {
        setImageFileSizes((prev) => ({ ...prev, [slot.id]: formatBytes(length) }));
        return;
      }
      const fallback = await fetch(parsed.toString(), {
        credentials: "same-origin",
        cache: "force-cache",
      });
      if (fallback.ok) {
        const blob = await fallback.blob();
        setImageFileSizes((prev) => ({ ...prev, [slot.id]: formatBytes(blob.size) }));
        return;
      }
      setImageFileSizes((prev) => ({ ...prev, [slot.id]: "Size unavailable" }));
    } catch {
      setImageFileSizes((prev) => ({ ...prev, [slot.id]: "External / unavailable" }));
    }
  }
  async function saveSeo(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ seo: SeoPage }>("/api/admin/seo", {
        method: "PUT",
        body: JSON.stringify({ path: seoPath, ...seoForm }),
      });
      setSeoPages((prev) => [r.seo, ...prev.filter((p) => p.path !== seoPath)]);
      setNotice("SEO settings saved for " + seoPath);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function addUser(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ user: User }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      setUsers((prev) => [r.user, ...prev]);
      setNewUser({ name: "", email: "", password: "", role: "sales" });
      setNewUserOpen(false);
      setNotice("User account created.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleUser(u: User) {
    try {
      const r = await api<{ user: User }>(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !u.active }),
      });
      setUsers((prev) => prev.map((v) => (v.id === u.id ? r.user : v)));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function logout() {
    await api("/api/admin/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
    window.location.href = "/admin/login";
  }
  async function refresh() {
    setBusy(true);
    try {
      await loadAll();
      setNotice("Dashboard refreshed.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const filteredLeads = useMemo(
    () =>
      leads.filter(
        (l) =>
          (leadStatus === "all" || l.status === leadStatus) &&
          (!leadSearch ||
            [l.fullName, l.email, l.company, l.country, l.phone].some((v) =>
              String(v || "")
                .toLowerCase()
                .includes(leadSearch.toLowerCase()),
            )),
      ),
    [leads, leadStatus, leadSearch],
  );
  const groupedSiteImages = useMemo(() => {
    const pageOrder = [
      "Homepage Hero Slider",
      "index.html",
      "about.html",
      "products.html",
      "projects.html",
      "class-1.html",
      "class-2.html",
      "class-3.html",
      "alligator.html",
      "deployment-models.html",
      "services.html",
      "service-bathymetric-survey.html",
      "service-draft-survey.html",
      "service-hyacinth-removal.html",
      "service-solid-waste-recovery.html",
      "project-falgu-river-gaya.html",
      "project-hong-kong-oil-response.html",
      "project-ilugin-river-philippines.html",
      "project-jnpa-mumbai.html",
      "project-lohagarh-fort-bharatpur.html",
      "project-nonbah-river-meghalaya.html",
      "project-putiya-kavin-chira-kerala.html",
      "project-sentx-landfill-hong-kong.html",
      "project-sino-group-hong-kong.html",
      "project-umiam-lake-meghalaya.html",
      "blog.html",
      "news.html",
      "blog-complete-waterway-fleet.html",
      "blog-diesel-to-digital.html",
      "blog-digital-twins.html",
      "blog-service-based-management.html",
      "contact.html",
    ];

    // Normalize normal records and flatten malformed numeric-key containers.
    const flatSlots: SiteImage[] = [];

    const collectSlots = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(collectSlots);
        return;
      }

      if (!value || typeof value !== "object") return;

      const item = value as Partial<SiteImage>;

      if (
        typeof item.id === "string" &&
        typeof item.page === "string" &&
        typeof item.src === "string"
      ) {
        flatSlots.push({
          id: item.id,
          page: item.page,
          src: item.src,
          alt: typeof item.alt === "string" ? item.alt : "",
          url: typeof item.url === "string" ? item.url : "",
          videoUrl: typeof item.videoUrl === "string" ? item.videoUrl : "",
        });
        return;
      }

      Object.values(value as Record<string, unknown>).forEach((child) => {
        if (child && typeof child === "object") collectSlots(child);
      });
    };

    (siteImages as unknown[]).forEach(collectSlots);

    const uniqueSlots = Array.from(new Map(flatSlots.map((slot) => [slot.id, slot])).values());

    const order = new Map(pageOrder.map((page, index) => [page, index]));
    const query = siteImageSearch.trim().toLowerCase();

    const filtered = uniqueSlots.filter((slot) => {
      const slide = heroSlideNumber(slot);
      return (
        !query ||
        [slot.page, slot.alt, slot.src, slide ? "homepage hero slider" : ""].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(query),
        )
      );
    });

    const grouped = new Map<string, SiteImage[]>();

    for (const slot of filtered) {
      const key = heroSlideNumber(slot) ? "Homepage Hero Slider" : slot.page || "Other pages";

      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(slot);
    }

    return Array.from(grouped.entries()).sort(
      ([a], [b]) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b),
    );
  }, [siteImages, siteImageSearch]);
  const tabs = [
    { id: "overview" as Section, label: "Overview", icon: LayoutDashboard, show: true },
    { id: "leads" as Section, label: "Leads & enquiries", icon: Users, show: canLeads },
    { id: "projects" as Section, label: "Projects manager", icon: FileText, show: canContent },
    { id: "blogs" as Section, label: "Blog manager", icon: BookOpen, show: canContent },
    { id: "images" as Section, label: "Image manager", icon: Images, show: canContent },
    { id: "partners" as Section, label: "Clients & Partners", icon: Images, show: canContent },
    { id: "seo" as Section, label: "SEO manager", icon: Globe, show: canContent },
    { id: "users" as Section, label: "User access", icon: Shield, show: isSuper },
    { id: "settings" as Section, label: "Settings", icon: Settings, show: true },
  ].filter((t) => t.show);

  if (loading)
    return (
      <div className="cb-admin-loading">
        <LoaderCircle className="spin" size={25} /> Checking secure admin session…
      </div>
    );
  if (!user) return null;

  const sectionTitle: Record<Section, string> = {
    overview: "Dashboard",
    leads: "Lead & Enquiry Management",
    projects: "Project Management",
    blogs: "Blog & Content Manager",
    images: "Website Image Manager",
    partners: "Clients & Partners Management",
    seo: "SEO Management",
    users: "User & Role Management",
    settings: "System Settings",
  };
  return (
    <AdminShell
      user={user}
      section={section}
      tabs={tabs}
      title={sectionTitle[section]}
      newToday={dashboard?.newToday || 0}
      onSelectSection={(next) => {
        setSection(next);
        setError("");
        setEditingBlog(false);
      }}
      onRefresh={() => void refresh()}
      onLogout={() => void logout()}
    >
      {error && (
        <div className="cb-admin-alert error">
          <AlertCircle size={17} />
          {error}
          <button onClick={() => setError("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {notice && (
        <div className="cb-admin-alert success">
          <CheckCircle2 size={17} />
          {notice}
          <button onClick={() => setNotice("")}>
            <X size={15} />
          </button>
        </div>
      )}

      {section === "overview" && (
        <>
          <div className="cb-admin-welcome">
            <div>
              <span className="cb-admin-kicker">CLEARBOT BUSINESS OVERVIEW</span>
              <h2>Good to see you, {user.name.split(" ")[0]}.</h2>
              <p>Here&apos;s what&apos;s happening across your website and enquiry pipeline.</p>
            </div>
            <button className="cb-admin-secondary" onClick={() => void refresh()}>
              <RefreshCw size={15} /> Refresh data
            </button>
          </div>
          <div className="cb-admin-stat-grid">
            <Stat
              icon={<Users />}
              label="Total enquiries"
              value={dashboard?.totalLeads ?? "—"}
              hint="All channels"
            />
            <Stat
              icon={<Sparkles />}
              label="New today"
              value={dashboard?.newToday ?? "—"}
              hint="Website + manual"
            />
            <Stat
              icon={<BookOpen />}
              label="Published blogs"
              value={dashboard?.publishedBlogs ?? "—"}
              hint={`${dashboard?.drafts ?? 0} drafts`}
            />
            <Stat
              icon={<Activity />}
              label="Open pipeline"
              value={Object.entries(dashboard?.statuses || {})
                .filter(([k]) => !["won", "lost"].includes(k))
                .reduce((a, [, v]) => a + Number(v), 0)}
              hint="Not yet closed"
            />
          </div>
          <div className="cb-admin-grid-two">
            <section className="cb-admin-card">
              <div className="cb-admin-card-heading">
                <div>
                  <h3>Enquiry pipeline</h3>
                  <p>Lead status distribution</p>
                </div>
                <button onClick={() => setSection("leads")} className="cb-admin-text-link">
                  View leads <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="cb-admin-pipeline">
                {statuses.map((s) => (
                  <div key={s} className="cb-admin-pipeline-row">
                    <span>{statusLabels[s]}</span>
                    <div className="cb-admin-bar">
                      <i
                        style={{
                          width: `${dashboard?.totalLeads ? Math.max(2, ((dashboard.statuses?.[s] || 0) / dashboard.totalLeads) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <b>{dashboard?.statuses?.[s] || 0}</b>
                  </div>
                ))}
              </div>
            </section>
            <section className="cb-admin-card">
              <div className="cb-admin-card-heading">
                <div>
                  <h3>Recent enquiries</h3>
                  <p>Latest customer submissions</p>
                </div>
                <button onClick={() => setSection("leads")} className="cb-admin-text-link">
                  Open inbox <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="cb-admin-recent-list">
                {(dashboard?.recentLeads || []).slice(0, 6).map((l: Lead) => (
                  <button
                    key={l.id}
                    onClick={() => {
                      setSection("leads");
                      setSelectedLead(l);
                    }}
                    className="cb-admin-recent-row"
                  >
                    <span className="cb-admin-avatar">
                      {(l.fullName || "?").slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <b>{l.fullName}</b>
                      <small>{l.company || l.email}</small>
                    </span>
                    <em className={`cb-status status-${l.status}`}>
                      {statusLabels[l.status] || l.status}
                    </em>
                  </button>
                ))}
              </div>
            </section>
          </div>
          <div className="cb-admin-card cb-admin-quick-actions">
            <div>
              <h3>Quick actions</h3>
              <p>Common tasks for the Clearbot team</p>
            </div>
            <div className="cb-admin-quick-grid">
              {canLeads && (
                <button
                  onClick={() => {
                    setSection("leads");
                    setManualOpen(true);
                  }}
                >
                  <CirclePlus />
                  Add manual enquiry
                </button>
              )}
              {canContent && (
                <button onClick={createBlog}>
                  <Pencil />
                  Create a blog
                </button>
              )}
              {canContent && (
                <button onClick={() => setSection("seo")}>
                  <Globe />
                  Update page SEO
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {section === "leads" && canLeads && (
        <LeadsSection
          filteredLeads={filteredLeads}
          selectedLead={selectedLead}
          setSelectedLead={setSelectedLead}
          leadSearch={leadSearch}
          setLeadSearch={setLeadSearch}
          leadStatus={leadStatus}
          setLeadStatus={setLeadStatus}
          refreshLeads={() => void refreshLeads()}
          exportCsv={exportCsv}
          openLead={openLead}
          saveLeadPatch={saveLeadPatch}
          followUp={followUp}
          setFollowUp={setFollowUp}
          leadNote={leadNote}
          setLeadNote={setLeadNote}
          userName={user.name}
          manualOpen={manualOpen}
          setManualOpen={setManualOpen}
          manual={manual}
          setManual={setManual}
          addManualLead={(event) => void addManualLead(event)}
          busy={busy}
        />
      )}

      {section === "projects" && canContent && (
        <ProjectsSection
          projects={projects}
          project={project}
          setProject={setProject}
          editingProject={editingProject}
          setEditingProject={setEditingProject}
          busy={busy}
          makeSlug={makeSlug}
          onAdd={() => {
            setProject(emptyProject());
            setEditingProject(true);
          }}
          onSave={(event) => void saveProject(event)}
          onRefresh={() => void refreshProjects()}
          onEdit={(item) => {
            setProject(item);
            setEditingProject(true);
          }}
          onToggle={(item) => void toggleProject(item)}
          onDelete={(item) => void deleteProject(item)}
        />
      )}
      {section === "blogs" && canContent && (
        <>
          {!editingBlog ? (
            <>
              <div className="cb-admin-toolbar">
                <div className="cb-admin-toolbar-copy">
                  <b>Content library</b>
                  <small>Write, edit and publish Clearbot insights.</small>
                </div>
                <button className="cb-admin-primary" onClick={createBlog}>
                  <Plus size={16} /> Create blog
                </button>
              </div>
              <div className="cb-admin-table-card">
                <div className="cb-admin-table-head">
                  <div>
                    <h3>
                      All blog posts <span>{blogs.length}</span>
                    </h3>
                    <p>Published articles and saved drafts</p>
                  </div>
                </div>
                <div className="cb-admin-blog-list">
                  {blogs.map((b) => (
                    <div className="cb-admin-blog-row" key={b.id}>
                      {b.featuredImage ? (
                        <img src={b.featuredImage} alt="" />
                      ) : (
                        <div className="cb-admin-blog-placeholder">
                          <FileText />
                        </div>
                      )}
                      <div className="cb-admin-blog-copy">
                        <b>{b.title}</b>
                        <small>
                          /blog/{b.slug} · {b.category || "Uncategorised"}
                        </small>
                      </div>
                      <span className={`cb-blog-status ${b.status}`}>{b.status}</span>
                      <span className="muted">{dateText(b.updatedAt)}</span>
                      <button className="cb-admin-icon-button" onClick={() => editBlog(b)}>
                        <Pencil size={15} />
                      </button>
                      <button
                        className="cb-admin-icon-button danger"
                        onClick={() => void deleteBlog(b)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  {blogs.length === 0 && (
                    <div className="cb-admin-empty">
                      <BookOpen />
                      <b>No blogs yet</b>
                      <span>Create your first article from the button above.</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="cb-admin-editor-layout">
              <div className="cb-admin-card cb-admin-editor-main">
                <div className="cb-admin-card-heading">
                  <div>
                    <span className="cb-admin-kicker">CONTENT EDITOR</span>
                    <h3>{blog.id ? "Edit blog article" : "Create new blog article"}</h3>
                  </div>
                  <button className="cb-admin-icon-button" onClick={() => setEditingBlog(false)}>
                    <X />
                  </button>
                </div>
                <label className="cb-admin-field">
                  <span>Blog title *</span>
                  <input
                    value={blog.title}
                    onChange={(e) =>
                      setBlog({
                        ...blog,
                        title: e.target.value,
                        slug: blog.id ? blog.slug : makeSlug(e.target.value),
                      })
                    }
                    placeholder="Enter a compelling article title"
                  />
                </label>
                <label className="cb-admin-field">
                  <span>URL slug</span>
                  <div className="cb-admin-slug">
                    <span>/blog/</span>
                    <input
                      value={blog.slug}
                      onChange={(e) => setBlog({ ...blog, slug: makeSlug(e.target.value) })}
                    />
                  </div>
                </label>
                <label className="cb-admin-field">
                  <span>Short description</span>
                  <textarea
                    rows={2}
                    value={blog.excerpt}
                    onChange={(e) => setBlog({ ...blog, excerpt: e.target.value })}
                    placeholder="Summarise the article for the blog listing page."
                  />
                </label>
                <div className="cb-admin-editor-toolbar">
                  <button type="button" onClick={() => document.execCommand("bold")}>
                    <b>B</b>
                  </button>
                  <button type="button" onClick={() => document.execCommand("italic")}>
                    <i>I</i>
                  </button>
                  <button
                    type="button"
                    onClick={() => document.execCommand("formatBlock", false, "h2")}
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => document.execCommand("formatBlock", false, "h3")}
                  >
                    H3
                  </button>
                  <button type="button" onClick={() => document.execCommand("insertUnorderedList")}>
                    <span>â€¢ List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const href = prompt("Enter link URL");
                      if (href) document.execCommand("createLink", false, href);
                    }}
                  >
                    Link
                  </button>
                  <label className="cb-editor-image-button">
                    <ImagePlus size={14} /> Insert image
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void insertEditorImage(e.target.files?.[0])}
                    />
                  </label>
                </div>
                <div
                  ref={editorRef}
                  className="cb-admin-rich-editor"
                  contentEditable
                  suppressContentEditableWarning
                  onInput={(e) =>
                    setBlog((prev) => ({ ...prev, content: e.currentTarget.innerHTML }))
                  }
                  data-placeholder="Start writing your Clearbot article…"
                />
                <div className="cb-admin-editor-help">
                  Use the toolbar to format headings, lists, links and images. Content is sanitised
                  before publishing.
                </div>
              </div>
              <div className="cb-admin-editor-side">
                <section className="cb-admin-card">
                  <h3>Publishing</h3>
                  <label className="cb-admin-field">
                    <span>Status</span>
                    <select
                      value={blog.status}
                      onChange={(e) => setBlog({ ...blog, status: e.target.value })}
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="scheduled">Scheduled</option>
                    </select>
                  </label>
                  <label className="cb-admin-field">
                    <span>Publish date / time</span>
                    <input
                      type="datetime-local"
                      value={
                        blog.publishAt ? new Date(blog.publishAt).toISOString().slice(0, 16) : ""
                      }
                      onChange={(e) =>
                        setBlog({
                          ...blog,
                          publishAt: e.target.value ? new Date(e.target.value).toISOString() : "",
                        })
                      }
                    />
                  </label>
                  <label className="cb-admin-field">
                    <span>Author</span>
                    <input
                      value={blog.author}
                      onChange={(e) => setBlog({ ...blog, author: e.target.value })}
                      placeholder={user.name}
                    />
                  </label>
                  <button
                    className="cb-admin-primary full"
                    disabled={busy}
                    onClick={() => void saveBlog("published")}
                  >
                    <Check size={15} /> Publish article
                  </button>
                  <button
                    className="cb-admin-secondary full"
                    disabled={busy}
                    onClick={() => void saveBlog("draft")}
                  >
                    <Save size={15} /> Save draft
                  </button>
                </section>
                <section className="cb-admin-card">
                  <h3>Featured image</h3>
                  {blog.featuredImage && (
                    <img
                      className="cb-blog-feature-preview"
                      src={blog.featuredImage}
                      alt={blog.imageAlt}
                    />
                  )}
                  <label className="cb-admin-upload">
                    <ImagePlus size={18} />
                    <span>Upload image</span>
                    <small>JPG, PNG, WEBP or GIF · Max 5 MB</small>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void uploadImage(e.target.files?.[0])}
                    />
                  </label>
                  <label className="cb-admin-field">
                    <span>Image URL</span>
                    <input
                      value={blog.featuredImage}
                      onChange={(e) => setBlog({ ...blog, featuredImage: e.target.value })}
                    />
                  </label>
                  <label className="cb-admin-field">
                    <span>Image alt text</span>
                    <input
                      value={blog.imageAlt}
                      onChange={(e) => setBlog({ ...blog, imageAlt: e.target.value })}
                    />
                  </label>
                </section>
                <section className="cb-admin-card">
                  <h3>Category & tags</h3>
                  <label className="cb-admin-field">
                    <span>Category</span>
                    <select
                      value={blog.category}
                      onChange={(e) => setBlog({ ...blog, category: e.target.value })}
                    >
                      <option value="">Select category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <form
                    className="cb-admin-add-category"
                    onSubmit={(event) => void addCategory(event)}
                  >
                    <input
                      value={categoryName}
                      onChange={(e) => setCategoryName(e.target.value)}
                      placeholder="New category"
                    />
                    <button type="submit">
                      <Plus size={15} />
                    </button>
                  </form>
                  <label className="cb-admin-field">
                    <span>Tags (comma separated)</span>
                    <input
                      value={blog.tags.join(", ")}
                      onChange={(e) =>
                        setBlog({
                          ...blog,
                          tags: e.target.value
                            .split(",")
                            .map((v) => v.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </label>
                </section>
                <section className="cb-admin-card">
                  <h3>Blog SEO</h3>
                  <label className="cb-admin-field">
                    <span>SEO title</span>
                    <input
                      value={blog.seo?.title || ""}
                      onChange={(e) =>
                        setBlog({ ...blog, seo: { ...blog.seo, title: e.target.value } })
                      }
                    />
                  </label>
                  <label className="cb-admin-field">
                    <span>Meta description</span>
                    <textarea
                      rows={3}
                      value={blog.seo?.description || ""}
                      onChange={(e) =>
                        setBlog({ ...blog, seo: { ...blog.seo, description: e.target.value } })
                      }
                    />
                  </label>
                  <label className="cb-admin-field">
                    <span>Focus keywords</span>
                    <input
                      value={blog.seo?.keywords || ""}
                      onChange={(e) =>
                        setBlog({ ...blog, seo: { ...blog.seo, keywords: e.target.value } })
                      }
                    />
                  </label>
                </section>
                <button className="cb-admin-secondary full" onClick={() => setEditingBlog(false)}>
                  Cancel editing
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {section === "images" && canContent && (
        <>
          <div className="cb-admin-toolbar cb-site-image-toolbar">
            <div className="cb-admin-toolbar-copy">
              <b>
                Website image library{" "}
                <span>
                  {siteImages.length} image slots · {groupedSiteImages.length} pages
                </span>
              </b>
              <small>
                Homepage slider images are grouped separately. Each card shows the actual uploaded
                dimensions against the recommended size for that image slot.
              </small>
              <small className="cb-site-image-overall-loaded">
                Preview status: {Object.keys(imageDimensions).length} of {siteImages.length} images
                loaded
              </small>
            </div>
            <div className="cb-site-image-toolbar-actions">
              <label className="cb-site-image-search">
                <Search size={15} />
                <input
                  value={siteImageSearch}
                  onChange={(e) => setSiteImageSearch(e.target.value)}
                  placeholder="Search page, image or filename…"
                />
              </label>
              <button className="cb-admin-secondary" onClick={() => void refresh()}>
                <RefreshCw size={15} /> Refresh
              </button>
            </div>
          </div>
          {groupedSiteImages.length === 0 ? (
            <div className="cb-admin-empty cb-site-image-empty">
              <Images />
              <b>No matching images</b>
              <span>Change the search term to see more website images.</span>
            </div>
          ) : (
            groupedSiteImages.map(([page, slots], pageIndex) => {
              const loadedCount = slots.filter((slot) => Boolean(imageDimensions[slot.id])).length;
              const pagePath =
                page === "index.html" || page === "Homepage Hero Slider" ? "/" : `/${page}`;
              return (
                <section className="cb-site-image-page" key={page}>
                  <header className="cb-site-image-page-heading">
                    <div className="cb-site-image-page-title">
                      <span>PAGE {String(pageIndex + 1).padStart(2, "0")}</span>
                      <h2>{imagePageTitle(page)}</h2>
                      <a href={pagePath} target="_blank" rel="noreferrer">
                        {pagePath} <ArrowUpRight size={12} />
                      </a>
                    </div>
                    <div className="cb-site-image-page-stats">
                      <b>{slots.length}</b>
                      <span>Image slots</span>
                      <i>
                        {loadedCount}/{slots.length} loaded
                      </i>
                    </div>
                  </header>
                  {page === "Homepage Hero Slider" && (
                    <div className="cb-site-image-group-note">
                      These five images are used by the homepage hero slider. Replace each slide
                      here to change that specific carousel image. Recommended source size: 1920 ×
                      900 px (wide landscape).
                    </div>
                  )}
                  <div className="cb-site-image-grid">
                    {slots.map((slot, slotIndex) => {
                      const source = imageSource(slot);
                      const fileName = slot.url
                        ? "Admin uploaded replacement"
                        : slot.src.startsWith("data:")
                          ? "Embedded image"
                          : slot.src.split("?")[0]?.split("/").pop() || "Website image";
                      const slide = heroSlideNumber(slot);
                      const requirement = imageRequirement(slot);
                      const actual = imageDimensions[slot.id] || "Loading…";
                      const resolutionStatus = imageResolutionStatus(
                        slot,
                        imageDimensions[slot.id] || "",
                      );
                      const cardTitle = slide
                        ? `Homepage Hero Slider — Slide ${slide}: ${homeHeroSlideNames[slide - 1]}`
                        : slot.alt || fileName;
                      const positionLabel = slide
                        ? `Slide ${slide} of 5 · Homepage carousel image`
                        : `${imagePageTitle(page)} · Image ${slotIndex + 1} of ${slots.length}`;
                      return (
                        <article
                          className={`cb-admin-card cb-site-image-card${slide ? " cb-site-image-hero-card" : ""}`}
                          key={slot.id}
                        >
                          {slot.id.startsWith("products.html::") && slot.videoUrl && (
                            <video
                              className="cb-site-image-video-preview"
                              src={slot.videoUrl}
                              controls
                              playsInline
                              preload="metadata"
                            />
                          )}
                          <div className="cb-site-image-preview">
                            {source ? (
                              <img
                                src={source}
                                alt={slot.alt || fileName}
                                loading="lazy"
                                onLoad={(e) => {
                                  void recordSiteImageMeta(slot, e.currentTarget);
                                }}
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  img.style.display = "none";
                                  const parent = img.parentElement;
                                  if (parent) {
                                    parent.classList.add("is-broken");
                                    if (!parent.querySelector(".cb-site-image-dummy")) {
                                      const fallback = document.createElement("div");
                                      fallback.className = "cb-site-image-dummy";
                                      fallback.innerHTML =
                                        "<b>Preview unavailable</b><small>Upload a replacement image</small>";
                                      parent.appendChild(fallback);
                                    }
                                  }
                                }}
                              />
                            ) : (
                              <div className="cb-site-image-dummy">
                                <ImagePlus />
                                <b>Image placeholder</b>
                                <small>Upload image to fill this slot</small>
                              </div>
                            )}
                          </div>
                          <div className="cb-site-image-info">
                            <b>{cardTitle}</b>
                            <small className="cb-site-image-position">{positionLabel}</small>
                            <div className="cb-site-image-meta cb-site-image-meta-detailed">
                              <span>
                                <strong>Current uploaded</strong>
                                {actual}
                              </span>
                              <span>
                                <strong>Recommended</strong>
                                {requirement.size}
                                <small>{requirement.detail}</small>
                              </span>
                              <span>
                                <strong>File size</strong>
                                {imageFileSizes[slot.id] || "Checking…"}
                              </span>
                              <span>
                                <strong>Format</strong>
                                {imageFormat(source)}
                              </span>
                            </div>
                            <small
                              className={`cb-site-image-resolution ${resolutionStatus === "Meets recommendation" ? "good" : resolutionStatus === "Below recommendation" ? "warn" : ""}`}
                            >
                              {resolutionStatus}
                            </small>
                            <small className="cb-site-image-source" title={slot.src}>
                              {fileName}
                            </small>
                          </div>
                          <div className="cb-site-image-actions">
                            <label className="cb-admin-primary compact">
                              <ImagePlus size={14} /> Upload replacement
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                hidden
                                onChange={(e) => void uploadSiteImage(slot, e.target.files?.[0])}
                              />
                            </label>
                            {slot.url && (
                              <button
                                className="cb-admin-secondary compact"
                                disabled={busy}
                                onClick={() => void resetSiteImage(slot)}
                              >
                                Restore original
                              </button>
                            )}
                            {slot.id.startsWith("products.html::") && (
                              <>
                                <label className="cb-admin-primary compact">
                                  Upload / Replace Video
                                  <input
                                    type="file"
                                    accept="video/mp4,video/webm,video/quicktime"
                                    hidden
                                    onChange={(e) =>
                                      void uploadSiteVideo(slot, e.target.files?.[0])
                                    }
                                  />
                                </label>
                                {slot.videoUrl && (
                                  <button
                                    className="cb-admin-secondary compact"
                                    disabled={busy}
                                    onClick={() => void resetSiteVideo(slot)}
                                  >
                                    Remove Video
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </>
      )}

      {section === "partners" && canContent && (
        <>
          <div className="cb-admin-toolbar">
            <div className="cb-admin-toolbar-copy">
              <b>
                Clients & Project Partners <span>{partners.length} managed logos</span>
              </b>
              <small>
                Manage homepage partner logos, display order and scheduled visibility. Existing
                homepage logos remain as fallback when no managed logos are live.
              </small>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                className="cb-admin-secondary compact"
                disabled={busy}
                onClick={() => void importOriginalPartners()}
              >
                <ArrowDownToLine size={15} /> Import original logos
              </button>
              <button
                className="cb-admin-primary"
                onClick={() => {
                  setPartner(emptyPartner());
                  setEditingPartner(true);
                }}
              >
                <Plus size={16} /> Add partner
              </button>
            </div>
          </div>
          {editingPartner && (
            <form
              className="cb-admin-card"
              onSubmit={(event) => void savePartner(event)}
              style={{ display: "grid", gap: 14, marginBottom: 20 }}
            >
              <div className="cb-admin-card-heading">
                <div>
                  <h3>{partner.id ? "Edit client / partner" : "Add client / partner"}</h3>
                  <p>Upload a logo and set when it should appear on the homepage.</p>
                </div>
                <button
                  type="button"
                  className="cb-admin-icon-button"
                  onClick={() => setEditingPartner(false)}
                >
                  <X />
                </button>
              </div>
              <div className="cb-admin-form-grid">
                <label className="cb-admin-field">
                  <span>Partner / client name *</span>
                  <input
                    required
                    value={partner.name}
                    onChange={(e) => setPartner({ ...partner, name: e.target.value })}
                    placeholder="Organisation name"
                  />
                </label>
                <label className="cb-admin-field">
                  <span>Alt text</span>
                  <input
                    value={partner.alt}
                    onChange={(e) => setPartner({ ...partner, alt: e.target.value })}
                    placeholder="Accessible logo description"
                  />
                </label>
                <label className="cb-admin-field">
                  <span>Display priority (lower number first)</span>
                  <input
                    type="number"
                    value={partner.priority}
                    onChange={(e) => setPartner({ ...partner, priority: Number(e.target.value) })}
                  />
                </label>
                <label className="cb-admin-field">
                  <span>Publication status</span>
                  <select
                    value={partner.active ? "active" : "inactive"}
                    onChange={(e) =>
                      setPartner({ ...partner, active: e.target.value === "active" })
                    }
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="cb-admin-field">
                  <span>Publish from (optional)</span>
                  <input
                    type="datetime-local"
                    value={
                      partner.publishAt
                        ? new Date(partner.publishAt).toISOString().slice(0, 16)
                        : ""
                    }
                    onChange={(e) =>
                      setPartner({
                        ...partner,
                        publishAt: e.target.value ? new Date(e.target.value).toISOString() : "",
                      })
                    }
                  />
                </label>
                <label className="cb-admin-field">
                  <span>Auto-hide at (optional)</span>
                  <input
                    type="datetime-local"
                    value={
                      partner.unpublishAt
                        ? new Date(partner.unpublishAt).toISOString().slice(0, 16)
                        : ""
                    }
                    onChange={(e) =>
                      setPartner({
                        ...partner,
                        unpublishAt: e.target.value ? new Date(e.target.value).toISOString() : "",
                      })
                    }
                  />
                </label>
              </div>
              <div
                className="cb-admin-card"
                style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}
              >
                {partner.image ? (
                  <img
                    src={partner.image}
                    alt={partner.alt || partner.name}
                    style={{
                      width: 180,
                      height: 90,
                      objectFit: "contain",
                      background: "#f7f8fa",
                      borderRadius: 8,
                      padding: 8,
                    }}
                  />
                ) : (
                  <div className="cb-admin-empty" style={{ minWidth: 180, padding: 18 }}>
                    <ImagePlus />
                    <span>No logo uploaded</span>
                  </div>
                )}
                <div style={{ display: "grid", gap: 8 }}>
                  <label className="cb-admin-primary compact">
                    <ImagePlus size={14} /> {partner.image ? "Replace logo" : "Upload logo"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                      hidden
                      onChange={(e) => void uploadPartnerLogo(e.target.files?.[0])}
                    />
                  </label>
                  <small>JPG, PNG, WEBP, GIF or SVG · Max 5 MB</small>
                  {partner.image && (
                    <button
                      type="button"
                      className="cb-admin-text-link"
                      onClick={() => setPartner({ ...partner, image: "" })}
                    >
                      Remove selected logo
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  className="cb-admin-primary"
                  type="submit"
                  disabled={busy || !partner.image}
                >
                  <Save size={15} /> Save partner
                </button>
                <button
                  className="cb-admin-secondary"
                  type="button"
                  onClick={() => setEditingPartner(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          <div className="cb-admin-table-card">
            <div className="cb-admin-table-head">
              <div>
                <h3>
                  Managed clients & partners <span>{partners.length}</span>
                </h3>
                <p>
                  Lower priority numbers appear first. Scheduled logos are published automatically
                  by the homepage API.
                </p>
              </div>
              <button className="cb-admin-icon-button" onClick={() => void refreshPartners()}>
                <RefreshCw size={16} />
              </button>
            </div>
            <div className="cb-admin-table-wrap">
              <table className="cb-admin-table">
                <thead>
                  <tr>
                    <th>LOGO / NAME</th>
                    <th>PRIORITY</th>
                    <th>SCHEDULE</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {[...partners]
                    .sort((a, b) => Number(a.priority) - Number(b.priority))
                    .map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.alt || item.name}
                                style={{ width: 76, height: 44, objectFit: "contain" }}
                              />
                            ) : null}
                            <span>
                              <b>{item.name}</b>
                              <small>{item.alt || "No alt text"}</small>
                            </span>
                          </div>
                        </td>
                        <td>{item.priority}</td>
                        <td>
                          <small>
                            From:{" "}
                            {item.publishAt
                              ? new Date(item.publishAt).toLocaleString()
                              : "Immediately"}
                          </small>
                          <small>
                            Hide:{" "}
                            {item.unpublishAt
                              ? new Date(item.unpublishAt).toLocaleString()
                              : "No end date"}
                          </small>
                        </td>
                        <td>
                          <span className={`cb-blog-status ${item.active ? "published" : "draft"}`}>
                            {item.active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <button className="cb-admin-text-link" onClick={() => editPartner(item)}>
                            Edit
                          </button>{" "}
                          <button
                            className="cb-admin-text-link"
                            onClick={() => void togglePartner(item)}
                          >
                            {item.active ? "Deactivate" : "Activate"}
                          </button>{" "}
                          <button
                            className="cb-admin-text-link"
                            onClick={() => void deletePartner(item)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {partners.length === 0 && (
                <div className="cb-admin-empty">
                  <Images />
                  <b>No managed partners yet</b>
                  <span>Add a logo to manage homepage client and project partners.</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
      {section === "seo" && canContent && (
        <SeoSection
          seoPath={seoPath}
          setSeoPath={setSeoPath}
          seoForm={seoForm}
          setSeoForm={setSeoForm}
          busy={busy}
          onSubmit={(event) => void saveSeo(event)}
        />
      )}

      {section === "users" && isSuper && (
        <>
          <div className="cb-admin-toolbar">
            <div className="cb-admin-toolbar-copy">
              <b>Team access</b>
              <small>Manage Super Admin, Sales and Marketing accounts.</small>
            </div>
            <button className="cb-admin-primary" onClick={() => setNewUserOpen(true)}>
              <Plus size={16} /> Add team user
            </button>
          </div>
          <div className="cb-admin-table-card">
            <div className="cb-admin-table-head">
              <div>
                <h3>
                  Admin users <span>{users.length}</span>
                </h3>
                <p>Only active users can sign in.</p>
              </div>
            </div>
            <div className="cb-admin-user-list">
              {users.map((u) => (
                <div className="cb-admin-user-row" key={u.id}>
                  <span className="cb-admin-avatar">{u.name.slice(0, 1)}</span>
                  <div>
                    <b>{u.name}</b>
                    <small>{u.email}</small>
                  </div>
                  <span className="cb-role-pill">{u.role.replace("_", " ")}</span>
                  <span className={u.active ? "cb-user-active" : "cb-user-disabled"}>
                    {u.active ? "Active" : "Disabled"}
                  </span>
                  <button
                    className="cb-admin-secondary compact"
                    disabled={u.id === user.id}
                    onClick={() => void toggleUser(u)}
                  >
                    {u.active ? "Disable" : "Enable"}
                  </button>
                </div>
              ))}
            </div>
          </div>
          {newUserOpen && (
            <Modal
              title="Create team account"
              subtitle="Give the team member the correct access level."
              onClose={() => setNewUserOpen(false)}
            >
              <form className="cb-admin-modal-form" onSubmit={(event) => void addUser(event)}>
                <div className="cb-admin-form-grid">
                  <Field label="Full name">
                    <input
                      required
                      value={newUser.name}
                      onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Email">
                    <input
                      type="email"
                      required
                      value={newUser.email}
                      onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    />
                  </Field>
                  <Field label="Temporary password (12+ characters)">
                    <input
                      type="password"
                      minLength={12}
                      required
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    />
                  </Field>
                  <Field label="Role">
                    <select
                      value={newUser.role}
                      onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                    >
                      <option value="sales">Sales</option>
                      <option value="marketing">Marketing</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </Field>
                </div>
                <div className="cb-admin-modal-actions">
                  <button
                    className="cb-admin-secondary"
                    type="button"
                    onClick={() => setNewUserOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="cb-admin-primary" disabled={busy}>
                    <Plus size={15} /> Create account
                  </button>
                </div>
              </form>
            </Modal>
          )}
        </>
      )}

      {section === "settings" && <SettingsSection settings={settings} />}
    </AdminShell>
  );
}
