const test = require("node:test");
const assert = require("node:assert/strict");
const Complaint = require("../src/models/Complaint");

test("complaint lifecycle and stakeholder fields remain additive and optional", () => {
  assert.ok(Complaint.COMPLAINT_STATUSES.includes("awaiting_clarification"));
  assert.ok(Complaint.COMPLAINT_STATUSES.includes("closed"));
  for (const field of ["stakeholderCategory", "incidentDate", "location", "requestedResolution", "lastUserReminderAt"]) {
    assert.ok(Complaint.schema.path(field), `${field} must exist on the existing complaint model`);
    assert.notEqual(Complaint.schema.path(field).isRequired, true, `${field} must remain optional for old records`);
  }
});
