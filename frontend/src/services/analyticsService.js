
import api from "./api";

export const getAnalytics = async (filters = {}) => {
  const response = await api.get("/analytics", {
    params: filters,
  });

  return response.data;
};
