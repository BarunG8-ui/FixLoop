const test = require("node:test");
const assert = require("node:assert/strict");
const { addWorkingDays } = require("../src/services/complaintConfiguration.service");

test("complaint SLA working days skip weekends and configured holidays", () => {
  const friday = new Date("2026-12-11T12:00:00.000Z");
  const due = addWorkingDays(friday, 2, [new Date("2026-12-14T00:00:00.000Z")]);
  assert.equal(due.toISOString(), "2026-12-16T12:00:00.000Z");
});

test("complaint reminder lead time can be calculated backwards across weekends", () => {
  const monday = new Date("2026-12-14T12:00:00.000Z");
  assert.equal(addWorkingDays(monday, -1).toISOString(), "2026-12-11T12:00:00.000Z");
});
