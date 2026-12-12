
import api from "./api";

/**
 * Retrieve audit logs with pagination and filters.
 *
 * Backend endpoint:
 * GET /api/audit-logs
 *
 * Supported query parameters:
 * page, limit, search, action, resource, from, to
 */
export const getAuditLogs = async (params = {}) => {
  try {
    const queryParams = {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      search: params.search ?? "",
      action: params.action ?? "",
      resource: params.resource ?? "",
      from: params.from ?? "",
      to: params.to ?? "",
    };

    const response = await api.get("/audit-logs", {
      params: queryParams,
    });

    return response.data;
  } catch (error) {
    console.error(
      "[AUDIT LOG SERVICE] Failed to retrieve audit logs:",
      error.response?.data || error.message
    );

    throw error;
  }
};

/**
 * Retrieve a specific page of audit logs.
 */
export const getAuditLogsByPage = async (page = 1, limit = 20) => {
  return getAuditLogs({
    page,
    limit,
  });
};

/**
 * Search audit logs.
 */
export const searchAuditLogs = async (search, params = {}) => {
  return getAuditLogs({
    ...params,
    search,
    page: params.page ?? 1,
  });
};

/**
 * Filter audit logs by action.
 */
export const filterAuditLogsByAction = async (action, params = {}) => {
  return getAuditLogs({
    ...params,
    action,
    page: params.page ?? 1,
  });
};

/**
 * Filter audit logs by resource.
 */
export const filterAuditLogsByResource = async (resource, params = {}) => {
  return getAuditLogs({
    ...params,
    resource,
    page: params.page ?? 1,
  });
};

/**
 * Filter audit logs by date range.
 */
export const filterAuditLogsByDate = async (
  from,
  to,
  params = {}
) => {
  return getAuditLogs({
    ...params,
    from,
    to,
    page: params.page ?? 1,
  });
};

/**
 * Retrieve audit logs using multiple filters.
 */
export const filterAuditLogs = async (filters = {}) => {
  return getAuditLogs(filters);
};

const auditLogService = {
  getAuditLogs,
  getAuditLogsByPage,
  searchAuditLogs,
  filterAuditLogsByAction,
  filterAuditLogsByResource,
  filterAuditLogsByDate,
  filterAuditLogs,
};

export default auditLogService;
