# FixLoop Authentication Security Report

## Controls verified from code

- Bcrypt password hashing and removal of password/token hashes from ordinary API serialization.
- Role assignment for self-registration is fixed to `student`; database roles, active role records, and explicit permissions determine authorization.
- JWT signature, algorithm, issuer, audience, and expiry verification, followed by live user/account/session-version checks.
- Random verification, invitation, and reset tokens are stored as SHA-256 digests and consumed once before expiry.
- Login throttling at the route and account lockout after repeated wrong passwords.
- Password reset links do not disclose passwords; password update revokes prior sessions.
- Canonical Admin and permission guards protect account management. Last active administrator cannot be deactivated or lose the Admin role through the guarded workflows.
- Account security operations and login activity are written to the audit log without passwords or raw token material.

## Risks and follow-up work

1. **High — browser token storage:** access JWTs remain in localStorage. A successful XSS attack can steal them. Move to secure HttpOnly cookies or another XSS-resistant session design and add CSRF protections if cookie authentication is adopted.
2. **High — access token lifetime/session design:** default JWT lifetime remains one day; refresh rotation and reuse detection are absent. Adopt short-lived access tokens and server-tracked rotating refresh sessions.
3. **Medium — verification gap:** no isolated MongoDB URI or SMTP service was available, so end-to-end auth, session revocation, admin reset delivery, and production-link behavior remain unverified.
4. **Medium — account lifecycle:** controlled hard deletion with domain relationship checks is not implemented; account suspension/disable is available.
5. **Medium — password history:** only reuse of the current password is blocked. No historical hashes are maintained.
6. **Medium — audit integrity:** application audit routes are permission protected, but audit records are not cryptographically chained or immutable at the database layer.
7. **Low — lock duration:** maximum failures are configurable; lock duration is fixed at 15 minutes.
8. **Low — unknown-user failures:** failed login records are created for known accounts. Unknown email attempts are not logged to avoid retaining arbitrary submitted identifiers.

## Operational requirements

Production must set `JWT_SECRET`, `CLIENT_URL`, and working SMTP configuration. `MONGODB_TEST_URI` must point to a URI whose database name explicitly contains a `test` segment before running opt-in integration tests. No secrets were added to source files.

## Security conclusion

The main code-level gaps found in student onboarding, account lockout, password change/reset, approval, and admin account operations are improved. The remaining high/medium risks and unrun integration checks mean this is not a security certification or a complete production-readiness sign-off.
