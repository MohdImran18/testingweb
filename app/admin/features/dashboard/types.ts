import type { Lead } from "../leads/types";

/** `GET /api/admin/dashboard` snapshot rendered by the Admin overview. */
export type DashboardSnapshot = {
  totalLeads: number;
  newToday: number;
  statuses: Record<string, number>;
  totalBlogs: number;
  publishedBlogs: number;
  drafts: number;
  recentLeads: Lead[];
};

/** `GET /api/admin/settings` snapshot rendered by the Admin settings section. */
export type AdminSettingsSnapshot = {
  notifyTo: string;
  emailConfigured: boolean;
  database: string;
  roles: string[];
};
