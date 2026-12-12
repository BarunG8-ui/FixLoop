# FixLoop HTTP 429 Investigation

Date: 2026-12-12

## Finding

The credential routes shared one `express-rate-limit` instance configured for 8 requests per 15 minutes by IP. Login, registration, email verification/resend, invitation acceptance, password-reset request/completion, email changes, and password changes all consumed the same counter. A user or group behind the same public IP could exhaust this shared bucket while performing different legitimate auth tasks. This is the code-level root cause of the generic “Too many requests” response.

The API-wide 200 requests/15 minutes limiter is a separate policy. It remains enabled for other API routes. The auth paths with their own endpoint policies are skipped by that global limiter to avoid double-counting. No automatic retry interceptor was found. Login, verification, and registration requests are user-triggered; AuthContext's permission fetch is not an auth endpoint and now deduplicates concurrent effect requests.

The app had no proxy trust setting. Express therefore uses the direct socket IP by default. If deployment puts multiple clients behind a reverse proxy, they can share that proxy IP bucket. No deployment proxy topology/configuration exists in the repository, so this change does not guess a trusted proxy count. Set `TRUST_PROXY_HOPS` only to the actual trusted hop count when the proxy sanitizes forwarded headers.

## Changes

- Replaced the shared auth limiter with independent login, registration, verification, invitation, password-reset request/completion, password-change, and email-change policies.
- Login's IP limit counts unsuccessful HTTP responses; successful logins are removed from the counter. Existing per-account failed-login lockout remains enabled.
- Added a shared limiter factory with validated environment overrides, endpoint-specific 429 bodies, rate-limit headers, and an accurate `Retry-After` header.
- Retained the global API limit for non-auth paths and excluded only auth endpoints that have their own limits.
- Exposed `Retry-After` through CORS and added explicit, opt-in numeric proxy trust configuration.
- Added frontend in-flight guards for login, register, verification, password setup/reset/change, plus concurrent permission-fetch deduplication. No retry loop exists. Auth screens now include the server message and retry wait when the server returns 429.
- Updated the Super Admin account-action limiter to use the same Retry-After behavior.

Default policies (all per trusted client IP):

| Endpoint family | Default |
|---|---:|
| Login failures | 20 per 15 minutes; successful responses do not consume the allowance |
| Student registration | 10 per hour |
| Email verification/resend | 10 per 15 minutes |
| Invitation acceptance | 10 per 15 minutes |
| Password reset request | 5 per 15 minutes |
| Password reset completion | 10 per 15 minutes |
| Password changes | 8 per 15 minutes |
| Email change | 5 per 15 minutes |
| Admin account actions | 20 per hour |
| Other API routes | 200 per 15 minutes |

Each policy has named `*_LIMIT` and `*_WINDOW_MS` environment overrides. Invalid values fail startup rather than silently weakening the limit.

## Verification

- Added `backend/tests/authRateLimit.test.js`, which mounts the actual auth router and checks normal/invalid login HTTP responses, repeated invalid login blocking, successful login counter behavior, separate registration/verification/reset buckets, distinct client IP counters behind one explicitly trusted test proxy hop, limiter expiry, `Retry-After`, and continued global limiting on non-auth routes. Controller handlers are stubbed in this test, so it verifies the limiter and routing behavior rather than MongoDB credential validation.
- The isolated HTTP rate-limit test passed: 1 test, 0 failures. It required permission to bind a local loopback test server.
- Full backend suite: **56 passed, 0 failed, 7 skipped**. The skipped tests are opt-in database integrations.
- Frontend production build: passed. Frontend lint: passed with existing React hook/compiler warnings. Modified backend files pass `node --check`.
- This test uses stub controllers so it verifies the route/middleware source of 429 without depending on MongoDB. The MongoDB-backed auth workflow tests could not run because `MONGODB_TEST_URI` is unavailable. Therefore real credential and email delivery flows have not been verified in this environment.
- There is no configured production proxy to validate actual deployed client-IP behavior against.

## Remaining deployment check

To confirm the user's deployed instance specifically, capture the failing request URL and the response's `RateLimit`, `RateLimit-Policy`, and `Retry-After` headers, then confirm the deployment proxy chain and its configured `TRUST_PROXY_HOPS`. The code-level shared-limit cause was reproduced on `POST /api/auth/login`; the deployed proxy topology was not available for verification.
