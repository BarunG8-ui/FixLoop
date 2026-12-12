
import api from "./api";

export const getStaff = async (params = {}) => {
  const response = await api.get("/staff", { params });
  return response.data;
};

export const getStaffById = async (staffId) => {
  const response = await api.get(`/staff/${staffId}`);
  return response.data;
};

export const createStaff = async (staffData) => {
  const response = await api.post("/staff", staffData);
  return response.data;
};

export const updateStaff = async (staffId, staffData) => {
  const response = await api.patch(`/staff/${staffId}`, staffData);
  return response.data;
};

export const updateStaffStatus = async (staffId, accountStatus) => {
  const response = await api.patch(`/staff/${staffId}/status`, {
    accountStatus,
  });
  return response.data;
};
