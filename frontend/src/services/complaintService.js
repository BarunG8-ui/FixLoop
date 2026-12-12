
import api from "./api";

// ==========================================
// COMPLAINTS MANAGEMENT API
// ==========================================

// Get complaints with optional filters and pagination
export const getComplaints = async (filters = {}) => {
  const response = await api.get("/complaints", {
    params: {
      page: filters.page || 1,
      limit: filters.limit || 10,
      ...(filters.status && { status: filters.status }),
      ...(filters.category && { category: filters.category }),
      ...(filters.priority && { priority: filters.priority }),
      ...(filters.search && { search: filters.search }),
      ...(filters.workflow && { workflow: filters.workflow }),
    },
  });

  return response.data;
};

// Get one complaint by ID
export const getComplaintById = async (complaintId) => {
  const response = await api.get(`/complaints/${complaintId}`);
  return response.data;
};

export const getComplaintAssignees = async () => (await api.get("/complaints/assignees")).data;
export const addComplaintRemark = async (complaintId, description) => (await api.post(`/complaints/${complaintId}/remarks`, { description })).data;
export const reopenComplaint = async (complaintId, description) => (await api.patch(`/complaints/${complaintId}/reopen`, { description })).data;
export const sendComplaintReminder = async (complaintId) => (await api.post(`/complaints/${complaintId}/reminders`)).data;
export const requestComplaintClarification = async (complaintId, description) => (await api.post(`/complaints/${complaintId}/clarification`, { description })).data;
export const closeComplaint = async (complaintId, description) => (await api.patch(`/complaints/${complaintId}/close`, { description })).data;
export const getComplaintCategories = async (includeInactive = false) => (await api.get("/complaints/categories", { params: includeInactive ? { includeInactive: true } : {} })).data;
export const createComplaintCategory = async (category) => (await api.post("/complaints/categories", category)).data;
export const updateComplaintCategory = async (slug, updates) => (await api.patch(`/complaints/categories/${slug}`, updates)).data;
export const getComplaintConfiguration = async () => (await api.get("/complaints/configuration")).data;
export const updateComplaintConfiguration = async (policy) => (await api.put("/complaints/configuration", policy)).data;
export const getComplaintAnalytics = async () => (await api.get("/complaints/analytics")).data;

// Create a complaint
export const createComplaint = async (complaintData, idempotencyKey) => {
  const response = await api.post("/complaints", complaintData, { headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {} });
  return response.data;
};

// Assign complaint to a staff member
export const assignComplaint = async (complaintId, assignedTo, department) => {
  const response = await api.patch(
    `/complaints/${complaintId}/assign`,
    { assignedTo, ...(department && { department }) }
  );

  return response.data;
};

// Update complaint status
export const updateComplaintStatus = async (
  complaintId,
  status,
  description = ""
) => {
  const response = await api.patch(
    `/complaints/${complaintId}/status`,
    { status, description }
  );

  return response.data;
};

// Resolve complaint
export const resolveComplaint = async (
  complaintId,
  resolution
) => {
  const response = await api.patch(
    `/complaints/${complaintId}/resolve`,
    { resolution }
  );

  return response.data;
};

// Reject complaint
export const rejectComplaint = async (
  complaintId,
  rejectionReason
) => {
  const response = await api.patch(
    `/complaints/${complaintId}/reject`,
    { rejectionReason }
  );

  return response.data;
};
