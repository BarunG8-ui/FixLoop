const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const Module = require("node:module");

test("auth endpoints use independent IP limits, return Retry-After, and reset after expiry", async () => {
  const envNames = ["AUTH_LOGIN_LIMIT", "AUTH_LOGIN_WINDOW_MS", "AUTH_REGISTER_LIMIT", "AUTH_REGISTER_WINDOW_MS", "AUTH_VERIFY_LIMIT", "AUTH_VERIFY_WINDOW_MS", "AUTH_RESET_REQUEST_LIMIT", "AUTH_RESET_REQUEST_WINDOW_MS", "AUTH_RESET_LIMIT", "AUTH_RESET_WINDOW_MS", "API_RATE_LIMIT", "API_RATE_WINDOW_MS"];
  const previousEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
  for (const name of envNames) delete process.env[name];
  Object.assign(process.env, {
    AUTH_LOGIN_LIMIT: "2", AUTH_LOGIN_WINDOW_MS: "1000",
    AUTH_REGISTER_LIMIT: "1", AUTH_REGISTER_WINDOW_MS: "1000",
    AUTH_VERIFY_LIMIT: "1", AUTH_VERIFY_WINDOW_MS: "1000",
    AUTH_RESET_REQUEST_LIMIT: "1", AUTH_RESET_REQUEST_WINDOW_MS: "1000",
    AUTH_RESET_LIMIT: "1", AUTH_RESET_WINDOW_MS: "1000",
    API_RATE_LIMIT: "1", API_RATE_WINDOW_MS: "1000",
  });

  const routeFile = require.resolve("../src/routes/auth.routes");
  delete require.cache[routeFile];
  const originalLoad = Module._load;
  const ok = (status = 200) => (_req, res) => res.status(status).json({ success: true });
  const controllerStubs = {
    registerUser: ok(201), loginUser: (req, res) => res.status(req.body?.valid ? 200 : 401).json({ success: Boolean(req.body?.valid) }),
    getCurrentUser: ok(), updateProfile: ok(), logoutUser: ok(), acceptInvitation: ok(), verifyEmail: ok(),
    requestPasswordReset: ok(), resetPassword: ok(), requestEmailChange: ok(), confirmEmailChange: ok(),
    changePassword: ok(), resendVerificationEmail: ok(), getRegistrationOptions: ok(),
  };
  Module._load = function (request, parent, isMain) {
    if (request === "../controllers/auth.controller" && parent?.filename === routeFile) return controllerStubs;
    if (request === "../middleware/auth.middleware" && parent?.filename === routeFile) return { authenticateUser: (_req, _res, next) => next() };
    if (request === "../middleware/permission.middleware" && parent?.filename === routeFile) return { requireCanonicalAdmin: (_req, _res, next) => next() };
    return originalLoad.call(this, request, parent, isMain);
  };

  let server;
  try {
    const router = require(routeFile);
    const { AUTH_RATE_LIMITED_ROUTES, createRateLimiter } = require("../src/middleware/rateLimit");
    const app = express();
    app.set("trust proxy", 1); // Test an explicit one-hop proxy configuration.
    app.use(express.json());
    app.use("/api", createRateLimiter({ name: "test-global", limitEnv: "API_RATE_LIMIT", windowEnv: "API_RATE_WINDOW_MS", defaultLimit: 1, skip: (req) => AUTH_RATE_LIMITED_ROUTES.has(`${req.method} ${req.path}`), message: "Global test limit" }));
    app.use("/api/auth", router);
    app.get("/api/health-probe", (_req, res) => res.json({ success: true }));
    server = app.listen(0, "127.0.0.1");
    const origin = await new Promise((resolve) => server.once("listening", () => resolve(`http://127.0.0.1:${server.address().port}`)));
    const call = (path, ip, body = {}) => fetch(`${origin}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });
    const health = (ip) => fetch(`${origin}/api/health-probe`, { headers: { "x-forwarded-for": ip } });

    assert.equal((await call("/api/auth/login", "198.51.100.1")).status, 401, "invalid login counts toward login limit");
    assert.equal((await call("/api/auth/login", "198.51.100.1")).status, 401);
    const blockedLogin = await call("/api/auth/login", "198.51.100.1");
    assert.equal(blockedLogin.status, 429, "repeated invalid login is blocked");
    assert.ok(Number(blockedLogin.headers.get("retry-after")) > 0, "429 contains Retry-After");
    assert.equal((await blockedLogin.json()).code, "RATE_LIMITED");

    assert.equal((await call("/api/auth/login", "198.51.100.2", { valid: true })).status, 200, "another client IP has a separate login bucket");
    assert.equal((await call("/api/auth/login", "198.51.100.3")).status, 401);
    assert.equal((await call("/api/auth/login", "198.51.100.3", { valid: true })).status, 200, "successful login does not consume a failure slot");
    assert.equal((await call("/api/auth/login", "198.51.100.3")).status, 401);
    assert.equal((await call("/api/auth/login", "198.51.100.3")).status, 429, "repeated failures still exhaust the independent failure limit");
    assert.equal((await call("/api/auth/register", "198.51.100.1")).status, 201, "registration has an independent bucket");
    assert.equal((await call("/api/auth/register", "198.51.100.1")).status, 429);
    assert.equal((await call("/api/auth/register", "198.51.100.2")).status, 201, "registration is keyed to the trusted client IP");

    assert.equal((await call("/api/auth/verify-email", "198.51.100.1")).status, 200);
    assert.equal((await call("/api/auth/verify-email", "198.51.100.1")).status, 429);
    assert.equal((await call("/api/auth/password-reset/request", "198.51.100.1")).status, 200, "password reset request has a separate bucket");
    assert.equal((await call("/api/auth/password-reset", "198.51.100.1")).status, 200, "password reset completion has a separate bucket");
    assert.equal((await health("198.51.100.1")).status, 200, "auth requests do not consume global API capacity");
    assert.equal((await health("198.51.100.1")).status, 429, "global API limiter remains enabled for other routes");

    await new Promise((resolve) => setTimeout(resolve, 1050));
    assert.equal((await call("/api/auth/login", "198.51.100.1", { valid: true })).status, 200, "login works after its window expires");
  } finally {
    Module._load = originalLoad;
    delete require.cache[routeFile];
    if (server) await new Promise((resolve) => server.close(resolve));
    for (const name of envNames) {
      if (previousEnv[name] === undefined) delete process.env[name];
      else process.env[name] = previousEnv[name];
    }
  }
});
