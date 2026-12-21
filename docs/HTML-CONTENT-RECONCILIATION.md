# Work Package #9 — Content-Level HTML Reconciliation

Audit date: 2026-12-21  
Branch: `chore/clearbot-modernization-backlog`  
Audited commit before this report: `bc8eaf5f480d339ef8b10d28e8cfa95c03b360a3`

## Executive result

All 36 root-level HTML files were paired with their corresponding `public/original/` files and inspected at the content/structure level. The pairs are not simple duplicate copies. They represent at least two different page generations and contain materially different navigation, sections, content volume, enquiry forms, and media.

**Decision: do not bulk-copy root HTML over `public/original/`, and do not delete the root HTML files yet.** The live catch-all renderer reads from `public/original/`; the root files are not the current catch-all page source. They are useful as a source archive for selective migration.

## Findings by page family

| Family | Files | Verified differences | Safe decision |
|---|---:|---|---|
| Core marketing pages | about, contact, deployment-models, index, blog, projects, services (7) | Root pages generally contain a richer product-dropdown navigation and more descriptive body content. The live public homepage includes an intro-video section and media-features section absent from root homepage; root homepage has a different hero headline and product-oriented carousel. Root projects listing has more text/images than the public version. | Preserve both. Reconcile section-by-section; do not overwrite the live public versions. |
| Product detail pages | alligator, class-1, class-2, class-3 (4) | Root versions contain more body text; class-1 has additional capabilities content not found in the public counterpart. Root navigation links directly to product detail pages; public pages use a simplified Products/Blog/Contact navigation. | Root versions are content references; manually port verified missing content only after visual and URL checks. |
| Project case studies | 9 | Public versions include an additional project-video section and an enquiry section/form. Root versions omit the form; the public form asks for name, business email, phone and optional comments. Root versions have slightly shorter extracted text (roughly 8 characters less) in sampled project pages. | Keep public enquiry functionality. Never replace these pages with root copies. Review whether each form is wired to the intended API before any redesign. |
| Blog articles | 11 | Titles and H1s match in inspected pairs. Older article pairs have a more substantial root copy; newer short-form article pairs are almost identical apart from minor whitespace/text-length differences. Navigation differs on older article templates. | Treat older root articles as possible richer content sources; preserve current public article URL and metadata. |
| News alias | 1 | `news.html` is an 80-character redirect/alias in both copies, with matching title/canonical target. | Keep alias until redirect and sitemap behavior are confirmed. |
| Service detail pages | 4 | Root copies have additional descriptive copy/meta description on all four sampled service pages; public versions are shorter. Navigation differs. | Selectively reconcile copy and metadata; do not replace full pages. |

## Representative structural evidence

### Homepage
- Root `index.html`: hero carousel, global intro, projects, products, services and trust sections; no intro-video or media-features sections.
- `public/original/index.html`: includes `cb-intro-video` and `cb-media-features` sections; its hero headline differs from the root copy.
- Both have the same page title, but the visible hero messaging and section composition are materially different.
- Root page navigation exposes individual product pages through a dropdown; public page has a simplified top-level Products, Blog & News and Contact navigation.

### Project case studies
- Public project pages include `cb-project-video` and `cb-project-enquiry` sections and a form with required name/email/phone fields plus optional comments.
- Root project pages inspected contain neither the project video nor enquiry form.
- This is a functional difference, not cosmetic duplication.

### Product pages
- Root `class-1.html` includes a capabilities section that is absent from `public/original/class-1.html`.
- Extracted body text length: root 7,121 characters vs public 4,933 characters for this page. The difference is not proof that every additional paragraph should be restored; copy and layout need editorial review.

## Metadata and SEO notes

- Many older root HTML pages do not have a meta description or canonical tag. Some newer short-form article pages have matching descriptions and canonical URLs in both copies.
- Several service root pages have a meta description that is missing from the public counterpart.
- Metadata must be checked in the actual served response after the catch-all renderer applies metadata/HTML handling. Do not assume root metadata is automatically used.
- Maintain the canonical host and existing public URL paths. Check duplicate content, sitemap membership, redirects and structured data before cutover.

## Recommended safe reconciliation process

1. Freeze the 36 root files as a read-only reference until each page has an explicit disposition.
2. For each page, compare title, meta description, canonical, H1/H2 structure, body copy, images, video embeds, CTA, form, internal links and structured data.
3. Classify each difference as: `KEEP_PUBLIC`, `PORT_ROOT_CONTENT`, `KEEP_BOTH`, or `REMOVE_AFTER_REFERENCE_SCAN`.
4. Port only editorially approved sections into the live `public/original/` page; do not wholesale replace.
5. Run the URL inventory, desktop/mobile visual checks, enquiry form submission test, SEO metadata checks and internal-link crawler from work package #12.
6. Once every root file has a disposition and the app no longer references the root copies, remove the root HTML archive in a separate cleanup PR.

## Current status

- [x] Pair all 36 root HTML files with their public originals.
- [x] Compare page titles, H1s, descriptions, canonical tags, image/form counts, internal links and extracted text length.
- [x] Inspect representative homepage, project detail and product detail section structures.
- [x] Identify the project-enquiry form as a live-only functional difference that must be preserved.
- [ ] Produce editorial line-by-line diffs and approved content-port decisions for every page.
- [ ] Establish automated URL/SEO/visual/form regression coverage.
- [ ] Remove root HTML only after reference scans and migration sign-off.

No runtime HTML, route, asset, API, database, or production resource was modified during this audit.
