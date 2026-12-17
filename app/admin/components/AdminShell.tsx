"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown, LogOut, RefreshCw, Shield } from "lucide-react";

export type AdminShellUser = { id: string; name: string; email: string; role: string };
export type AdminShellTab<T extends string = string> = {
  id: T;
  label: string;
  icon: LucideIcon;
};

type AdminShellProps<T extends string = string> = {
  user: AdminShellUser;
  section: T;
  tabs: AdminShellTab<T>[];
  title: string;
  newToday?: number;
  onSelectSection: (section: T) => void;
  onRefresh: () => void;
  onLogout: () => void;
  children: ReactNode;
};

/** Shared authenticated admin frame. Feature pages remain responsible for their own data and permissions. */
export function AdminShell<T extends string>({
  user,
  section,
  tabs,
  title,
  newToday = 0,
  onSelectSection,
  onRefresh,
  onLogout,
  children,
}: AdminShellProps<T>) {
  return (
    <div className="cb-admin-shell">
      <aside className="cb-admin-sidebar">
        <div className="cb-admin-brand">
          <div className="cb-admin-mark">
            C<span>B</span>
          </div>
          <div>
            <b>CLEARBOT</b>
            <small>ADMIN CONSOLE</small>
          </div>
        </div>
        <div className="cb-admin-workspace">
          <span className="cb-admin-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <b>{user.name}</b>
            <small>{user.role.replace("_", " ")}</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <div className="cb-admin-nav-label">WORKSPACE</div>
        <nav className="cb-admin-nav">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={section === tab.id ? "active" : ""}
                onClick={() => onSelectSection(tab.id)}
              >
                <Icon size={17} />
                {tab.label}
                {tab.id === "leads" && newToday > 0 && (
                  <span className="cb-admin-nav-count">{newToday}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="cb-admin-sidebar-bottom">
          <div className="cb-admin-secure">
            <Shield size={15} />
            <span>
              Secure workspace
              <br />
              <small>Role-based access enabled</small>
            </span>
          </div>
          <button className="cb-admin-logout" onClick={onLogout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>
      <main className="cb-admin-main">
        <header className="cb-admin-topbar">
          <div>
            <div className="cb-admin-breadcrumb">
              CLEARBOT <span>/</span>{" "}
              {String(section).replace("overview", "dashboard").replace("_", " ").toUpperCase()}
            </div>
            <h1>{title}</h1>
          </div>
          <div className="cb-admin-top-actions">
            <button className="cb-admin-icon-button" onClick={onRefresh} title="Refresh">
              <RefreshCw size={17} />
            </button>
            <div className="cb-admin-top-user">
              <span className="cb-admin-avatar small">{user.name.slice(0, 1).toUpperCase()}</span>
              <div>
                <b>{user.name}</b>
                <small>{user.email}</small>
              </div>
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
