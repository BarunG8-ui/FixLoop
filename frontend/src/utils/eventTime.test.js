import test from "node:test";
import assert from "node:assert/strict";
import { isEndTimeAfterStart, toEventTime } from "./eventTime.js";

test("normalizes 12-hour legacy event times to native input format", () => {
  assert.equal(toEventTime("09:30 AM"), "09:30");
  assert.equal(toEventTime("03:30 PM"), "15:30");
  assert.equal(toEventTime("12:00 AM"), "00:00");
  assert.equal(toEventTime("12:00 PM"), "12:00");
});

test("preserves valid 24-hour times and rejects invalid values", () => {
  assert.equal(toEventTime("09:30"), "09:30");
  assert.equal(toEventTime("15:30:00"), "15:30");
  assert.equal(toEventTime("24:00"), "");
  assert.equal(toEventTime("9:30 AM junk"), "");
  assert.equal(toEventTime(null), "");
});

test("checks that the end time is later than the start time", () => {
  assert.equal(isEndTimeAfterStart("09:30", "15:30"), true);
  assert.equal(isEndTimeAfterStart("09:30 AM", "03:30 PM"), true);
  assert.equal(isEndTimeAfterStart("15:30", "09:30"), false);
  assert.equal(isEndTimeAfterStart("09:30", "09:30"), false);
});
