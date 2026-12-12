
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import api from "../services/api";

import {
  connectSocket,
  disconnectSocket,
} from "../services/socket";

const AuthContext = createContext(null);

const TOKEN_KEY = "fixloop_token";
const USER_KEY = "fixloop_user";

// ============================================
// RESTORE STORED USER
// ============================================

function getStoredUser() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const user = JSON.parse(
      localStorage.getItem(USER_KEY) || "null"
    );

    if (!token || !user) {
      return null;
    }

    return user;
  } catch (error) {
    console.error(
      "Unable to restore user session:",
      error
    );

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    return null;
  }
}

// ============================================
// AUTH PROVIDER
// ============================================

export function AuthProvider({ children }) {
  const [token, setToken] = useState(
    () => localStorage.getItem(TOKEN_KEY)
  );

  const [user, setUser] = useState(getStoredUser);

  const [permissions, setPermissions] = useState([]);

  const [isLoadingPermissions, setIsLoadingPermissions] =
    useState(() =>
      Boolean(localStorage.getItem(TOKEN_KEY))
    );

  const [permissionsError, setPermissionsError] =
    useState("");
  const permissionsRequestInProgress = useRef(false);

  // ==========================================
  // LOGOUT
  // ==========================================

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(TOKEN_KEY)) await api.post("/auth/logout");
    } catch (error) {
      console.warn("Server logout could not be confirmed:", error.message);
    } finally {
      disconnectSocket();
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);

      setToken(null);
      setUser(null);
      setPermissions([]);
      setPermissionsError("");
      setIsLoadingPermissions(false);
    }
  }, []);

  // ==========================================
  // SAVE AUTHENTICATED SESSION
  // ==========================================

  const setSession = useCallback(
    (newToken, newUser) => {
      if (!newToken || !newUser) {
        throw new Error(
          "Valid token and user are required."
        );
      }

      localStorage.setItem(TOKEN_KEY, newToken);

      localStorage.setItem(
        USER_KEY,
        JSON.stringify(newUser)
      );

      setToken(newToken);
      setUser(newUser);

      setPermissions([]);
      setPermissionsError("");
      setIsLoadingPermissions(true);
    },
    []
  );

  // ==========================================
  // FETCH USER PERMISSIONS
  // ==========================================

  const refreshPermissions = useCallback(
    async () => {
      if (!token || !user) {
        setPermissions([]);
        setIsLoadingPermissions(false);
        return;
      }

      if (permissionsRequestInProgress.current) return;
      permissionsRequestInProgress.current = true;

      setIsLoadingPermissions(true);
      setPermissionsError("");

      try {
        const response = await api.get(
          "/permissions/me"
        );

        const receivedPermissions =
          response.data?.data?.permissions;

        if (!Array.isArray(receivedPermissions)) {
          throw new Error(
            "Invalid permissions response from server."
          );
        }

        setPermissions(receivedPermissions);

      } catch (error) {
        console.error(
          "Permission loading error:",
          error
        );

        if (error.response?.status === 401) {
          logout();
          return;
        }

        setPermissions([]);

        setPermissionsError(
          error.response?.data?.message ||
          error.message ||
          "Unable to load permissions."
        );

      } finally {
        permissionsRequestInProgress.current = false;
        setIsLoadingPermissions(false);
      }
    },
    [token, user, logout]
  );

  // ==========================================
  // LOAD PERMISSIONS WHEN SESSION CHANGES
  // ==========================================

  useEffect(() => {
    refreshPermissions();
  }, [refreshPermissions]);

  // ==========================================
  // SOCKET.IO REAL-TIME CONNECTION
  // ==========================================

  useEffect(() => {
    if (!token || !user) {
      disconnectSocket();
      return;
    }

    console.log(
      "[SOCKET] Starting FixLoop real-time connection..."
    );

    connectSocket(token);

    return () => {
      disconnectSocket();
    };
  }, [token, user]);

  // ==========================================
  // CHECK USER PERMISSION
  // ==========================================

  const hasPermission = useCallback(
    (permission) => {
      if (!permission) {
        return false;
      }

      return (
        permissions.includes("*") ||
        permissions.includes(permission)
      );
    },
    [user, permissions]
  );

  // ==========================================
  // AUTHENTICATION STATUS
  // ==========================================

  const isAuthenticated = Boolean(token && user);

  // ==========================================
  // CONTEXT VALUE
  // ==========================================

  const value = useMemo(
    () => ({
      token,
      user,
      permissions,

      isAuthenticated,

      isLoadingPermissions,

      // Backward compatibility
      loading: isLoadingPermissions,

      permissionsError,

      hasPermission,
      setSession,
      logout,
      refreshPermissions,
    }),
    [
      token,
      user,
      permissions,
      isAuthenticated,
      isLoadingPermissions,
      permissionsError,
      hasPermission,
      setSession,
      logout,
      refreshPermissions,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ============================================
// CUSTOM AUTHENTICATION HOOK
// ============================================

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider."
    );
  }

  return context;
}
