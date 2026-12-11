# 10 — Execution History

_Significant technical decisions, newest first. Task-level records are in `09-completed-tasks.md`._

---

## 2026-12-11 — Phase 1.2 error-handling decisions

- **Services and the multer file filter throw `AppError`; one global handler formats every error.** `errorMiddleware` (`src/middleware/error.middleware.ts`) is registered last in `server.ts`, after the 404 handler. It maps `AppError`, Mongoose `ValidationError` and `CastError`, duplicate key (11000 → 409 `<Field> already exists`), `MulterError`, malformed-JSON `SyntaxError`, and anything else to 500 `Internal Server Error`. *Why:* controllers were repeating the same `try/catch` with `error.status || 500`, and the 500 path could leak raw messages.
- **Controllers no longer catch.** Express 5 forwards rejected async handlers to the error middleware. No controller needs `try/catch` yet; the Course upload cleanup (P2-8) will be the first.
- **The file-type error is an `AppError(400)` from `multer.ts`.** Its message is unchanged. *Why:* the middleware needs a typed error, not string matching. `verifyUploadSignature` still answers directly with the same envelope; it was not moved in this section.
- **404 handler sends the standard envelope and no longer calls `next()`** after responding. *Why:* DR-3; calling `next()` after a response let later handlers try to respond again.
- **`isProduction()` added to `src/config/env.ts`** so the error middleware does not read `process.env` directly (DR §8). `cors.ts` still reads `NODE_ENV` itself; moving it belongs to P1-C1.
- **Unmapped body-parser errors (for example `413 entity.too.large`) return 500** because DR-2 lists only the mapped cases. Treat as a follow-up if large JSON bodies need a 413.
- **Auth and rate-limit middleware still respond directly** with the envelope rather than calling `next(AppError)`. Behaviour is identical; converting them is optional.

## 2026-12-11 — Phase 1.1 security decisions

- **Register authorization is decided in the service, not the route.** `POST /api/user/register` uses `optionalAuthMiddleware` (passes a request with no `Authorization` header through, validates any header that is present). `userServices.create` counts users: an empty collection creates an `ADMIN` without a token; otherwise the caller is reloaded from the database and must be an `ADMIN` (403 otherwise). *Why:* the bootstrap case has no token, so a route-level `authMiddleware` cannot express SR-1.
- **Users created by an admin get `role: 'USER'`, and the model default changed from `'ADMIN'` to `'USER'`.** *Why:* with the old default, every user created through the API would be an administrator.
- **`password` is `select: false`, and `toJSON`/`toObject` strip it.** The register response is built as an explicit projection in the service. *Why:* SR-2 requires the hash to stay off every response, including accidental ones.
- **Password policy runs before hashing and before the duplicate-email lookup.** 8 characters minimum, 72 bytes maximum. Login does not apply the policy, so accounts created earlier still work.
- **Service errors are still plain `{ status, message }` objects.** `AppError` and the global error middleware arrive in P1-E1 to P1-E3. Controllers keep mapping `error.status || 500`.
- **Security headers and CORS run before static files.** Order: `helmet` (with `crossOriginResourcePolicy: 'cross-origin'` for the whole app), then `cors`, then `/uploads`. *Why:* the frontend loads uploads from another origin, and the API is already cross-origin, so a per-route CORP would only add complexity. Helmet's default CSP is kept; it does not affect images loaded by the frontend page.
- **CORS allowlist is validated at import time** (`src/config/cors.ts`). Entries must be exact origins (`scheme://host[:port]`). When `NODE_ENV=production`, an empty list stops startup. Development keeps the old behaviour (empty list allowed).
- **Rate limits are in memory, per client IP.** Login counts failed responses only (`skipSuccessfulRequests`). Limits: login 5 / 15 min, contact 5 / hour, register 10 / hour, all `/api` 300 / 15 min. Responses use the standard envelope with `429`. **`trust proxy` is not set:** the repository's Docker setup exposes port 3000 directly and has no reverse proxy. If a proxy is added, set `trust proxy` to its hop count, or every client will share one IP.
- **Protected GET routes send `private, no-store`** (`privateNoStore`). `setCacheHeaders` is unchanged for public routes.
- **Upload signature check** (`verifyUploadSignature`) runs after multer on Project and Certificate create and update. It checks JPEG, PNG, and WebP magic bytes and deletes a rejected file. It reuses the existing message `File is (jpeg , jpg , png , webp)`. The check is not yet applied to Course (Phase 2) or other future upload routes.
- **`verifyToken` logs only the error message**, never the token or the error object.
- **New dependency:** `express-rate-limit@^8.7.6` (named import `rateLimit`).
