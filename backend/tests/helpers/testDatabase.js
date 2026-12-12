const parseExplicitTestDatabase = (uri) => {
  if (typeof uri !== "string" || !uri.trim()) {
    throw new Error("MONGODB_TEST_URI must be a MongoDB URI with an explicit test database name.");
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("MONGODB_TEST_URI must be a valid MongoDB URI with an explicit test database name.");
  }

  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("MONGODB_TEST_URI must use mongodb:// or mongodb+srv://.");
  }
  if (parsed.searchParams.has("dbName")) {
    throw new Error("MONGODB_TEST_URI must identify its database in the URI path, not a dbName option.");
  }

  let databaseName;
  try {
    databaseName = decodeURIComponent(parsed.pathname.slice(1));
  } catch {
    throw new Error("MONGODB_TEST_URI contains an invalid database name.");
  }

  if (!databaseName || /[\\/."$*<>:|?]/.test(databaseName) || !/(^|[_-])test($|[_-])/i.test(databaseName)) {
    throw new Error("MONGODB_TEST_URI database name must explicitly contain a test segment (for example, fixloop_test).");
  }

  return databaseName;
};

const isolatedDatabaseName = (uri, runId) => {
  const baseName = parseExplicitTestDatabase(uri);
  const safeRunId = String(runId || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 24);
  if (!safeRunId) throw new Error("A unique test run ID is required for database isolation.");
  return `${baseName.slice(0, 32)}_${safeRunId}_test`;
};

module.exports = { parseExplicitTestDatabase, isolatedDatabaseName };
