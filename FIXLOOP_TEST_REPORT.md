# FixLoop Test Report

## Latest verified run

- `npm test` in `backend/`: **51 passed, 0 failed, 7 skipped**.
- `node --test src/utils/eventTime.test.js` in `frontend/`: **3 passed, 0 failed**.
- `npm run build` in `frontend/`: **passed**.
- `npm run lint` in `frontend/`: **passed with warnings** (React state updates in effects, hook dependency/memoization warnings, and unused variables).

## Limits

- The seven skipped API/database tests require explicit opt-in. Several older suites still reference `MONGODB_URI`; do not enable them until they require a separate explicitly named test database.
- No live MongoDB, SMTP, browser, Socket.IO, or production deployment was exercised.
- Newly added academic modules must add isolated model/API/RBAC tests and be listed here after execution.
