const test = require("node:test");
const assert = require("node:assert/strict");
const AuditLog = require("../src/models/AuditLog");
const { auditActivity } = require("../src/middleware/audit.middleware");

const finishRequest = async ({ method = "PATCH", statusCode = 200, user = true, path = "/api/events/0123456789abcdef01234567/approve" } = {}) => {
  const entries = [];
  const originalCreate = AuditLog.create;
  AuditLog.create = async (entry) => { entries.push(entry); };
  const req = {
    method,
    originalUrl: `${path}?unused=true`,
    url: path,
    user: user ? { _id: "1123456789abcdef01234567", firstName: "Event", lastName: "Approver", email: "approver@example.invalid", roles: ["principal"] } : null,
    ip: "127.0.0.1",
    get: (name) => name === "user-agent" ? "audit-test" : undefined,
  };
  let onFinish;
  const res = { statusCode, once: (event, handler) => { if (event === "finish") onFinish = handler; } };
  try {
    auditActivity(req, res, () => {});
    onFinish();
    await new Promise(resolve => setImmediate(resolve));
    return entries;
  } finally {
    AuditLog.create = originalCreate;
  }
};

test("successful authenticated event mutations create actionable audit records", async () => {
  const entries = await finishRequest();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].action, "UPDATE");
  assert.equal(entries[0].resource, "events");
  assert.equal(entries[0].resourceId, "0123456789abcdef01234567");
  assert.equal(entries[0].request.path, "/api/events/0123456789abcdef01234567/approve");
  assert.equal(entries[0].actor.roles[0], "principal");
});

test("failed and unauthenticated mutations are not recorded", async () => {
  assert.deepEqual(await finishRequest({ statusCode: 403 }), []);
  assert.deepEqual(await finishRequest({ user: false }), []);
});

test("audit-log reads are not recursively recorded", async () => {
  assert.deepEqual(await finishRequest({ path: "/api/audit-logs" }), []);
});
