import api from "./api";

const request = async (method, path, data, params) => (await api.request({ method, url: path, data, params })).data;
export const getMyAttendance = (params = {}) => request("get", "/attendance/me", undefined, params);
export const getAttendanceOverview = () => request("get", "/attendance/overview");
export const getAttendanceSubjects = () => request("get", "/attendance/subjects");
export const getAttendanceRoster = (subject, semester) => request("get", "/attendance/roster", undefined, { subject, semester });
export const getAttendanceSessions = (params = {}) => request("get", "/attendance/sessions", undefined, params);
export const createAttendanceSession = (data) => request("post", "/attendance/sessions", data);
export const updateAttendanceSession = (id, data) => request("patch", `/attendance/sessions/${id}`, data);
