"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import { FileText, Plus, RefreshCw, Save, X } from "lucide-react";
import type { Project } from "../../features/projects/types";

type Props = {
  projects: Project[];
  project: Project;
  setProject: Dispatch<SetStateAction<Project>>;
  editingProject: boolean;
  setEditingProject: (value: boolean) => void;
  busy: boolean;
  makeSlug: (value: string) => string;
  onAdd: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onRefresh: () => void;
  onEdit: (project: Project) => void;
  onToggle: (project: Project) => void;
  onDelete: (project: Project) => void;
};

export function ProjectsSection({
  projects,
  project,
  setProject,
  editingProject,
  setEditingProject,
  busy,
  makeSlug,
  onAdd,
  onSave,
  onRefresh,
  onEdit,
  onToggle,
  onDelete,
}: Props) {
  return (
    <>
      <div className="cb-admin-toolbar">
        <div>
          <h2>Project library</h2>
          <p>
            Create and publish project cards on the public Projects page. Existing case studies
            remain unchanged.
          </p>
        </div>
        <button className="cb-admin-primary" onClick={onAdd}>
          <Plus size={16} /> Add project
        </button>
      </div>
      {editingProject && (
        <form
          className="cb-admin-card"
          onSubmit={onSave}
          style={{ display: "grid", gap: 14, marginBottom: 20 }}
        >
          <div className="cb-admin-card-heading">
            <div>
              <h3>{project.id ? "Edit project" : "New project"}</h3>
              <p>Fill the project details, then save as unpublished or publish it.</p>
            </div>
            <button
              type="button"
              className="cb-admin-icon-button"
              onClick={() => setEditingProject(false)}
              aria-label="Close project editor"
            >
              <X />
            </button>
          </div>
          <div className="cb-admin-form-grid">
            <label className="cb-admin-field">
              <span>Project title *</span>
              <input
                required
                value={project.title}
                onChange={(e) =>
                  setProject({
                    ...project,
                    title: e.target.value,
                    slug: project.id ? project.slug : makeSlug(e.target.value),
                  })
                }
              />
            </label>
            <label className="cb-admin-field">
              <span>URL slug</span>
              <input
                value={project.slug}
                onChange={(e) => setProject({ ...project, slug: makeSlug(e.target.value) })}
                placeholder="generated-from-title"
              />
            </label>
            <label className="cb-admin-field">
              <span>Location</span>
              <input
                value={project.location}
                onChange={(e) => setProject({ ...project, location: e.target.value })}
              />
            </label>
            <label className="cb-admin-field">
              <span>Category</span>
              <input
                value={project.category}
                onChange={(e) => setProject({ ...project, category: e.target.value })}
                placeholder="Waste recovery / Aquatic vegetation"
              />
            </label>
            <label className="cb-admin-field">
              <span>Image URL</span>
              <input
                value={project.image}
                onChange={(e) => setProject({ ...project, image: e.target.value })}
              />
            </label>
            <label className="cb-admin-field">
              <span>Video URL</span>
              <input
                value={project.videoUrl}
                onChange={(e) => setProject({ ...project, videoUrl: e.target.value })}
              />
            </label>
            <label className="cb-admin-field">
              <span>Detail page URL</span>
              <input
                value={project.detailUrl}
                onChange={(e) => setProject({ ...project, detailUrl: e.target.value })}
                placeholder="/project-example.html"
              />
            </label>
            <label className="cb-admin-field">
              <span>Publication status</span>
              <select
                value={project.status}
                onChange={(e) => setProject({ ...project, status: e.target.value })}
              >
                <option value="draft">Unpublished</option>
                <option value="published">Published</option>
              </select>
            </label>
          </div>
          <label className="cb-admin-field">
            <span>Project summary</span>
            <textarea
              rows={4}
              value={project.summary}
              onChange={(e) => setProject({ ...project, summary: e.target.value })}
            />
          </label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="cb-admin-primary" type="submit" disabled={busy}>
              <Save size={15} /> Save project
            </button>
            <button
              className="cb-admin-secondary"
              type="button"
              onClick={() => setEditingProject(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="cb-admin-table-card">
        <div className="cb-admin-table-head">
          <div>
            <h3>
              All managed projects <span>{projects.length}</span>
            </h3>
            <p>Published projects appear in the public listing. Drafts remain private.</p>
          </div>
          <button
            className="cb-admin-icon-button"
            onClick={onRefresh}
            aria-label="Refresh projects"
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="cb-admin-table-wrap">
          <table className="cb-admin-table">
            <thead>
              <tr>
                <th>PROJECT</th>
                <th>LOCATION</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((item) => (
                <tr key={item.id}>
                  <td>
                    <b>{item.title}</b>
                    <small>{item.slug}</small>
                  </td>
                  <td>{item.location || "—"}</td>
                  <td>
                    <span className={`cb-blog-status ${item.status}`}>
                      {item.status === "published" ? "Published" : "Unpublished"}
                    </span>
                  </td>
                  <td>
                    <button className="cb-admin-text-link" onClick={() => onEdit(item)}>
                      Edit
                    </button>{" "}
                    <button className="cb-admin-text-link" onClick={() => onToggle(item)}>
                      {item.status === "published" ? "Unpublish" : "Publish"}
                    </button>{" "}
                    <button className="cb-admin-text-link" onClick={() => onDelete(item)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {projects.length === 0 && (
            <div className="cb-admin-empty">
              <FileText />
              <b>No Admin projects yet</b>
              <span>Add a project to show it on the public Projects page.</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
