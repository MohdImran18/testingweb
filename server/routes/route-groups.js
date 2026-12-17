"use strict";

/**
 * Canonical route-domain inventory for the API migration.
 * The current API handler remains backward-compatible; route handlers can be
 * moved one domain at a time without changing public URL contracts.
 */
const ROUTE_GROUPS = Object.freeze([
  { name: "health", match: (pathname) => pathname === "/api/health" },
  { name: "enquiries", match: (pathname) => pathname === "/api/enquiries" },
  { name: "auth", match: (pathname) => pathname.startsWith("/api/admin/auth/") },
  {
    name: "site-images",
    match: (pathname) =>
      pathname === "/api/admin/site-images" || pathname === "/api/public/site-images",
  },
  { name: "public-content", match: (pathname) => pathname.startsWith("/api/public/") },
  {
    name: "uploads",
    match: (pathname) => pathname.startsWith("/api/uploads/") || pathname === "/api/admin/uploads",
  },
  {
    name: "client-partners",
    match: (pathname) => pathname.startsWith("/api/admin/client-partners"),
  },
  {
    name: "leads",
    match: (pathname) =>
      pathname === "/api/admin/leads" || pathname.startsWith("/api/admin/leads/"),
  },
  {
    name: "projects",
    match: (pathname) =>
      pathname === "/api/admin/projects" || pathname.startsWith("/api/admin/projects/"),
  },
  {
    name: "blogs",
    match: (pathname) =>
      pathname === "/api/admin/blogs" ||
      pathname.startsWith("/api/admin/blogs/") ||
      pathname.startsWith("/api/admin/categories"),
  },
  {
    name: "seo",
    match: (pathname) => pathname === "/api/admin/seo" || pathname === "/api/public/seo",
  },
  {
    name: "users",
    match: (pathname) =>
      pathname === "/api/admin/users" || pathname.startsWith("/api/admin/users/"),
  },
  { name: "admin-system", match: (pathname) => pathname.startsWith("/api/admin/") },
]);

function resolveApiRouteGroup(pathname) {
  if (typeof pathname !== "string" || !pathname.startsWith("/api/")) return null;
  return ROUTE_GROUPS.find((group) => group.match(pathname))?.name || "unmatched";
}

module.exports = { ROUTE_GROUPS, resolveApiRouteGroup };
