import type { ReactNode } from "react";
import { Check, Clock3, X } from "lucide-react";

export function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint: string;
}) {
  return (
    <div className="cb-admin-stat">
      <span className="cb-admin-stat-icon">{icon}</span>
      <small>{label}</small>
      <strong>{value}</strong>
      <em>{hint}</em>
    </div>
  );
}

export function Detail({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <small>{label}</small>
      <b>{value || "—"}</b>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="cb-admin-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="cb-admin-modal-backdrop" onClick={onClose}>
      <section className="cb-admin-modal" onClick={(event) => event.stopPropagation()}>
        <div className="cb-admin-modal-heading">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button className="cb-admin-icon-button" onClick={onClose} aria-label="Close dialog">
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function CheckRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="cb-seo-check">
      <span className={ok ? "ok" : "todo"}>{ok ? <Check size={13} /> : <Clock3 size={13} />}</span>
      {label}
    </div>
  );
}
