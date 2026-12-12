
import api from "./api";

export const getRolePermissions = async () => {
  const response = await api.get("/permissions/roles");
  return response.data;
};

export const getMyPermissions = async () => {
  const response = await api.get("/permissions/me");
  return response.data;
};

export const createRole = async (role) => {
  const response = await api.post("/permissions/roles", role);
  return response.data;
};

export const updateRole = async (roleId, details) => {
  const response = await api.patch(`/permissions/roles/${roleId}/details`, details);
  return response.data;
};

export const updateRolePermissions = async (roleId, permissions) => {
  const response = await api.patch(`/permissions/roles/${roleId}`, {
    permissions,
  });

  return response.data;
};

export const updateRoleStatus = async (roleId, isActive) => {
  const response = await api.patch(
    `/permissions/roles/${roleId}/status`,
    { isActive }
  );

  return response.data;
};
