import type { FormEventHandler } from "react";
import { AlertCircle, Globe, Save } from "lucide-react";
import { CheckRow } from "../AdminPrimitives";
import { seoPageOptions } from "../../features/seo/types";

export type SeoFormValues = {
  title: string;
  description: string;
  keywords: string;
  canonical: string;
  robots: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
};

const DEFAULT_SEO_FORM: SeoFormValues = {
  title: "",
  description: "",
  keywords: "",
  canonical: "",
  robots: "index,follow",
  ogTitle: "",
  ogDescription: "",
  ogImage: "",
};

export function SeoSection({
  seoPath,
  setSeoPath,
  seoForm,
  setSeoForm,
  busy,
  onSubmit,
}: {
  seoPath: string;
  setSeoPath: (path: string) => void;
  seoForm: SeoFormValues;
  setSeoForm: (form: SeoFormValues) => void;
  busy: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
}) {
  const update = (patch: Partial<SeoFormValues>) => setSeoForm({ ...seoForm, ...patch });

  return (
    <div className="cb-admin-seo-layout">
      <section className="cb-admin-card">
        <div className="cb-admin-card-heading">
          <div>
            <h3>Page SEO settings</h3>
            <p>Choose a page and manage its search and social metadata.</p>
          </div>
          <Globe />
        </div>
        <form onSubmit={onSubmit} className="cb-admin-form-stack">
          <label className="cb-admin-field">
            <span>Website page</span>
            <select value={seoPath} onChange={(event) => setSeoPath(event.target.value)}>
              {seoPageOptions.map((path) => (
                <option key={path} value={path}>
                  {path === "/" ? "Homepage" : path}
                </option>
              ))}
            </select>
          </label>
          <label className="cb-admin-field">
            <span>
              SEO title <small>{seoForm.title.length}/60</small>
            </span>
            <input
              maxLength={220}
              value={seoForm.title}
              onChange={(event) => update({ title: event.target.value })}
              placeholder="Page title for Google"
            />
          </label>
          <label className="cb-admin-field">
            <span>
              Meta description <small>{seoForm.description.length}/160</small>
            </span>
            <textarea
              rows={3}
              maxLength={500}
              value={seoForm.description}
              onChange={(event) => update({ description: event.target.value })}
              placeholder="Describe this page for search results."
            />
          </label>
          <label className="cb-admin-field">
            <span>Focus &amp; secondary keywords</span>
            <input
              value={seoForm.keywords}
              onChange={(event) => update({ keywords: event.target.value })}
              placeholder="waterway cleanup, aquatic weed harvester"
            />
          </label>
          <label className="cb-admin-field">
            <span>Canonical URL</span>
            <input
              value={seoForm.canonical}
              onChange={(event) => update({ canonical: event.target.value })}
              placeholder="https://www.clearbot.org/page"
            />
          </label>
          <label className="cb-admin-field">
            <span>Search indexing</span>
            <select
              value={seoForm.robots}
              onChange={(event) => update({ robots: event.target.value })}
            >
              <option value="index,follow">Index and follow</option>
              <option value="noindex,follow">No index, follow links</option>
              <option value="noindex,nofollow">No index, no follow</option>
            </select>
          </label>
          <div className="cb-admin-section-divider">SOCIAL SHARING / OPEN GRAPH</div>
          <label className="cb-admin-field">
            <span>Social title</span>
            <input
              value={seoForm.ogTitle}
              onChange={(event) => update({ ogTitle: event.target.value })}
            />
          </label>
          <label className="cb-admin-field">
            <span>Social description</span>
            <textarea
              rows={2}
              value={seoForm.ogDescription}
              onChange={(event) => update({ ogDescription: event.target.value })}
            />
          </label>
          <label className="cb-admin-field">
            <span>Social image URL</span>
            <input
              value={seoForm.ogImage}
              onChange={(event) => update({ ogImage: event.target.value })}
            />
          </label>
          <button className="cb-admin-primary" disabled={busy}>
            <Save size={15} /> Save SEO settings
          </button>
        </form>
      </section>
      <section className="cb-admin-card cb-admin-seo-preview">
        <span className="cb-admin-kicker">SEARCH PREVIEW</span>
        <div className="cb-seo-google">
          <small>clearbot.org › {seoPath.replace(/^\//, "")}</small>
          <h3>{seoForm.title || "Clearbot | Cleaner Waterways"}</h3>
          <p>
            {seoForm.description || "Your page description will appear here in search results."}
          </p>
        </div>
        <div className="cb-admin-seo-checks">
          <h3>SEO checklist</h3>
          <CheckRow
            ok={seoForm.title.length >= 30 && seoForm.title.length <= 60}
            label="Title is between 30–60 characters"
          />
          <CheckRow
            ok={seoForm.description.length >= 70 && seoForm.description.length <= 160}
            label="Description is between 70–160 characters"
          />
          <CheckRow ok={Boolean(seoForm.keywords.trim())} label="Focus keywords added" />
          <CheckRow ok={Boolean(seoForm.canonical.trim())} label="Canonical URL configured" />
          <CheckRow ok={Boolean(seoForm.ogImage.trim())} label="Social sharing image configured" />
        </div>
        <div className="cb-admin-seo-note">
          <AlertCircle size={16} /> SEO checks are guidance, not a ranking guarantee. Search engines
          may choose different snippets.
        </div>
      </section>
    </div>
  );
}

export function createDefaultSeoForm(fields?: Partial<SeoFormValues>): SeoFormValues {
  return { ...DEFAULT_SEO_FORM, ...fields };
}

export function hasRecommendedSeoLength(
  form: Pick<SeoFormValues, "title" | "description">,
): boolean {
  return (
    form.title.length >= 30 &&
    form.title.length <= 60 &&
    form.description.length >= 70 &&
    form.description.length <= 160
  );
}
