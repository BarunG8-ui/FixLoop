import test from "node:test";
import assert from "node:assert/strict";
import {
  arePasswordsEqual,
  getRegistrationPasswordValidation,
  updateRegistrationField,
} from "./passwordConfirmation.js";

test("accepts identical passwords and validates length independently", () => {
  assert.deepEqual(getRegistrationPasswordValidation("CampusPass1!", "CampusPass1!"), {
    lengthValid: true,
    matches: true,
  });
});

test("rejects different and case-different strings", () => {
  assert.equal(arePasswordsEqual("CampusPass1!", "CampusPass2!"), false);
  assert.equal(arePasswordsEqual("CampusPass1!", "campusPass1!"), false);
});

test("empty values can match while failing the separate length check", () => {
  assert.deepEqual(getRegistrationPasswordValidation("", ""), {
    lengthValid: false,
    matches: true,
  });
});

test("compares special characters and whitespace without normalization", () => {
  assert.equal(arePasswordsEqual("P@ss!word#1", "P@ss!word#1"), true);
  assert.equal(arePasswordsEqual(" Password1 ", " Password1 "), true);
  assert.equal(arePasswordsEqual(" Password1 ", "Password1"), false);
  assert.equal(arePasswordsEqual("Password1 ", " Password1"), false);
});

test("updating either controlled field recalculates the mismatch from current values", () => {
  const initial = { password: "firstPass1!", confirmPassword: "otherPass2!" };
  assert.equal(arePasswordsEqual(initial.password, initial.confirmPassword), false);

  const passwordEdited = updateRegistrationField(initial, "password", "otherPass2!");
  assert.equal(arePasswordsEqual(passwordEdited.password, passwordEdited.confirmPassword), true);

  const confirmationEdited = updateRegistrationField(initial, "confirmPassword", "firstPass1!");
  assert.equal(arePasswordsEqual(confirmationEdited.password, confirmationEdited.confirmPassword), true);
});
