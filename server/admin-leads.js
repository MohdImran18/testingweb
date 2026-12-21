'use strict';

/** Apply the existing admin lead-list status and free-text filters. */
function filterAdminLeads(leads = [], { status = '', query = '' } = {}) {
  let filtered = leads;
  if (status && status !== 'all') filtered = filtered.filter(lead => lead.status === status);
  const normalizedQuery = String(query || '').toLowerCase();
  if (normalizedQuery) {
    filtered = filtered.filter(lead =>
      [lead.fullName, lead.email, lead.company, lead.country, lead.phone]
        .some(value => String(value || '').toLowerCase().includes(normalizedQuery)),
    );
  }
  return filtered;
}

module.exports = { filterAdminLeads };
