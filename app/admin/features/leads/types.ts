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
