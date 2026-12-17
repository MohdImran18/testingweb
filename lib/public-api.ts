/**
 * Public (`/api/public/*` and `/api/enquiries`) API payload contracts.
 *
 * These describe what the Node API process actually returns to the website.
 * They intentionally differ from the admin contracts in `app/admin/features/*`:
 * public responses omit private fields (blog `content`, lead notes, media
 * records) and only expose published records.
 */

export type PublicSeoFields = {
  title?: string;
  description?: string;
  keywords?: string;
  canonical?: string;
  robots?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
};

/** `/api/public/blogs` item: published articles without their HTML body. */
export type PublicBlogSummary = {
  id?: string;
  slug: string;
  title?: string;
  excerpt?: string;
  category?: string;
  author?: string;
  featuredImage?: string;
  imageAlt?: string;
  status?: string;
  publishAt?: string;
  updatedAt?: string;
};

/** `/api/public/blog/:slug` response: a published article including its HTML body. */
export type PublicBlogDetail = PublicBlogSummary & {
  content?: string;
  seo?: PublicSeoFields;
};

/** `/api/public/site-images` item: only the admin override is public. */
export type PublicSiteImage = {
  id: string;
  url?: string;
  videoUrl?: string;
};

/** `/api/public/client-partners` item. */
export type PublicClientPartner = {
  id?: string;
  name?: string;
  image?: string;
  alt?: string;
  priority?: number;
};

/** Successful `/api/enquiries` response. */
export type PublicEnquiryResult = {
  enquiryId?: string;
  error?: string;
};
