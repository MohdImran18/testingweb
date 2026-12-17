export type Lead = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  company?: string;
  country?: string;
  region?: string;
  useCase?: string;
  projectDetails?: string;
  comments?: string;
  source?: string;
  sourcePage?: string;
  formType?: string;
  status: string;
  assignedTo?: string;
  followUpAt?: string;
  createdAt: string;
  emailNotification?: string;
  notes?: { id: string; text: string; createdAt: string; by?: string }[];
};
/**
 * Accepted body for `PATCH /api/admin/leads/:id`.
 * Mirrors the `allowed` fields in `normalizeLeadUpdate()` in `server.js`,
 * plus the optional follow-up note appended by the API.
 */
export type LeadPatch = {
  fullName?: string;
  email?: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  country?: string;
  region?: string;
  industry?: string;
  useCase?: string;
  status?: string;
  assignedTo?: string;
  followUpAt?: string;
  source?: string;
  projectDetails?: string;
  note?: string;
  noteBy?: string;
};

export const leadStatuses = [
  "new",
  "contacted",
  "qualified",
  "proposal_sent",
  "negotiation",
  "won",
  "lost",
] as const;
export const leadStatusLabels: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal_sent: "Proposal sent",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
export const emptyManualLead = {
  fullName: "",
  email: "",
  phone: "",
  company: "",
  country: "",
  region: "",
  useCase: "",
  source: "manual",
};
