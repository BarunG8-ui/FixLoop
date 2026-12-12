const DEFAULT_CLIENT_ORIGIN = "http://localhost:5173";

/**
 * Normalize CLIENT_URL into a list of exact CORS origins without trailing slashes.
 * Accepts a single URL or comma-separated URLs.
 */
function getAllowedOrigins(rawClientUrl = process.env.CLIENT_URL) {
  if (!rawClientUrl || !rawClientUrl.trim()) {
    return [DEFAULT_CLIENT_ORIGIN];
  }

  const origins = rawClientUrl
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return origins.length > 0 ? origins : [DEFAULT_CLIENT_ORIGIN];
}

module.exports = {
  DEFAULT_CLIENT_ORIGIN,
  getAllowedOrigins,
};
