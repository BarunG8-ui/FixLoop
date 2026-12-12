export function arePasswordsEqual(password, confirmation) {
  return password === confirmation;
}

export function isRegistrationPasswordLengthValid(password) {
  if (typeof password !== "string") return false;
  return password.length >= 8 && new TextEncoder().encode(password).length <= 72;
}

export function updateRegistrationField(form, name, value) {
  return {
    ...form,
    [name]: value,
    ...(name === "department" ? { course: "" } : {}),
  };
}

export function getRegistrationPasswordValidation(password, confirmation) {
  return {
    lengthValid: isRegistrationPasswordLengthValid(password),
    matches: arePasswordsEqual(password, confirmation),
  };
}
