import type { PublicSeoFields } from "./public-api";

/** Read the `{ seo: {...} }` block from a `GET /api/public/seo` payload. */
export declare function readSeoFields(payload: unknown): PublicSeoFields;
