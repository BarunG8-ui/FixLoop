const DEFAULT_CLIENT_ORIGIN = "http://localhost:5173";

function parseOrigins(rawClientUrl = process.env.CLIENT_URL) {
  if (!rawClientUrl || !rawClientUrl.trim()) {
    return [];
  }

  return rawClientUrl
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/**
 * Normalize CLIENT_URL into a list of exact CORS origins without trailing slashes.
 * Accepts a single URL or comma-separated URLs.
 */
function getAllowedOrigins(rawClientUrl = process.env.CLIENT_URL) {
  const origins = parseOrigins(rawClientUrl);
  return origins.length > 0 ? origins : [DEFAULT_CLIENT_ORIGIN];
}

/**
 * Return the primary frontend base URL for email links, or null when unset.
 */
function getPrimaryClientUrl(rawClientUrl = process.env.CLIENT_URL) {
  const origins = parseOrigins(rawClientUrl);
  return origins[0] || null;
}

module.exports = {
  DEFAULT_CLIENT_ORIGIN,
  getAllowedOrigins,
  getPrimaryClientUrl,
};
