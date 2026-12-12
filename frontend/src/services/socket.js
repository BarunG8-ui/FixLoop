
import { io } from "socket.io-client";

const resolveSocketUrl = () => {
  const explicit = import.meta.env.VITE_SOCKET_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const apiUrl = import.meta.env.VITE_API_URL?.trim();
  if (apiUrl) {
    try {
      return new URL(apiUrl).origin;
    } catch {
      return apiUrl.replace(/\/api\/?$/i, "").replace(/\/+$/, "");
    }
  }

  return "http://localhost:5001";
};

const SOCKET_URL = resolveSocketUrl();

let socket = null;
let activeToken = null;

/**
 * Connect to FixLoop Socket.IO server.
 */
export const connectSocket = (token) => {
  if (!token) {
    console.warn("[SOCKET] No authentication token provided");
    return null;
  }

  // Reuse the existing socket for the same token.
  if (socket && activeToken === token) {
    return socket;
  }

  // Disconnect an existing socket if the token changes.
  if (socket) {
    socket.disconnect();
    socket = null;
    activeToken = null;
  }

  activeToken = token;

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });

  // Expose socket for development diagnostics only.
  if (import.meta.env.DEV) {
    window.__FIXLOOP_SOCKET__ = socket;
  }

  socket.on("connect", () => {
    console.log("[SOCKET] Connected:", socket.id);
  });

  socket.on("connection:success", (data) => {
    console.log("[SOCKET] Server confirmation:", data);
  });

  socket.on("connect_error", (error) => {
    console.error("[SOCKET] Connection error:", error.message);
  });

  socket.on("disconnect", (reason) => {
    console.log("[SOCKET] Disconnected:", reason);
  });

  return socket;
};

/**
 * Disconnect Socket.IO and clear references.
 */
export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
    activeToken = null;

    if (import.meta.env.DEV) {
      delete window.__FIXLOOP_SOCKET__;
    }

    console.log("[SOCKET] Connection closed");
  }
};

/**
 * Get the current Socket.IO instance.
 */
export const getSocket = () => socket;

/**
 * Check whether Socket.IO is connected.
 */
export const isSocketConnected = () => {
  return Boolean(socket?.connected);
};
