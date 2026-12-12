// Isolated MongoDB API coverage. Requires a dedicated MONGODB_TEST_URI whose
// database path explicitly contains a test segment; never uses MONGODB_URI.
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const { isolatedDatabaseName } = require("./helpers/testDatabase");

test("events and announcements APIs enforce workflow, RBAC and audience targeting", { skip: process.env.EVENTS_INTEGRATION !== "1" }, async () => {
  const uri = process.env.MONGODB_TEST_URI;
  assert.ok(uri, "MONGODB_TEST_URI is required; regular MONGODB_URI is not used");
  const tag = `events_it_${crypto.randomBytes(6).toString("hex")}`;
  const dbName = isolatedDatabaseName(uri, tag);
  const secret = crypto.randomBytes(48).toString("hex");
  process.env.JWT_SECRET = secret;

  const Role = require("../src/models/Role");
  const User = require("../src/models/User");
  const Department = require("../src/models/Department");
  const Event = require("../src/models/Event");
  const Announcement = require("../src/models/Announcement");
  const AuditLog = require("../src/models/AuditLog");
  const { ROLE_PERMISSIONS } = require("../src/config/permissions");
  const app = require("../src/app");
  const roleIds = [];
  const userIds = [];
  const departmentIds = [];
  const eventIds = [];
  const announcementIds = [];
  let server;

  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  server = app.listen(0, "127.0.0.1");
  const origin = await new Promise((resolve) => server.once("listening", () => resolve(`http://127.0.0.1:${server.address().port}`)));
  const addRole = async (name) => {
    const role = await Role.create({ name, label: `Integration ${name}`, isSystem: true, isActive: true, permissions: ROLE_PERMISSIONS[name] });
    roleIds.push(role._id); return role;
  };
  const addUser = async (suffix, roles, department = null) => {
    const user = await User.create({ firstName: "Events", lastName: suffix, email: `${tag}_${suffix}@example.invalid`, password: "Events-test-only-42!", emailVerified: true, roles, accountStatus: "active", department });
    userIds.push(user._id); return user;
  };
  const token = (user) => jwt.sign({ roles: user.roles, tokenVersion: user.tokenVersion ?? 0 }, secret, { subject: user._id.toString(), expiresIn: "10m", issuer: "fixloop-api", audience: "fixloop-client", algorithm: "HS256" });
  const call = (path, user, method = "GET", body) => fetch(`${origin}${path}`, { method, headers: { ...(user ? { authorization: `Bearer ${token(user)}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const eventPayload = (title) => ({ title, description: "An isolated test event with enough detail.", category: "academic", venue: "Test Hall", startDate: "2032-04-12", endDate: "2032-04-12", startTime: "10:00", endTime: "11:00" });
  const createEvent = async (user, payload) => {
    const response = await call("/api/events", user, "POST", payload);
    const body = await response.json();
    if (response.status === 201) eventIds.push(body.data.event._id);
    return { response, body };
  };
  const createAnnouncement = async (user, payload) => {
    const response = await call("/api/announcements", user, "POST", payload);
    const body = await response.json();
    if (response.status === 201) announcementIds.push(body.data.announcement._id);
    return { response, body };
  };

  try {
    await addRole("admin"); await addRole("event_coordinator"); await addRole("principal"); await addRole("student"); await addRole("teacher"); await addRole("staff");
    for (const roleName of Object.keys(ROLE_PERMISSIONS)) {
      const permissions = ROLE_PERMISSIONS[roleName];
      assert.ok(roleName === "admin" || !permissions.includes("*"), `${roleName} must not have wildcard permissions`);
    }
    for (const roleName of ["student", "teacher", "staff", "department_head", "principal", "event_coordinator", "anti_ragging_council", "sqa_officer"]) {
      assert.ok(ROLE_PERMISSIONS[roleName].includes("announcements:read"), `${roleName} can read announcements`);
    }
    assert.ok(ROLE_PERMISSIONS.principal.includes("announcements:publish"));
    assert.ok(ROLE_PERMISSIONS.event_coordinator.includes("announcements:create"));
    assert.ok(!ROLE_PERMISSIONS.event_coordinator.includes("announcements:publish"));
    const department = await Department.create({ name: `${tag} Department`, code: tag.slice(-8).toUpperCase() });
    departmentIds.push(department._id);
    const otherDepartment = await Department.create({ name: `${tag} Other`, code: `${tag.slice(-6).toUpperCase()}X` });
    departmentIds.push(otherDepartment._id);
    const admin = await addUser("admin", ["admin"]);
    const coordinator = await addUser("coordinator", ["event_coordinator"]);
    const principal = await addUser("principal", ["principal"]);
    const student = await addUser("student", ["student"], department._id);
    const otherStudent = await addUser("other_student", ["student"], otherDepartment._id);
    const teacher = await addUser("teacher", ["teacher"]);
    const staff = await addUser("staff", ["staff"]);

    let result = await createEvent(coordinator, eventPayload("Approval test event"));
    assert.equal(result.response.status, 201, "coordinator can create a draft event");
    const eventId = result.body.data.event._id;
    let response = await call(`/api/events/${eventId}/submit`, coordinator, "PATCH");
    assert.equal(response.status, 200, "creator can submit event");
    response = await call(`/api/events/${eventId}/submit`, coordinator, "PATCH");
    assert.equal(response.status, 400, "duplicate submission is rejected");
    response = await call(`/api/events/${eventId}/approve`, coordinator, "PATCH");
    assert.equal(response.status, 403, "coordinator cannot approve events");
    response = await call(`/api/events/${eventId}/approve`, principal, "PATCH");
    assert.equal(response.status, 200, "Principal can approve and publish");
    response = await call(`/api/events/${eventId}`, student);
    assert.equal(response.status, 200, "published event is visible to event readers");

    result = await createEvent(coordinator, eventPayload("Rejection test event"));
    assert.equal(result.response.status, 201);
    const rejectId = result.body.data.event._id;
    response = await call(`/api/events/${rejectId}/submit`, coordinator, "PATCH");
    assert.equal(response.status, 200);
    response = await call(`/api/events/${rejectId}/reject`, principal, "PATCH", { reason: "  " });
    assert.equal(response.status, 400, "rejection reason is required");
    response = await call(`/api/events/${rejectId}/reject`, principal, "PATCH", { reason: "Please include the organizer details." });
    assert.equal(response.status, 200, "Principal can reject with a reason");
    response = await call(`/api/events/${rejectId}`, coordinator, "PUT", { title: "Corrected rejection test event" });
    assert.equal(response.status, 200, "creator can correct a rejected event");
    response = await call(`/api/events/${rejectId}/submit`, coordinator, "PATCH");
    assert.equal(response.status, 200, "rejected event can be resubmitted");
    response = await call(`/api/events/${rejectId}/approve`, principal, "PATCH");
    assert.equal(response.status, 200, "corrected and resubmitted event can be approved");

    result = await createEvent(coordinator, { ...eventPayload("Invalid date event"), startDate: "2032-04-13", endDate: "2032-04-12" });
    assert.equal(result.response.status, 400, "end date before start date is rejected");
    result = await createEvent(staff, eventPayload("Unauthorized event"));
    assert.equal(result.response.status, 403, "staff without event-create permission is denied");
    response = await call("/api/events", null);
    assert.equal(response.status, 401, "event endpoints require authentication");
    response = await call("/api/events", admin);
    assert.equal(response.status, 200, "canonical Admin can read the management event list");
    result = await createEvent(admin, eventPayload("Admin-owned draft"));
    assert.equal(result.response.status, 201);
    response = await call(`/api/events/${result.body.data.event._id}/submit`, coordinator, "PATCH");
    assert.equal(response.status, 403, "coordinator cannot submit another user's event");
    response = await call(`/api/events/${result.body.data.event._id}`, coordinator, "PUT", { title: "Unauthorized edit" });
    assert.equal(response.status, 403, "coordinator cannot edit another user's event");
    const studentList = await (await call("/api/events", student)).json();
    assert.ok(studentList.data.events.every((event) => ["published", "ongoing"].includes(event.status)), "read-only users only receive public events");
    assert.equal((await Event.countDocuments({ createdBy: coordinator._id })).valueOf(), 2, "failed submissions do not create duplicate records");

    const ownedDraft = await createAnnouncement(coordinator, { title: "Coordinator draft", message: "A draft owned by the coordinator." });
    assert.equal(ownedDraft.response.status, 201, "coordinator can create announcement draft");
    const draftId = ownedDraft.body.data.announcement._id;
    response = await call(`/api/announcements/${draftId}`, coordinator, "PUT", { title: "Edited coordinator draft", message: "Edited before publishing." });
    assert.equal(response.status, 200, "announcement creator can edit own draft");
    response = await call(`/api/announcements/${draftId}`, teacher, "PUT", { title: "Unauthorized edit", message: "Should fail." });
    assert.equal(response.status, 403, "another reader cannot edit the draft");
    response = await call(`/api/announcements/${draftId}`, teacher, "DELETE");
    assert.equal(response.status, 403, "another reader cannot delete the draft");
    response = await call(`/api/announcements/${draftId}`, coordinator, "DELETE");
    assert.equal(response.status, 200, "announcement creator can delete own draft");
    announcementIds.pop();

    const targeted = await createAnnouncement(principal, { title: "Student department update", message: "Only students in this department should see this.", audienceRoles: ["student"], department: department._id });
    assert.equal(targeted.response.status, 201);
    const announcementId = targeted.body.data.announcement._id;
    response = await call(`/api/announcements/${announcementId}/publish`, coordinator, "PATCH");
    assert.equal(response.status, 403, "coordinator without publish permission cannot publish");
    response = await call(`/api/announcements/${announcementId}/publish`, principal, "PATCH");
    assert.equal(response.status, 200, "Principal can publish authorized announcement");
    response = await call(`/api/announcements/${announcementId}/publish`, principal, "PATCH");
    assert.equal(response.status, 409, "duplicate publish is rejected");
    const matching = await (await call("/api/announcements/active", student)).json();
    assert.ok(matching.data.announcements.some((item) => item._id === announcementId));
    const otherAudience = await (await call("/api/announcements/active", otherStudent)).json();
    assert.ok(!otherAudience.data.announcements.some((item) => item._id === announcementId), "department targeting excludes other departments");
    const wrongRole = await (await call("/api/announcements/active", teacher)).json();
    assert.ok(!wrongRole.data.announcements.some((item) => item._id === announcementId), "role targeting excludes other roles");
    response = await call("/api/announcements", teacher, "POST", { title: "Unauthorized", message: "Cannot create" });
    assert.equal(response.status, 403, "unauthorized publishing workflow is protected");
    response = await call("/api/announcements/active", null);
    assert.equal(response.status, 401, "announcement feed requires authentication");
    response = await call("/api/announcements/active", admin);
    assert.equal(response.status, 200, "canonical Admin can view active announcements");
    response = await call("/api/announcements", admin);
    assert.equal(response.status, 200, "canonical Admin can read announcement management data");
    const teacherList = await (await call("/api/announcements?status=draft", teacher)).json();
    assert.ok(teacherList.data.announcements.every((item) => item.createdBy?._id === teacher._id.toString()), "ordinary readers cannot access other users' drafts");
  } finally {
    if (userIds.length) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await AuditLog.deleteMany({ "actor.userId": { $in: userIds } });
    }
    if (announcementIds.length) await Announcement.deleteMany({ _id: { $in: announcementIds } });
    if (eventIds.length) await Event.deleteMany({ _id: { $in: eventIds } });
    if (departmentIds.length) await Department.deleteMany({ _id: { $in: departmentIds } });
    if (userIds.length) await User.deleteMany({ _id: { $in: userIds } });
    if (roleIds.length) await Role.deleteMany({ _id: { $in: roleIds } });
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
