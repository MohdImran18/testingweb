'use strict';

/**
 * Shared admin HTTP request boundary used by the API dispatcher.
 * Keep origin validation and session authentication in one testable unit.
 */
function createAdminRequestGuard({ isAllowedAdminMutation, requireUser, json }) {
  function checkMutation(req, res, pathname, method) {
    if (!String(pathname || '').startsWith('/api/admin/')) return true;
    if (isAllowedAdminMutation({ method, pathname, headers: req.headers })) return true;
    json(res, 403, { error: 'Cross-origin admin request rejected.' });
    return false;
  }

  async function authenticate(req, res) {
    return requireUser(req, res);
  }

  return Object.freeze({ checkMutation, authenticate });
}

module.exports = { createAdminRequestGuard };
