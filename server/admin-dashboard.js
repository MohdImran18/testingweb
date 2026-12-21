'use strict';

/** Build the existing admin dashboard response without exposing lead notes or form fields. */
function buildDashboardSummary({ leads = [], blogs = [], canLeads = false, now = new Date() }) {
  const counts = {};
  for (const lead of leads) {
    const status = lead.status || 'new';
    counts[status] = (counts[status] || 0) + 1;
  }
  const today = now.toISOString().slice(0, 10);
  return {
    totalLeads: leads.length,
    newToday: leads.filter(lead => String(lead.createdAt || '').slice(0, 10) === today).length,
    statuses: counts,
    totalBlogs: blogs.length,
    publishedBlogs: blogs.filter(blog => blog.status === 'published').length,
    drafts: blogs.filter(blog => blog.status === 'draft').length,
    recentLeads: canLeads ? leads.slice(0, 8).map(({ notes, formFields, ...item }) => item) : [],
  };
}

module.exports = { buildDashboardSummary };
