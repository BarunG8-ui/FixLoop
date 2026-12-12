import api from "./api";

export async function getTimetable(params = {}) {
  const response = await api.get("/timetable", { params });
  return response.data;
}

export async function createTimetableEntry(data) {
  const response = await api.post("/timetable", data);
  return response.data;
}

export async function updateTimetableEntry(id, data) {
  const response = await api.patch(`/timetable/${id}`, data);
  return response.data;
}

export async function deactivateTimetableEntry(id) {
  const response = await api.delete(`/timetable/${id}`);
  return response.data;
}
