
import api from "./api";

// ==========================================
// GET SYSTEM SETTINGS
// ==========================================
export const getSystemSettings = async () => {
  const response = await api.get("/settings");
  return response.data;
};

// ==========================================
// UPDATE SYSTEM SETTINGS
// ==========================================
export const updateSystemSettings = async (settings) => {
  const response = await api.put("/settings", settings);
  return response.data;
};
