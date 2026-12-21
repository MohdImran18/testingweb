'use strict';

/** Build the existing admin dashboard response without exposing lead notes or form fields. */
function buildDashboardSummary({ leads = [], blogs = [], canLeads = false, canContent = false, now = new Date() }) {
  const counts = {};
  for (const lead of leads) {
    const status = lead.status || 'new';
    counts[status] = (counts[status] || 0) + 1;
  }
  const today = now.toISOString().slice(0, 10);
  return {
    totalLeads: canLeads ? leads.length : 0,
    newToday: canLeads ? leads.filter(lead => String(lead.createdAt || '').slice(0, 10) === today).length : 0,
    statuses: canLeads ? counts : {},
    totalBlogs: canContent ? blogs.length : 0,
    publishedBlogs: canContent ? blogs.filter(blog => blog.status === 'published').length : 0,
    drafts: canContent ? blogs.filter(blog => blog.status === 'draft').length : 0,
    recentLeads: canLeads ? leads.slice(0, 8).map(({ notes, formFields, ...item }) => item) : [],
  };
}

module.exports = { buildDashboardSummary };
