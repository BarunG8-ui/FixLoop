// Isolated MongoDB/API coverage. Opt in with DEPARTMENT_INTEGRATION=1 and
// MONGODB_TEST_URI. Every run uses a new database and cleans only its records.
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const { isolatedDatabaseName } = require("./helpers/testDatabase");

test("department management integration: CRUD, assignment, staff mapping and RBAC", {
  skip: process.env.DEPARTMENT_INTEGRATION !== "1",
}, async () => {
  const uri = process.env.MONGODB_TEST_URI;
  assert.ok(uri, "MONGODB_TEST_URI is required; regular MONGODB_URI is deliberately not used");
  const tag = `department_it_${crypto.randomBytes(6).toString("hex")}`;
  const dbName = isolatedDatabaseName(uri, tag);
  const testSecret = crypto.randomBytes(48).toString("hex");
  process.env.JWT_SECRET = testSecret;

  const Role = require("../src/models/Role");
  const User = require("../src/models/User");
  const Department = require("../src/models/Department");
  const QualityAudit = require("../src/models/QualityAudit");
  const { ROLE_PERMISSIONS } = require("../src/config/permissions");
  const app = require("../src/app");
  const createdRoleIds = [];
  const createdUserIds = [];
  const createdDepartmentIds = [];
  const createdAuditIds = [];
  const AuditLog = require("../src/models/AuditLog");
  let server;

  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  server = app.listen(0, "127.0.0.1");
  const origin = await new Promise((resolve) => server.once("listening", () => resolve(`http://127.0.0.1:${server.address().port}`)));

  const addRole = async (name, permissions) => {
    const role = await Role.create({ name, label: `Integration ${name}`, isSystem: true, isActive: true, permissions });
    createdRoleIds.push(role._id);
    return role;
  };
  const addUser = async (suffix, roles, accountStatus = "active", department = null) => {
    const user = await User.create({ firstName: "Dept", lastName: suffix, email: `${tag}_${suffix}@example.invalid`, password: "Department-test-only-42!", roles, accountStatus, department });
    createdUserIds.push(user._id);
    return user;
  };
  const token = (user) => jwt.sign({ roles: user.roles, tokenVersion: user.tokenVersion ?? 0 }, testSecret, { subject: user._id.toString(), expiresIn: "10m", issuer: "fixloop-api", audience: "fixloop-client", algorithm: "HS256" });
  const call = (path, user, method = "GET", body) => fetch(`${origin}${path}`, {
    method,
    headers: { ...(user ? { authorization: `Bearer ${token(user)}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const newDepartment = async (admin, name, code, head = null) => {
    const response = await call("/api/departments", admin, "POST", { name, code, head });
    const body = await response.json();
    if (response.status === 201) createdDepartmentIds.push(body.data._id);
    return { response, body };
  };

  try {
    await addRole("admin", ["*"]);
    await addRole("department_head", ROLE_PERMISSIONS.department_head);
    await addRole("staff", ROLE_PERMISSIONS.staff);
    await addRole("student", ROLE_PERMISSIONS.student);
    const admin = await addUser("admin", ["admin"]);
    const headA = await addUser("head_a", ["department_head"]);
    const headB = await addUser("head_b", ["department_head"]);
    const inactiveHead = await addUser("inactive_head", ["department_head"], "suspended");
    const pendingHead = await addUser("pending_head", ["department_head"], "pending");
    const student = await addUser("student", ["student"]);
    const staff = await addUser("staff", ["staff"]);

    const first = await newDepartment(admin, "Engineering", "ENG", headA._id);
    assert.equal(first.response.status, 201, "active eligible Department Head can be assigned");
    const firstId = first.body.data._id;
    const second = await newDepartment(admin, "Sciences", "SCI", headB._id);
    assert.equal(second.response.status, 201);
    const secondId = second.body.data._id;

    for (const [head, label] of [[inactiveHead, "inactive"], [pendingHead, "pending"]]) {
      const result = await newDepartment(admin, `Rejected ${label}`, `R${label.toUpperCase()}`, head._id);
      assert.equal(result.response.status, 400, `${label} head must be rejected`);
    }
    let response = await call(`/api/departments/${secondId}`, admin, "PUT", { head: headA._id });
    assert.equal(response.status, 400, "head already assigned elsewhere is rejected");
    response = await call(`/api/departments/${firstId}`, admin, "PUT", { head: null });
    assert.equal(response.status, 200, "authorized head removal permits reassignment");
    response = await call(`/api/departments/${secondId}`, admin, "PUT", { head: headA._id });
    assert.equal(response.status, 200, "authorized reassignment succeeds after release");

    assert.equal((await newDepartment(admin, "eNGINEERING", "ENG2")).response.status, 409, "case-insensitive duplicate name rejected");
    assert.equal((await newDepartment(admin, "Duplicate code", "eng")).response.status, 409, "case-insensitive duplicate code rejected");
    response = await call(`/api/departments/${firstId}`, admin, "PUT", { name: "sCIENCES" });
    assert.equal(response.status, 409, "case-insensitive duplicate name rejected on update");
    response = await call(`/api/departments/${firstId}`, admin, "PUT", { code: "sci" });
    assert.equal(response.status, 409, "case-insensitive duplicate code rejected on update");

    response = await call(`/api/departments/${firstId}`, headA);
    assert.equal(response.status, 403, "former head cannot read department after reassignment");
    response = await call(`/api/departments/${secondId}`, headA);
    assert.equal(response.status, 200, "Department Head can read assigned department");
    response = await call(`/api/departments/${firstId}`, headA, "PUT", { name: "Unauthorized change" });
    assert.equal(response.status, 403, "Department Head cannot modify department without permission");
    response = await call(`/api/departments/${firstId}`, student);
    assert.equal(response.status, 403, "student cannot access protected department endpoint");
    response = await call("/api/departments", staff);
    assert.equal(response.status, 403, "staff without department permission is denied");
    response = await call(`/api/departments/${firstId}/staff`, staff);
    assert.equal(response.status, 403, "staff without staff-read permission cannot access department staff listing");
    response = await call("/api/departments", admin);
    assert.equal(response.status, 200, "canonical Admin retains permitted access");
    response = await call("/api/departments?page=1&limit=1", admin);
    const paged = await response.json();
    assert.equal(paged.data.departments.length, 1);
    assert.equal(paged.data.pagination.limit, 1);

    response = await call(`/api/departments/${new mongoose.Types.ObjectId()}/staff`, admin);
    assert.equal(response.status, 404, "nonexistent department staff lookup rejected");
    response = await call("/api/staff", admin, "POST", { firstName: "Mapped", lastName: "Member", email: `${tag}_mapped@example.invalid`, password: "Department-test-only-42!", role: "staff", department: new mongoose.Types.ObjectId().toString() });
    assert.equal(response.status, 404, "nonexistent department assignment rejected");

    const createMapped = await call("/api/staff", admin, "POST", { firstName: "Mapped", lastName: "Member", email: `${tag}_mapped@example.invalid`, password: "Department-test-only-42!", role: "staff", department: firstId });
    assert.equal(createMapped.status, 201, "staff can be assigned during creation");
    const mapped = (await createMapped.json()).data.staff;
    createdUserIds.push(mapped._id);

    const createScoped = await call("/api/staff", admin, "POST", { firstName: "Scoped", lastName: "Member", email: `${tag}_scoped@example.invalid`, password: "Department-test-only-42!", role: "teacher", department: secondId });
    assert.equal(createScoped.status, 201);
    const scoped = (await createScoped.json()).data.staff;
    createdUserIds.push(scoped._id);

    response = await call("/api/staff", headA);
    const headStaff = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(headStaff.data.staff.map((member) => member._id), [scoped._id], "Department Head staff listing is restricted to the assigned department");
    assert.equal(headStaff.data.statistics.total, 1, "Department Head statistics are restricted to the assigned department");
    assert.equal((await call(`/api/staff?department=${firstId}`, headA)).status, 403, "Department Head cannot filter into another department");
    assert.equal((await call(`/api/staff/${mapped._id}`, headA)).status, 404, "Department Head cannot open staff details from another department");
    assert.equal((await call(`/api/staff/${scoped._id}`, headA)).status, 200, "Department Head can open staff details in the assigned department");

    const emptyStaff = await call(`/api/departments/${secondId}/staff`, admin);
    assert.deepEqual((await emptyStaff.json()).data, [], "empty staff mapping returns an empty list");
    const firstStaff = await call(`/api/departments/${firstId}/staff`, admin);
    assert.equal((await firstStaff.json()).data[0]._id, mapped._id, "department staff listing returns mapped staff");
    response = await call(`/api/staff/${mapped._id}`, admin, "PATCH", { department: secondId });
    assert.equal(response.status, 200, "staff reassignment succeeds");
    response = await call(`/api/staff/${mapped._id}`, admin, "PATCH", { department: "not-an-object-id" });
    assert.equal(response.status, 400, "malformed department assignment is rejected");

    const inactiveDepartment = await newDepartment(admin, "Inactive Dept", "INACT");
    assert.equal(inactiveDepartment.response.status, 201);
    const inactiveId = inactiveDepartment.body.data._id;
    response = await call(`/api/departments/${inactiveId}`, admin, "PUT", { status: "inactive" });
    assert.equal(response.status, 200);
    response = await call(`/api/staff/${mapped._id}`, admin, "PATCH", { department: inactiveId });
    assert.equal(response.status, 400, "inactive department assignment is rejected");

    const audit = await QualityAudit.create({ title: "Linked deletion guard", scope: "Integration test", department: firstId, createdBy: admin._id });
    createdAuditIds.push(audit._id);
    response = await call(`/api/departments/${firstId}`, admin, "DELETE");
    assert.equal(response.status, 409, "department linked to a quality audit cannot be deleted");
  } finally {
    // The app writes audit events after successful API mutations. Remove only
    // entries attributed to test-created users in this isolated test database.
    if (createdUserIds.length) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await AuditLog.deleteMany({ "actor.userId": { $in: createdUserIds } });
    }
    if (createdAuditIds.length) await QualityAudit.deleteMany({ _id: { $in: createdAuditIds } });
    if (createdDepartmentIds.length) await Department.deleteMany({ _id: { $in: createdDepartmentIds } });
    if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
    if (createdRoleIds.length) await Role.deleteMany({ _id: { $in: createdRoleIds } });
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
