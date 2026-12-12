# Department API integration tests

The Department API integration test uses a dedicated MongoDB test URI. It does not read `MONGODB_URI` or load `backend/.env`.

## Safe database setup

Use a separate local MongoDB process and data directory for integration testing. These commands bind it to loopback on port `27018`; they do not use the application's usual local port or its `fixloop_db` database.

In terminal 1:

```sh
mkdir -p /tmp/fixloop-mongodb-test-data
mongod --dbpath /tmp/fixloop-mongodb-test-data --port 27018 --bind_ip 127.0.0.1
```

Leave that process running while testing. In terminal 2, from the repository:

```sh
cd /Users/barunkumargupta/Desktop/FixLoop/backend
MONGODB_TEST_URI='mongodb://127.0.0.1:27018/fixloop_test' \
DEPARTMENT_INTEGRATION=1 \
node --test tests/departmentApi.integration.test.js tests/departmentTestDatabase.test.js
```

To run the full backend suite with Department integration coverage enabled:

```sh
cd /Users/barunkumargupta/Desktop/FixLoop/backend
MONGODB_TEST_URI='mongodb://127.0.0.1:27018/fixloop_test' \
DEPARTMENT_INTEGRATION=1 \
npm test
```

The required URI shape is `mongodb://[optional-user:password@]host[:port]/<database>` or `mongodb+srv://.../<database>`. The database path must explicitly contain a whole `test` segment, such as `fixloop_test`, `fixloop-test`, or `test_fixloop`. The integration test rejects an absent database path, `fixloop_db`, a `dbName` query override, and unsupported URI schemes before connecting. Use `MONGODB_TEST_URI`; do not substitute `MONGODB_URI` or point the test URI at the application's database.

After validating the configured test database name, each run connects to a fresh uniquely named database such as `fixloop_test_department_it_a1b2c3d4e5f6_test`. It does not drop the database. The test tracks the IDs of its created users, roles, departments, quality audit, and attributable audit log entries, then deletes only those records during cleanup. All test accounts and roles live in that isolated database; no existing account or role needs to be changed.

Stop the dedicated MongoDB process with Ctrl+C after the test run. The test data directory is separate and can be retained for local reuse.
