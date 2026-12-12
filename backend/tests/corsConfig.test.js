const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_CLIENT_ORIGIN, getAllowedOrigins, getPrimaryClientUrl } = require("../src/config/cors");

test("getAllowedOrigins falls back to default localhost origin when unset or blank", () => {
  assert.deepEqual(getAllowedOrigins(undefined), [DEFAULT_CLIENT_ORIGIN]);
  assert.deepEqual(getAllowedOrigins("   "), [DEFAULT_CLIENT_ORIGIN]);
});

test("getAllowedOrigins normalizes trailing slashes and supports comma-separated origins", () => {
  assert.deepEqual(
    getAllowedOrigins(" https://fixloop.vercel.app/ , https://preview.fixloop.vercel.app/// "),
    ["https://fixloop.vercel.app", "https://preview.fixloop.vercel.app"]
  );
});

test("getPrimaryClientUrl returns null when unset or blank and selects first normalized origin", () => {
  assert.equal(getPrimaryClientUrl(undefined), null);
  assert.equal(getPrimaryClientUrl("   "), null);
  assert.equal(
    getPrimaryClientUrl(" https://fixloop.vercel.app/ , https://preview.fixloop.vercel.app/// "),
    "https://fixloop.vercel.app"
  );
});
