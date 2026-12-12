
import api from "./api";

export const getDepartments = async (params = {}) => {
  const response = await api.get("/departments", { params });
  return response.data;
};

export const getEligibleDepartmentHeads = async () => {
  const response = await api.get("/departments/eligible-heads");
  return response.data;
};

export const getDepartmentStaff = async (id) => {
  const response = await api.get(`/departments/${id}/staff`);
  return response.data;
};

export const createDepartment = async (data) => {
  const response = await api.post("/departments", data);
  return response.data;
};

export const updateDepartment = async (id, data) => {
  const response = await api.put(`/departments/${id}`, data);
  return response.data;
};

export const deleteDepartment = async (id) => {
  const response = await api.delete(`/departments/${id}`);
  return response.data;
};
