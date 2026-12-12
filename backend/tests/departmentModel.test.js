const test = require("node:test");
const assert = require("node:assert/strict");
const Department = require("../src/models/Department");

test("department model requires a name and code and normalizes codes", async () => {
  const department = new Department({ name: "  Engineering  ", code: " eng " });
  await department.validate();
  assert.equal(department.name, "Engineering");
  assert.equal(department.code, "ENG");
});

test("department model rejects invalid status values", async () => {
  const department = new Department({ name: "Engineering", code: "ENG", status: "pending" });
  await assert.rejects(department.validate(), (error) => Boolean(error.errors.status));
});

test("department name and code have unique database indexes", () => {
  const indexes = Department.schema.indexes();
  assert.equal(indexes.some(([fields, options]) => fields.name === 1 && options.unique), true);
  assert.equal(indexes.some(([fields, options]) => fields.code === 1 && options.unique), true);
});
