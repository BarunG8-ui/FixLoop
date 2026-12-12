const rateLimit = require("express-rate-limit");

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_LIMITED_ROUTES = new Set([
  "POST /auth/login", "POST /auth/register", "POST /auth/resend-verification",
  "POST /auth/accept-invitation", "POST /auth/verify-email",
  "POST /auth/password-reset/request", "POST /auth/password-reset",
  "POST /auth/change-password", "POST /auth/email-change/request",
  "POST /auth/email-change/confirm",
]);

function readPositiveInteger(name, fallback, maximum) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}`);
  }
  return value;
}

function createRateLimiter({
  name,
  limitEnv,
  windowEnv,
  defaultLimit,
  defaultWindowMs = DEFAULT_WINDOW_MS,
  message,
  skipSuccessfulRequests = false,
  skip,
}) {
  const limit = readPositiveInteger(limitEnv, defaultLimit, 100000);
  const windowMs = readPositiveInteger(windowEnv, defaultWindowMs, 24 * 60 * 60 * 1000);

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests,
    skip,
    identifier: name,
    handler(req, res) {
      const resetTime = req.rateLimit?.resetTime;
      const retryAfterSeconds = Math.max(
        1,
        resetTime instanceof Date
          ? Math.ceil((resetTime.getTime() - Date.now()) / 1000)
          : Math.ceil(windowMs / 1000)
      );
      res.set("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message,
        retryAfterSeconds,
      });
    },
  });
}

module.exports = { createRateLimiter, DEFAULT_WINDOW_MS, AUTH_RATE_LIMITED_ROUTES };
