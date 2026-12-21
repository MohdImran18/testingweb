import routeInventory from "./urls.json";

export type LegacyRouteExpectation = "page" | "redirect";

export interface LegacyUrlEntry {
  sourceFile: string;
  /** Clean public URL that maps to the legacy HTML document. */
  path: string;
  /** Historical .html URL retained as a permanent redirect alias. */
  htmlAlias: string;
  htmlAliasDestination: string;
  /** The /news route intentionally redirects to /blog. */
  expected: LegacyRouteExpectation;
  redirectTo?: string;
}

/** Checked-in baseline inventory used by the browser regression suite. */
export const legacyUrlInventory = routeInventory as unknown as readonly LegacyUrlEntry[];
export const legacyPublicPaths = legacyUrlInventory.map((entry) => entry.path);
export const legacyHtmlAliases = legacyUrlInventory.map((entry) => entry.htmlAlias);
