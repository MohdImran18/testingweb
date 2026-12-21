'use strict';

/**
 * Central role-to-capability mapping for authenticated admin API routes.
 * Unknown roles intentionally receive no capabilities.
 */
function getAdminAccess(role) {
  const normalizedRole = typeof role === 'string' ? role : '';
  return Object.freeze({
    canLeads: normalizedRole === 'super_admin' || normalizedRole === 'sales',
    canContent: normalizedRole === 'super_admin' || normalizedRole === 'marketing',
    isSuper: normalizedRole === 'super_admin'
  });
}

module.exports = { getAdminAccess };
