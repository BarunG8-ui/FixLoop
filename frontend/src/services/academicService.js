import api from "./api";

export async function getAcademicRecords(resource, params = {}) {
  const response = await api.get(`/academics/${encodeURIComponent(resource)}`, { params });
  return response.data;
}

export async function getAcademicRecord(resource, id) {
  const response = await api.get(`/academics/${encodeURIComponent(resource)}/${id}`);
  return response.data;
}

export async function createAcademicRecord(resource, data) {
  const response = await api.post(`/academics/${encodeURIComponent(resource)}`, data);
  return response.data;
}

export async function updateAcademicRecord(resource, id, data) {
  const response = await api.patch(`/academics/${encodeURIComponent(resource)}/${id}`, data);
  return response.data;
}

export async function deactivateAcademicRecord(resource, id) {
  const response = await api.delete(`/academics/${encodeURIComponent(resource)}/${id}`);
  return response.data;
}

export async function getMyAcademicRecords() {
  const response = await api.get("/academics/me");
  return response.data;
}

export async function getMyTeachingSubjects() {
  const response = await api.get("/academics/teaching/me");
  return response.data;
}
