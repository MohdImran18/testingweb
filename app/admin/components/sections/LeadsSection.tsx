"use client";

import type { FormEvent, Dispatch, SetStateAction } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import { Detail, Field, Modal } from "../AdminPrimitives";
import type { Lead, LeadPatch } from "../../features/leads/types";
import {
  leadStatuses as statuses,
  leadStatusLabels as statusLabels,
} from "../../features/leads/types";
import { dateText } from "../../lib/formatters";

type ManualLead = {
  fullName: string;
  email: string;
  phone: string;
  company: string;
  country: string;
  region: string;
  useCase: string;
  source: string;
};

type Props = {
  filteredLeads: Lead[];
  selectedLead: Lead | null;
  setSelectedLead: (lead: Lead | null) => void;
  leadSearch: string;
  setLeadSearch: (value: string) => void;
  leadStatus: string;
  setLeadStatus: (value: string) => void;
  refreshLeads: () => void;
  exportCsv: () => void;
  openLead: (lead: Lead) => void;
  saveLeadPatch: (id: string, patch: LeadPatch) => Promise<void>;
  followUp: string;
  setFollowUp: (value: string) => void;
  leadNote: string;
  setLeadNote: (value: string) => void;
  userName: string;
  manualOpen: boolean;
  setManualOpen: (value: boolean) => void;
  manual: ManualLead;
  setManual: Dispatch<SetStateAction<ManualLead>>;
  addManualLead: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
};

export function LeadsSection(props: Props) {
  const {
    filteredLeads,
    selectedLead,
    setSelectedLead,
    leadSearch,
    setLeadSearch,
    leadStatus,
    setLeadStatus,
    refreshLeads,
    exportCsv,
    openLead,
    saveLeadPatch,
    followUp,
    setFollowUp,
    leadNote,
    setLeadNote,
    userName,
    manualOpen,
    setManualOpen,
    manual,
    setManual,
    addManualLead,
    busy,
  } = props;
  return (
    <>
      <div className="cb-admin-toolbar">
        <div className="cb-admin-search">
          <Search size={16} />
          <input
            value={leadSearch}
            onChange={(e) => setLeadSearch(e.target.value)}
            placeholder="Search name, email, company or country…"
          />
        </div>
        <select
          className="cb-admin-select"
          value={leadStatus}
          onChange={(e) => setLeadStatus(e.target.value)}
        >
          <option value="all">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {statusLabels[s]}
            </option>
          ))}
        </select>
        <button className="cb-admin-secondary" onClick={exportCsv}>
          <ArrowDownToLine size={15} /> Export CSV
        </button>
        <button className="cb-admin-primary" onClick={() => setManualOpen(true)}>
          <Plus size={16} /> Add enquiry
        </button>
      </div>
      <div className="cb-admin-table-card">
        <div className="cb-admin-table-head">
          <div>
            <h3>
              All enquiries <span>{filteredLeads.length}</span>
            </h3>
            <p>Website submissions and manually added leads</p>
          </div>
          <button className="cb-admin-icon-button" onClick={refreshLeads}>
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="cb-admin-table-wrap">
          <table className="cb-admin-table">
            <thead>
              <tr>
                <th>CONTACT</th>
                <th>COMPANY / COUNTRY</th>
                <th>SOURCE</th>
                <th>DATE</th>
                <th>STATUS</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((l) => (
                <tr
                  key={l.id}
                  onClick={() => openLead(l)}
                  className={selectedLead?.id === l.id ? "selected" : ""}
                >
                  <td>
                    <b>{l.fullName}</b>
                    <small>
                      {l.email} · {l.phone}
                    </small>
                  </td>
                  <td>
                    {l.company || "—"}
                    <small>{[l.region, l.country].filter(Boolean).join(", ")}</small>
                  </td>
                  <td>
                    <span className="cb-source-pill">{l.source || "website"}</span>
                    <small>{l.formType || ""}</small>
                  </td>
                  <td>{dateText(l.createdAt)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <select
                      className={`cb-status-select status-${l.status}`}
                      value={l.status}
                      onChange={(e) => void saveLeadPatch(l.id, { status: e.target.value })}
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {statusLabels[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button className="cb-admin-icon-button small" onClick={() => openLead(l)}>
                      <ArrowUpRight size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredLeads.length === 0 && (
            <div className="cb-admin-empty">
              <Users size={25} />
              <b>No enquiries found</b>
              <span>New website and manual leads will appear here.</span>
            </div>
          )}
        </div>
      </div>
      {selectedLead && (
        <div className="cb-admin-drawer-backdrop" onClick={() => setSelectedLead(null)}>
          <aside className="cb-admin-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="cb-admin-drawer-head">
              <div>
                <span className="cb-admin-kicker">ENQUIRY DETAILS</span>
                <h2>{selectedLead.fullName}</h2>
                <small>Ref: {selectedLead.id.slice(0, 8).toUpperCase()}</small>
              </div>
              <button className="cb-admin-icon-button" onClick={() => setSelectedLead(null)}>
                <X />
              </button>
            </div>
            <div className="cb-admin-detail-grid">
              <Detail label="Email" value={selectedLead.email} />
              <Detail label="Phone" value={selectedLead.phone} />
              <Detail label="Company" value={selectedLead.company} />
              <Detail
                label="Location"
                value={[selectedLead.region, selectedLead.country].filter(Boolean).join(", ")}
              />
              <Detail label="Source" value={selectedLead.source || "website"} />
              <Detail label="Submitted" value={dateText(selectedLead.createdAt)} />
            </div>
            <div className="cb-admin-detail-section">
              <b>Enquiry / requirement</b>
              <p>{selectedLead.useCase || selectedLead.projectDetails || "No message supplied."}</p>
            </div>
            <div className="cb-admin-detail-section">
              <b>Comments / suggestions</b>
              <p style={{ whiteSpace: "pre-wrap" }}>
                {selectedLead.comments || "No additional comments or suggestions provided."}
              </p>
            </div>
            <label className="cb-admin-field">
              <span>Lead status</span>
              <select
                value={selectedLead.status}
                onChange={(e) => void saveLeadPatch(selectedLead.id, { status: e.target.value })}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {statusLabels[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="cb-admin-field">
              <span>Follow-up date</span>
              <input
                type="date"
                value={followUp ? followUp.slice(0, 10) : ""}
                onChange={(e) => setFollowUp(e.target.value)}
              />
            </label>
            <label className="cb-admin-field">
              <span>Assign to (email or name)</span>
              <input
                defaultValue={selectedLead.assignedTo || ""}
                id="cb-assignee"
                placeholder="Team member"
              />
            </label>
            <button
              className="cb-admin-primary full"
              onClick={() =>
                void saveLeadPatch(selectedLead.id, {
                  followUpAt: followUp,
                  assignedTo:
                    (document.getElementById("cb-assignee") as HTMLInputElement)?.value || "",
                })
              }
            >
              <Save size={15} /> Save lead details
            </button>
            <div className="cb-admin-detail-section">
              <b>Internal follow-up note</b>
              <textarea
                rows={3}
                value={leadNote}
                onChange={(e) => setLeadNote(e.target.value)}
                placeholder="Add a call summary or next action…"
              />
              <button
                className="cb-admin-secondary full"
                disabled={!leadNote.trim()}
                onClick={() =>
                  void saveLeadPatch(selectedLead.id, { note: leadNote, noteBy: userName })
                    .then(() => setLeadNote(""))
                    .catch(() => {})
                }
              >
                <Plus size={15} /> Add note
              </button>
            </div>
            <div className="cb-admin-detail-section">
              <b>Activity notes</b>
              {(selectedLead.notes || []).length === 0 ? (
                <p className="muted">No notes added yet.</p>
              ) : (
                (selectedLead.notes || []).map((n) => (
                  <div className="cb-admin-note" key={n.id}>
                    <p>{n.text}</p>
                    <small>
                      {n.by || "Team"} · {dateText(n.createdAt)}
                    </small>
                  </div>
                ))
              )}
            </div>
            <div className="cb-admin-notification-state">
              <Mail size={15} /> Email notification:{" "}
              <b>{selectedLead.emailNotification || "Not recorded"}</b>
            </div>
          </aside>
        </div>
      )}
      {manualOpen && (
        <Modal
          title="Add a manual enquiry"
          subtitle="Record a lead received by phone, email, WhatsApp or an event."
          onClose={() => setManualOpen(false)}
        >
          <form className="cb-admin-modal-form" onSubmit={addManualLead}>
            <div className="cb-admin-form-grid">
              <Field label="Full name *">
                <input
                  required
                  value={manual.fullName}
                  onChange={(e) => setManual({ ...manual, fullName: e.target.value })}
                />
              </Field>
              <Field label="Email *">
                <input
                  type="email"
                  required
                  value={manual.email}
                  onChange={(e) => setManual({ ...manual, email: e.target.value })}
                />
              </Field>
              <Field label="Phone *">
                <input
                  required
                  value={manual.phone}
                  onChange={(e) => setManual({ ...manual, phone: e.target.value })}
                />
              </Field>
              <Field label="Company">
                <input
                  value={manual.company}
                  onChange={(e) => setManual({ ...manual, company: e.target.value })}
                />
              </Field>
              <Field label="Country">
                <input
                  value={manual.country}
                  onChange={(e) => setManual({ ...manual, country: e.target.value })}
                />
              </Field>
              <Field label="City / Region">
                <input
                  value={manual.region}
                  onChange={(e) => setManual({ ...manual, region: e.target.value })}
                />
              </Field>
              <Field label="Enquiry source">
                <select
                  value={manual.source}
                  onChange={(e) => setManual({ ...manual, source: e.target.value })}
                >
                  <option value="manual">Manual</option>
                  <option value="phone">Phone</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="exhibition">Exhibition / event</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="referral">Referral</option>
                </select>
              </Field>
              <Field label="Interest / requirement">
                <textarea
                  rows={3}
                  value={manual.useCase}
                  onChange={(e) => setManual({ ...manual, useCase: e.target.value })}
                />
              </Field>
            </div>
            <div className="cb-admin-modal-actions">
              <button
                type="button"
                className="cb-admin-secondary"
                onClick={() => setManualOpen(false)}
              >
                Cancel
              </button>
              <button disabled={busy} className="cb-admin-primary">
                <Send size={15} /> Save & notify Siddhant Sir
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
