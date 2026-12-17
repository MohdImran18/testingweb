import { Activity, AlertCircle, CheckCircle2, Mail } from "lucide-react";

type SettingsSnapshot = {
  emailConfigured?: boolean;
  database?: string;
};

export function SettingsSection({ settings }: { settings: SettingsSnapshot | null }) {
  const postgres = settings?.database === "PostgreSQL";

  return (
    <div className="cb-admin-settings-grid">
      <section className="cb-admin-card">
        <span className="cb-admin-kicker">EMAIL NOTIFICATIONS</span>
        <h3>New enquiry alerts</h3>
        <p>Every website and manually added enquiry is configured to notify the recipient below.</p>
        <div className="cb-admin-setting-line">
          <Mail />
          <div>
            <b>sid@clearbot.org</b>
            <small>Enquiry notification recipient</small>
          </div>
          <span className="cb-setting-value">Configured</span>
        </div>
        <div className={`cb-admin-config-status ${settings?.emailConfigured ? "good" : "warn"}`}>
          {settings?.emailConfigured ? <CheckCircle2 /> : <AlertCircle />}
          {settings?.emailConfigured
            ? "SMTP credentials detected"
            : "SMTP credentials required to send actual email"}
        </div>
        <p className="cb-admin-help">
          Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM in the Render Environment
          settings. The recipient can be changed with ENQUIRY_NOTIFY_TO.
        </p>
      </section>
      <section className="cb-admin-card">
        <span className="cb-admin-kicker">DATA STORAGE</span>
        <h3>Lead and content database</h3>
        <p>Admin records are stored in the configured data store.</p>
        <div className="cb-admin-setting-line">
          <Activity />
          <div>
            <b>{settings?.database || "Checking…"}</b>
            <small>Current storage provider</small>
          </div>
          <span className={`cb-setting-value ${postgres ? "good" : "warn"}`}>
            {postgres ? "Persistent" : "Development"}
          </span>
        </div>
        <p className="cb-admin-help">
          For the hosted demo and production, configure a Render PostgreSQL database using
          DATABASE_URL. Local JSON storage is only a development fallback and may be lost on
          ephemeral hosting.
        </p>
      </section>
      <section className="cb-admin-card">
        <span className="cb-admin-kicker">ACCESS CONTROL</span>
        <h3>Team roles</h3>
        <div className="cb-role-explainer">
          <b>Super Admin</b>
          <span>Full access to leads, blogs, SEO, users and settings.</span>
          <b>Sales</b>
          <span>Lead inbox, manual entry, assignments, follow-ups and exports.</span>
          <b>Marketing</b>
          <span>Blog editor, categories, image uploads and SEO management.</span>
        </div>
      </section>
    </div>
  );
}
