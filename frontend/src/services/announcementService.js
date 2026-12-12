import api from "./api";

export const getAnnouncements = (params = {}) => api.get("/announcements", { params }).then((response) => response.data);
export const getActiveAnnouncements = () => api.get("/announcements/active").then((response) => response.data);
export const createAnnouncement = (payload) => api.post("/announcements", payload).then((response) => response.data);
export const updateAnnouncement = (id, payload) => api.put(`/announcements/${id}`, payload).then((response) => response.data);
export const publishAnnouncement = (id) => api.patch(`/announcements/${id}/publish`).then((response) => response.data);
export const deleteAnnouncement = (id) => api.delete(`/announcements/${id}`).then((response) => response.data);
