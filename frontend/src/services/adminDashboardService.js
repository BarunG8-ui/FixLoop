
import api from "./api";
import { getAttendanceOverview } from "./attendanceService";

export async function getAdminDashboardStats() {
  const response = await api.get("/admin/dashboard/stats");
  return response.data;
}

export async function getPrincipalDashboardStats() {
  const response = await api.get("/admin/dashboard/principal-stats");
  return response.data;
}

export { getAttendanceOverview };
