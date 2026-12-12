# Events and announcements integration testing

The API integration test requires an explicitly named test database through `MONGODB_TEST_URI`. It will reject the regular `fixloop_db` name before connecting. Each run connects to a unique derived database and removes only test-created users, roles, departments, events, announcements, and their audit entries.

For a dedicated local MongoDB process, start one in a separate terminal:

```sh
mkdir -p /tmp/fixloop-events-announcements-mongo-test
mongod --dbpath /tmp/fixloop-events-announcements-mongo-test --port 27018 --bind_ip 127.0.0.1
```

Then run the isolated API test:

```sh
cd /Users/barunkumargupta/Desktop/FixLoop/backend
MONGODB_TEST_URI='mongodb://127.0.0.1:27018/fixloop_test' \
EVENTS_INTEGRATION=1 \
node --test tests/eventAnnouncementApi.integration.test.js
```

Run the complete backend suite with this integration test enabled:

```sh
cd /Users/barunkumargupta/Desktop/FixLoop/backend
MONGODB_TEST_URI='mongodb://127.0.0.1:27018/fixloop_test' \
EVENTS_INTEGRATION=1 \
npm test
```

Use a MongoDB URI in the form `mongodb://[optional-user:password@]host[:port]/<database>` or `mongodb+srv://.../<database>`. The database name must include a whole `test` segment (`fixloop_test`, for example). Do not use `MONGODB_URI`, `.env`'s application database, or `fixloop_db`. The integration test does not load the backend `.env` file.

The test creates only test accounts and marks their email addresses verified for authenticated API calls. It does not alter existing users or roles. The database role fixtures are created from the repository's permission configuration and deleted by ID at cleanup. Stop the dedicated `mongod` with Ctrl+C after testing.
