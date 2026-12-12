const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const jwt = require("jsonwebtoken");

const projectRoot = path.resolve(__dirname, "..");
const permissionMiddlewarePath = path.join(projectRoot, "src/middleware/permission.middleware.js");
const roleMiddlewarePath = path.join(projectRoot, "src/middleware/role.middleware.js");
const authMiddlewarePath = path.join(projectRoot, "src/middleware/auth.middleware.js");
const permissionControllerPath = path.join(projectRoot, "src/controllers/permission.controller.js");
const dashboardControllerPath = path.join(projectRoot, "src/controllers/adminDashboard.controller.js");

let roleDocuments = [];
let userDocument = null;
let createRoleCalls = 0;
let savedRole = null;

const query = (value) => ({ select: async () => value });
const MockRole = {
  findCanonicalAdmin: async () => roleDocuments.find((role) =>
    role.name === "admin" &&
    role.isSystem === true &&
    role.isActive === true &&
    JSON.stringify(role.permissions) === JSON.stringify(["*"])
  ) || null,
  findOne: ({ name }) => query(roleDocuments.find((role) => role.name === name) || null),
  find: (filter) => query(roleDocuments.filter((role) =>
    filter.name.$in.includes(role.name) && role.isActive === filter.isActive
  )),
  exists: async ({ name }) => roleDocuments.some((role) => role.name === name),
  create: async (input) => {
    createRoleCalls += 1;
    return { ...input, _id: { toString: () => "0123456789abcdef01234567" } };
  },
  findById: async () => savedRole,
};
const MockUser = {
  findById: async () => userDocument,
  countDocuments: async (filter) => filter?.roles === "student" ? 42 : 8,
};
const MockDepartment = { countDocuments: async ({ status }) => status === "active" ? 3 : 0 };

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  const filename = parent?.filename;
  if (request === "../models/Role" && [permissionMiddlewarePath, roleMiddlewarePath, authMiddlewarePath, permissionControllerPath].includes(filename)) {
    return MockRole;
  }
  if (request === "../models/User" && filename === authMiddlewarePath) return MockUser;
  if (request === "../models/User" && filename === dashboardControllerPath) return MockUser;
  if (request === "../models/Department" && filename === dashboardControllerPath) return MockDepartment;
  return originalLoad.call(this, request, parent, isMain);
};

const { requirePermission } = require("../src/middleware/permission.middleware");
const { authorizeRoles: authorizeAdminRoute } = require("../src/middleware/role.middleware");
const { authenticateUser } = require("../src/middleware/auth.middleware");
const permissionController = require("../src/controllers/permission.controller");
const { getPrincipalDashboardStats } = require("../src/controllers/adminDashboard.controller");
const Role = require("../src/models/Role");

const admin = (isActive = true) => ({
  name: "admin", isSystem: true, isActive, permissions: ["*"],
});
const response = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});
async function invoke(middleware, req) {
  const res = response();
  let nextCalled = false;
  let nextError = null;
  await middleware(req, res, (error) => { nextCalled = true; nextError = error || null; });
  return { status: res.statusCode, body: res.body, nextCalled, nextError };
}
async function invokeController(controller, req) {
  const res = response();
  await controller(req, res, (error) => { if (error) throw error; });
  return res;
}
function reset() {
  roleDocuments = [];
  userDocument = null;
  createRoleCalls = 0;
  savedRole = null;
}

test("active canonical Admin receives wildcard access", async () => {
  reset(); roleDocuments = [admin()];
  const result = await invoke(requirePermission("settings:update"), { user: { roles: ["admin"] } });
  assert.equal(result.nextCalled, true);
});

test("inactive canonical Admin is denied", async () => {
  reset(); roleDocuments = [admin(false)];
  const result = await invoke(requirePermission("settings:update"), { user: { roles: ["admin"] } });
  assert.equal(result.status, 403);
});

test("missing Admin record fails closed in both authorization middleware paths", async () => {
  reset();
  const permissionResult = await invoke(requirePermission("settings:update"), { user: { roles: ["admin"] } });
  const roleResult = await invoke(authorizeAdminRoute("admin"), { user: { roles: ["admin"] } });
  assert.equal(permissionResult.status, 403);
  assert.equal(roleResult.status, 403);
});

test("Principal can access principal dashboard authorization but not Admin dashboard authorization", async () => {
  reset();
  roleDocuments = [{ name: "principal", isActive: true, permissions: ["dashboard:read"] }];
  const principalRequest = { user: { roles: ["principal"] } };
  const principalStatsAccess = await invoke(authorizeAdminRoute("principal"), principalRequest);
  const adminStatsAccess = await invoke(authorizeAdminRoute("admin"), principalRequest);
  assert.equal(principalStatsAccess.nextCalled, true);
  assert.equal(adminStatsAccess.status, 403);
});

test("Department Head receives only scoped complaint management permissions", async () => {
  reset();
  roleDocuments = [
    { name: "department_head", isActive: true, permissions: ["complaints:read", "complaints:department_oversight", "complaints:assign", "complaints:resolve"] },
    { name: "student", isActive: true, permissions: ["complaints:read", "complaints:create"] },
    { name: "principal", isActive: true, permissions: ["complaints:oversight", "complaints:assign", "complaints:resolve"] },
  ];
  const head = { user: { roles: ["department_head"] } };
  const student = { user: { roles: ["student"] } };
  const principal = { user: { roles: ["principal"] } };

  assert.equal((await invoke(requirePermission("complaints:assign"), head)).nextCalled, true);
  assert.equal((await invoke(requirePermission("complaints:resolve"), head)).nextCalled, true);
  assert.equal((await invoke(requirePermission("complaints:assign"), student)).status, 403);
  assert.equal((await invoke(requirePermission("complaints:resolve"), student)).status, 403);
  assert.equal((await invoke(requirePermission("complaints:assign"), principal)).nextCalled, true);
  assert.equal((await invoke(requirePermission("complaints:resolve"), principal)).nextCalled, true);
});

test("event permissions preserve Coordinator, Principal and canonical Admin boundaries", async () => {
  reset();
  roleDocuments = [
    { name: "event_coordinator", isActive: true, permissions: ["events:read", "events:create", "events:update", "events:delete"] },
    { name: "principal", isActive: true, permissions: ["events:read", "events:approve"] },
    admin(),
  ];
  assert.equal((await invoke(requirePermission("events:update"), { user: { roles: ["event_coordinator"] } })).nextCalled, true);
  assert.equal((await invoke(requirePermission("events:approve"), { user: { roles: ["event_coordinator"] } })).status, 403);
  assert.equal((await invoke(requirePermission("events:approve"), { user: { roles: ["principal"] } })).nextCalled, true);
  assert.equal((await invoke(requirePermission("events:update"), { user: { roles: ["principal"] } })).status, 403);
  assert.equal((await invoke(requirePermission("events:delete"), { user: { roles: ["admin"] } })).nextCalled, true);
});

test("audit-log retrieval permission is limited to explicitly authorized roles", async () => {
  reset();
  roleDocuments = [
    { name: "principal", isActive: true, permissions: ["dashboard:read"] },
    admin(),
  ];
  assert.equal((await invoke(requirePermission("audit_logs:read"), { user: { roles: ["principal"] } })).status, 403);
  assert.equal((await invoke(requirePermission("audit_logs:read"), { user: { roles: ["admin"] } })).nextCalled, true);
});

test("Principal dashboard returns only institution-wide aggregate counts", async () => {
  const res = await invokeController(getPrincipalDashboardStats, { user: { roles: ["principal"] } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data, { totalStudents: 42, activeStaff: 8, activeDepartments: 3 });
  assert.equal(Object.hasOwn(res.body.data, "totalUsers"), false);
});

test("an admin role string without a verified canonical record grants no Admin access", async () => {
  reset();
  const permissionResult = await invoke(requirePermission("settings:update"), { user: { roles: ["admin"] } });
  const roleResult = await invoke(authorizeAdminRoute("admin"), { user: { roles: ["admin"] } });
  assert.equal(permissionResult.status, 403);
  assert.equal(roleResult.status, 403);
});

test("custom role schema rejects wildcard while allowing explicit permissions", async () => {
  const customWildcard = new Role({ name: "custom_role", label: "Custom", isSystem: false, permissions: ["*"] });
  await assert.rejects(customWildcard.validate(), /Invalid or duplicate permissions/);
  const customExplicit = new Role({ name: "custom_role", label: "Custom", isSystem: false, permissions: ["settings:read"] });
  await assert.doesNotReject(customExplicit.validate());
});

test("authorization ignores wildcard on a custom role and accepts its explicit grants", async () => {
  reset(); roleDocuments = [{ name: "custom_role", isActive: true, permissions: ["*"] }];
  let result = await invoke(requirePermission("settings:update"), { user: { roles: ["custom_role"] } });
  assert.equal(result.status, 403);
  roleDocuments[0].permissions = ["settings:update"];
  result = await invoke(requirePermission("settings:update"), { user: { roles: ["custom_role"] } });
  assert.equal(result.nextCalled, true);
});

test("multiple assigned roles combine only active explicit permissions", async () => {
  reset(); roleDocuments = [
    { name: "inactive_role", isActive: false, permissions: ["settings:update"] },
    { name: "active_role", isActive: true, permissions: ["settings:read"] },
  ];
  let result = await invoke(requirePermission("settings:update"), { user: { roles: ["inactive_role", "active_role"] } });
  assert.equal(result.status, 403);
  roleDocuments[1].permissions.push("settings:update");
  result = await invoke(requirePermission("settings:update"), { user: { roles: ["inactive_role", "active_role"] } });
  assert.equal(result.nextCalled, true);
});

test("inactive custom role does not authorize", async () => {
  reset(); roleDocuments = [{ name: "custom_role", isActive: false, permissions: ["settings:update"] }];
  const result = await invoke(requirePermission("settings:update"), { user: { roles: ["custom_role"] } });
  assert.equal(result.status, 403);
});

test("expired JWT is rejected before user lookup", async () => {
  reset();
  const secret = "authorization-test-secret";
  process.env.JWT_SECRET = secret;
  const token = jwt.sign({ sub: "user-1", roles: ["admin"], tokenVersion: 0, iss: "fixloop-api", aud: "fixloop-client", exp: Math.floor(Date.now() / 1000) - 10 }, secret);
  const oldError = console.error;
  console.error = () => {};
  try {
    const result = await invoke(authenticateUser, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(result.status, 401);
    assert.equal(result.nextCalled, false);
    assert.equal(userDocument, null);
  } finally { console.error = oldError; }
});

test("role creation rejects Admin identifier before writing", async () => {
  reset();
  const res = await invokeController(permissionController.createRole, { body: { name: "admin", label: "Admin", permissions: ["*"] } });
  assert.equal(res.statusCode, 403);
  assert.equal(createRoleCalls, 0);
});

test("user without role-management permission cannot reach role creation", async () => {
  reset();
  roleDocuments = [{ name: "student", isActive: true, permissions: ["dashboard:read"] }];
  const result = await invoke(requirePermission("users:manage_roles"), { user: { roles: ["student"] } });
  if (result.nextCalled) {
    await permissionController.createRole({ body: { name: "custom_role", label: "Custom", permissions: [] } }, response());
  }
  assert.equal(result.status, 403);
  assert.equal(createRoleCalls, 0);
});

test("role identifier and system status cannot be changed through details endpoint", async () => {
  reset();
  savedRole = { _id: { toString: () => "0123456789abcdef01234567" }, name: "custom_role", label: "Custom", description: "", isSystem: false, permissions: [], isActive: true, save: async () => { throw new Error("should not save"); } };
  const res = await invokeController(permissionController.updateRole, {
    params: { roleId: "0123456789abcdef01234567" },
    body: { name: "admin", isSystem: true, label: "Admin", description: "" },
  });
  assert.equal(res.statusCode, 400);
  assert.equal(savedRole.name, "custom_role");
  assert.equal(Role.schema.path("name").options.immutable, true);
  assert.equal(Role.schema.path("isSystem").options.immutable, true);
});

test("current-user permissions returns wildcard only for active canonical Admin", async () => {
  reset();
  let res = await invokeController(permissionController.getMyPermissions, { user: { roles: ["admin"] } });
  assert.deepEqual(res.body.data.permissions, []);
  roleDocuments = [admin(false)];
  res = await invokeController(permissionController.getMyPermissions, { user: { roles: ["admin"] } });
  assert.deepEqual(res.body.data.permissions, []);
  roleDocuments = [admin()];
  res = await invokeController(permissionController.getMyPermissions, { user: { roles: ["admin"] } });
  assert.deepEqual(res.body.data.permissions, ["*"]);
  roleDocuments = [{ name: "custom_role", isActive: true, permissions: ["*", "settings:read"] }];
  res = await invokeController(permissionController.getMyPermissions, { user: { roles: ["custom_role"] } });
  assert.deepEqual(res.body.data.permissions, ["settings:read"]);
});
