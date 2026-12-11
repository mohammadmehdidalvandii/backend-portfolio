# 08 — Task Management

_Last updated: 2026-12-11. Work in phase order. Phase 1 fixes the security and architecture issues that the Course module depends on (its error handling, validation, and auth). Finished items move to `09-completed-tasks.md`._

Status: `[ ]` open · `[x]` done. Priority: **P0** blocks public use · **P1** needed before the next release · **P2** improvement.

Rule references: `06-security-rules.md` (SR-n), `07-development-rules.md` (DR-n), `01-business-logic.md` (CRS-n), `05-api-design.md` (E-n).

---

## Phase 1 — Security fixes and architecture refactoring

### 1.1 Security (from `06-security-rules.md`)

- [x] **P1-S1 (P0)** Lock `POST /api/user/register` (SR-1): allow when the `users` collection is empty (set `role: 'ADMIN'`), otherwise require JWT with `role === 'ADMIN'`.
- [x] **P1-S2 (P0)** Hide the password hash (SR-2): `select: false` on `password`; `toJSON`/`toObject` transform; register returns a safe projection.
- [x] **P1-S3 (P0)** Validate raw password length before hashing: min 8, max 72 bytes (SR-3). Remove `minLength: 8` from the schema field.
- [x] **P1-S4 (P0)** Protect `GET /api/message/:id` with `authMiddleware` (SR-4).
- [x] **P1-S5 (P0)** Update `authMiddleware` (SR-6): exact `Bearer` scheme parsing; verify; set `req.user = { _id }`; add the type in `src/types/express.d.ts`.
- [x] **P1-S6 (P1)** Fix cache headers on protected routes (SR-5, DR-8): `GET /api/message` must not send `public`; order auth before cache middleware.
- [x] **P1-S7 (P1)** Helmet (SR-8): keep it first in the middleware chain, before `express.static`; set `crossOriginResourcePolicy: 'cross-origin'` for `/uploads`; check the CSP does not break image loading.
- [x] **P1-S8 (P1)** CORS (SR-9): fail startup in production when `CORS_ORIGINS` is empty; validate each entry as an exact origin.
- [x] **P1-S9 (P1)** Install `express-rate-limit` and add the limits in SR-7: login (5 failed / 15 min), `POST /api/message` (5 / hour), register (10 / hour), general API (300 / 15 min). Return the standard envelope on 429. Add `trust proxy` only if a reverse proxy is in front.
- [x] **P1-S10 (P2)** Check uploaded file signatures (magic bytes), not only MIME type and extension (`06-security-rules.md` §7).
- [x] **P1-S11 (P2)** Confirm `verifyToken` logs do not include the token (`06-security-rules.md` §8).

### 1.2 Error handling (from `07-development-rules.md` §2)

- [ ] **P1-E1 (P0)** Create `src/utils/AppError.ts` (DR-1).
- [ ] **P1-E2 (P0)** Create the global error middleware `src/middleware/error.middleware.ts` (four arguments), registered last in `server.ts` (DR-2).
- [ ] **P1-E3 (P0)** Map errors to 400/409/500 as in DR-2: Mongoose `ValidationError` → 400, `CastError` → 400, duplicate key → 409, Multer → 400, malformed JSON → 400, others → 500 with a generic message in production.
- [ ] **P1-E4 (P1)** Move services from plain `{ status, message }` objects to `AppError` (services: user, project, certificate, timeline, message).
- [ ] **P1-E5 (P1)** Remove per-controller `try/catch` response formatting; let errors reach the middleware (DR-2.3). Keep `try/catch` only where cleanup is needed.
- [ ] **P1-E6 (P1)** Make the 404 handler use the standard envelope (DR-3); use `'Successful'` in register and login.

### 1.3 Validation (from `07-development-rules.md` §4)

- [ ] **P1-V1 (P0)** Add the `validate(schema)` middleware for `body`, `params`, and `query`; store parsed values in `res.locals.validated` (DR-4, Express 5 `req.query` is read-only).
- [ ] **P1-V2 (P1)** Add schemas in `src/validation/` for user (register, login), project, certificate, timeline, message, and course. Replace the types in `AuthValidation.ts`.
- [ ] **P1-V3 (P1)** Make the controllers read `res.locals.validated` instead of `req.body` / `req.params`.

### 1.4 Mongoose (from `07-development-rules.md` §5)

- [ ] **P1-M1 (P0)** Add `{ new: true, runValidators: true }` to every update in the repositories for projects, certificates, timelines, and messages (DR-5).
- [ ] **P1-M2 (P1)** Build update payloads from validated input, not raw `req.body` (DR-5).
- [ ] **P1-M3 (P1)** Use `.lean()` in read paths that do not need documents (DR-7).

### 1.5 Dependencies, build, and config

- [ ] **P1-D1 (P1)** Keep `zod` (adopted for validation in P1-V1); remove the unused `express-validator` (DR-4).
- [ ] **P1-D2 (P2)** Move `nodemon` and `@types/*` to `devDependencies` (tech stack §10). Confirm `npm ci --omit=dev` still builds the image.
- [ ] **P1-C1 (P1)** Validate environment variables at startup in `src/config/env.ts`; read `process.env` only there (DR §8).
- [ ] **P1-C2 (P1)** Confirm `npm run build` has zero errors after Phase 1 (DR-9).

### 1.6 Deployment and tests

- [ ] **P1-O1 (P1)** Decide the upload persistence strategy for Docker (named volume or external storage) before production use (overview risk 9).
- [ ] **P1-T1 (P2)** Add a test runner and first tests for the auth middleware, error mapping, and registration lock (none exist today).

### 1.7 Schema clean-up (P2)

- [ ] **P1-X1 (P2)** `TimeLine.year`: change to a Number, or keep a String with a regex validator (the numeric `min` has no effect).
- [ ] **P1-X2 (P2)** Fix the `Tile is required` typo in `Project.model.ts` (message only; no data change).
- [ ] **P1-X3 (P2)** Normalise `User.email` (trim and lowercase) and register the change in the login lookup.

---

## Phase 2 — New `Course` resource

Specification: `01-business-logic.md` §1, `04-database-design.md` §3.6, `05-api-design.md` §2.
Depends on Phase 1 items P1-E1 to P1-E3 (error classes and middleware), P1-V1 (validation), and P1-S5 (`req.user`). Build those first, or the Course code will use the old patterns.

Fields: `name` (required, trimmed), `link` (required, `http(s)://` URL), `image` (required; upload or `http(s)://` URL), `description` (required, trimmed), timestamps.

### 2.1 Data layer

- [ ] **P2-1** `src/types/course.d.ts` — `CourseDTO`.
- [ ] **P2-2** `src/models/Course.model.ts` — schema and validators; model name `Course` (collection `courses`). Validation messages follow `Project.model.ts`.
- [ ] **P2-3** `src/validation/course.schema.ts` — Zod schemas: create (`name`, `link`, `description` required; `image` URL optional when a file is present) and update (all optional, at least one field). `link` and URL `image` match `^https?://.+`.
- [ ] **P2-4** `src/repositories/Course.repository.ts` — `create`, `findAll` (sorted `createdAt: -1`, `.lean()`), `findById`, `update` (`{ new: true, runValidators: true }`), `delete` (`findOneAndDelete`).

### 2.2 Upload helpers

- [ ] **P2-5** `src/utils/uploads.ts` — `uploadUrlFromFilename`, `localUploadFilename(url)` (basename only, only for `${PUBLIC_API_URL}/uploads/` prefix), `deleteLocalUpload(url)` (logs and swallows errors). Shared with later resources.
- [ ] **P2-6** Multer errors return 400 through the global error middleware (P1-E3). Confirm the file-type message matches `01-business-logic.md` CRS-06.

### 2.3 Service layer

- [ ] **P2-7** `src/services/Course.services.ts` — throws `AppError`:
  - `createCourse`, `getAllCourses`
  - `getCourseById`: 400 `Invalid course ID` for non-24-hex; 404 `Course not found`
  - `updateCourseById`: 400 invalid ID; 400 `No fields to update` for empty input; 404; returns the previous document so the controller can clean up the old image
  - `deleteCourseById`: 400/404; returns the deleted document

### 2.4 Controller layer

- [ ] **P2-8** `src/controller/Course.controller.ts` — `courseController` with `getAll`, `getById`, `create`, `update`, `delete`:
  - `create`: file wins over body `image`; neither → 400 `Image is required`. If the database write fails after an upload, delete the uploaded file, then rethrow.
  - `update`: a new image replaces the old one; delete the old local file after a successful update when the URL changed.
  - `delete`: delete the local image file after a successful delete (failure logged, response still 200).
  - Responses follow `05-api-design.md` §2.2 messages; errors go through `AppError`.

### 2.5 Routing and mounting

- [ ] **P2-9** `src/routes/Course.router.ts`:
  - `GET /` — `setCacheHeaders(1800)`, `getAll`
  - `GET /:id` — `setCacheHeaders(3600)`, `getById`
  - `POST /` — `authMiddleware`, `noCache`, `upload.single('image')`, `create`
  - `PATCH /:id` — `authMiddleware`, `noCache`, `upload.single('image')`, `update`
  - `DELETE /:id` — `authMiddleware`, `noCache`, `delete`
  - Validation middleware on body/params (P1-V1).
- [ ] **P2-10** Mount in `src/server.ts`: `app.use('/api/courses', CourseRouter)`, before the 404 handler.

### 2.6 Verification

- [ ] **P2-11** `npm run build` — zero errors (DR-9).
- [ ] **P2-12** Manual checks with `npm run dev`:
  - `GET /api/courses` → 200, `[]` when empty, newest first otherwise.
  - `GET /api/courses/not-an-id` → 400; unknown valid ID → 404.
  - `POST` without token → 401; without image → 400; with file → 201 and `image` starts with `PUBLIC_API_URL/uploads/`; with JSON and an external `https://` image → 201; invalid `link` → 400.
  - `PATCH` replacing a local image removes the old file; `DELETE` removes the local file.
  - Headers: GET `public, max-age=…`; mutations `no-cache, no-store, must-revalidate`.

### 2.7 Documentation after implementation

- [ ] **P2-13** Add the Course endpoints to `02-system-architecture.md` §7 (currently a pointer to `05`).
- [ ] **P2-14** Add the Course endpoints to `api-integration-guide.md`.
- [ ] **P2-15** Move completed items to `09-completed-tasks.md`; record decisions D-1 to D-5 (`01-business-logic.md` §1.3) in `10-execution-history.md` (not yet created).

---

## Out of scope (later)

- Course ordering, pricing, categories, search, pagination, purchase-click tracking (`01-business-logic.md` §1.5).
- Refresh tokens and token revocation (SR §8).
- Role-based access beyond `ADMIN` (SR-2).
