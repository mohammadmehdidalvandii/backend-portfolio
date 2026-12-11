# 09 — Completed Tasks

_Log of finished tasks. Newest entries first. Open tasks are in `08-task-management.md`; move an item here when it is done and verified (`npm run build` passes, and the endpoints were checked manually)._

## Entry template

Copy this block for each completed task:

```markdown
### YYYY-MM-DD — <task ID> <short title>

- **Task:** <ID from 08-task-management.md, e.g. P1-S1>
- **Summary:** <one or two sentences on what changed and why>
- **Modified files:**
  - `src/...`
  - `docs/...`
- **Verification:** `npm run build` ✅/❌ · manual checks: <what was called and the result>
- **Notes:** <decisions, follow-ups, or deviations from the spec; link to `10-execution-history.md` if significant>
```

## Log

### 2026-12-11 — P1-S1 to P1-S11 Security fixes (section 1.1)

- **Task:** P1-S1, P1-S2, P1-S3, P1-S4, P1-S5, P1-S6, P1-S7, P1-S8, P1-S9, P1-S10, P1-S11
- **Summary:** Locked registration (bootstrap admin, then admin-only with `USER` role); hid the password hash (`select: false`, transforms, safe register projection); validated raw password length 8 to 72 bytes before hashing; required a token for `GET /api/message` and `GET /api/message/:id` with `private, no-store`; made `authMiddleware` parse `Bearer` strictly and set `req.user`; moved helmet first with cross-origin CORP for uploads; validated the CORS allowlist at startup (production requires it); added `express-rate-limit` limits from SR-7 with 429 envelopes; checked upload magic bytes on Project and Certificate; stopped logging token error objects.
- **Modified files:**
  - `package.json`, `package-lock.json` (added `express-rate-limit`)
  - `src/server.ts`, `src/types/express.d.ts`, `src/utils/Auth.ts`
  - `src/middleware/auth.middleware.ts`, `src/middleware/cacheControl.middleware.ts`
  - `src/models/Users.model.ts`, `src/repositories/User.repository.ts`, `src/services/User.services.ts`
  - `src/controller/User.controller.ts`, `src/routes/User.router.ts`, `src/routes/Message.router.ts`, `src/routes/Project.router.ts`, `src/routes/Certificate.router.ts`
  - Created: `src/config/cors.ts`, `src/middleware/rateLimit.middleware.ts`, `src/middleware/uploadSignature.middleware.ts`
  - `docs/02-system-architecture.md`, `docs/04-database-design.md`, `docs/api-integration-guide.md`, `docs/08-task-management.md`, `docs/10-execution-history.md` (created)
- **Verification:** `npm run build` ✅ (zero errors) · manual checks against the built server with an in-memory MongoDB 7.0.14 (scratch harness, not the project database): bootstrap register 201 as `ADMIN`; register without token 401, with unknown user 401, with non-admin 403; admin-created user 201 with `role: USER` regardless of body; duplicate 409; password 7 characters 400, 37 two-byte characters (74 bytes) 400, 8 characters and 72 bytes 201; no `password` field in responses; stored hashes are bcrypt; `GET /api/message` and `/:id` 401 without a token, 200 with `Cache-Control: private, no-store`; `Bearerfoo` and extra token segments 401; lowercase `bearer` 200; CORS allows the listed origin only; `/uploads` response has `Cross-Origin-Resource-Policy: cross-origin`; fake `.jpg` rejected 400 and deleted; login 429 after 5 failed attempts; contact form 429 on the 6th request; production startup exits 1 on empty, trailing-slash, and wildcard `CORS_ORIGINS`; development starts with empty `CORS_ORIGINS`.
- **Notes:**
  - Register and login responses still use `status: 'successful'` (lowercase) and the 404 handler is unchanged; both belong to P1-E6.
  - `role` default changed from `ADMIN` to `USER` (see `10-execution-history.md`).
  - `trust proxy` not set (no reverse proxy in the repo's Docker setup); revisit if one is added (P1-S9).
  - Upload check covers Project and Certificate only; Course will need it in Phase 2.
  - Not verified: the bootstrap path on the live database (it was only tested on an empty in-memory database); the general 300-per-15-minutes `/api` limit was not exercised end to end (same limiter factory as the tested limits).
  - Context7 MCP was not available in this session, so `express-rate-limit` usage was checked against the installed package's type definitions instead.

### 2026-12-11 — P1-E1 to P1-E6 Error handling (section 1.2)

- **Task:** P1-E1, P1-E2, P1-E3, P1-E4, P1-E5, P1-E6
- **Summary:** Added `AppError` and a single global error middleware (registered last) that maps `AppError`, Mongoose validation and cast errors, duplicate keys (409), Multer errors, malformed JSON (400), and everything else (generic 500). Moved all user, project, certificate, timeline, and message services to `AppError`, removed the per-controller `try/catch` blocks, and made the 404 handler and register/login use the standard `Successful` / `Unsuccessful` envelope.
- **Modified files:**
  - `src/services/User.services.ts`, `src/services/Project.services.ts`, `src/services/Certificate.services.ts`, `src/services/TimeLine.services.ts`, `src/services/Message.services.ts`
  - `src/controller/User.controller.ts`, `src/controller/Project.controller.ts`, `src/controller/Certificate.controller.ts`, `src/controller/TimeLine.controller.ts`, `src/controller/Message.controller.ts`
  - `src/middleware/notFound.middleware.ts`, `src/config/multer.ts`, `src/config/env.ts`, `src/server.ts`
  - Created: `src/utils/AppError.ts`, `src/middleware/error.middleware.ts`
  - `docs/08-task-management.md`, `docs/10-execution-history.md`, `docs/api-integration-guide.md`, `docs/09-completed-tasks.md`
- **Verification:** `npm run build` ✅ (zero errors, before and after the change) · scratch harness outside the repo (`mounts the compiled routers in server.ts order, no database`): 23/23 checks pass, covering the 404 envelope, malformed JSON → 400, no token → 401, Mongoose ValidationError → 400, CastError → 400 `Invalid _id`, Multer file-type and size errors → 400, missing image → 400, unexpected error → generic 500, and direct mapping of AppError details, duplicate key → 409, MulterError, body SyntaxError, and non-Error throws. The 500 path logged the stack and did not leak the message.
- **Notes:**
  - Not verified against a live database: the harness had no MongoDB (the `.env` database was not used, and Docker and the MongoDB binary download were unavailable). Successful CRUD responses and the register/login 201/200 paths were not exercised over HTTP; they share the same controller shape as before.
  - Context7 MCP was not available in this session; Mongoose and Multer error classes were checked against the installed type definitions.
  - Auth and rate-limit middleware still respond directly with the envelope (not `AppError`); unmapped body-parser errors such as 413 return 500. See `10-execution-history.md`.
  - Not done in this section: the `TimeLine.year` and other P1-X items and the `P1-M*` update options remain open.
