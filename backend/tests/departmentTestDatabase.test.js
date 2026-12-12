const test = require("node:test");
const assert = require("node:assert/strict");
const { parseExplicitTestDatabase, isolatedDatabaseName } = require("./helpers/testDatabase");

test("test database guard accepts an explicitly named test database", () => {
  assert.equal(parseExplicitTestDatabase("mongodb://127.0.0.1:27017/fixloop_test"), "fixloop_test");
  assert.equal(isolatedDatabaseName("mongodb://127.0.0.1:27017/fixloop_test", "department_it_ab12"), "fixloop_test_department_it_ab12_test");
});

test("test database guard rejects the regular development database", () => {
  assert.throws(() => isolatedDatabaseName("mongodb://127.0.0.1:27017/fixloop_db", "department_it_ab12"), /must explicitly contain a test segment/);
});

test("test database guard requires one explicit URI database path", () => {
  assert.throws(() => parseExplicitTestDatabase("mongodb://127.0.0.1:27017/"), /must explicitly contain a test segment/);
  assert.throws(() => parseExplicitTestDatabase("mongodb://127.0.0.1:27017/fixloop_test?dbName=fixloop_db"), /not a dbName option/);
});
