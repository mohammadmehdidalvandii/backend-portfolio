# 06 — Security Rules

_Last updated: 2026-12-11. Status: target rules. Items marked **(current)** describe today's code; everything else is required by this document and tracked in `08-task-management.md` (Phase 1)._

Each rule names the risk it addresses (see `00-project-overview.md` §5).

## 1. User registration

**Rule SR-1.** `POST /api/user/register` is allowed only in one of two cases:

1. **Bootstrap:** the `users` collection is empty. The new user gets `role: 'ADMIN'`.
2. **Authenticated:** the request has a valid JWT **and** the caller's `role` is `ADMIN`. `req.user` carries only `_id` (SR-6), so the service loads the caller from the database and reads `role` from that document.

Otherwise respond `403` (`Registration is closed`) for an authenticated non-admin, or `401` for no/invalid token.

- Check the count and create the user inside the same service call. Two simultaneous first requests can both see an empty collection; this is acceptable for a single-owner portfolio, but document it if the rule changes.
- Keep the 409 for duplicate email.
- **(current)** The route is public with no check.

## 2. Password storage and exposure

**Rule SR-2.** The stored password is always a bcrypt hash. The hash never leaves the server.

- Mark `password` with `select: false` in the `User` schema. Queries that need it (login only) must opt in with `.select('+password')`.
- Add a `toJSON` (and `toObject`) transform that deletes `password` from every serialized user, so the register response cannot include it.
- Never return a `User` document directly from a service; return a safe projection (`_id`, `username`, `email`, `role`, timestamps).
- **(current)** `password` is not hidden, and the register response includes the hash.

**Rule SR-3.** Validate the raw password **before** hashing:

- Length: minimum 8 characters, maximum 72 bytes (bcrypt ignores bytes after 72).
- Enforced by the Zod schema for the register body (see `07-development-rules.md` §4) and rechecked in the service.
- Remove the `minLength: 8` on the `password` schema field. It is applied to the hash and does nothing useful.
- **(current)** The only raw-password check is that the field is non-empty.

## 3. Message endpoints

**Rule SR-4.** `GET /api/message/:id` requires `authMiddleware`, like `GET /api/message`.

- Public `POST /api/message` stays public (it is the contact form) but is rate-limited (SR-7).
- **(current)** `GET /:id` is public.

**Rule SR-5.** Any response that includes protected data uses `Cache-Control: private, no-store`. Public `max-age` is never set on an authenticated route. See `07-development-rules.md` §6.

- **(current)** `GET /api/message` sends `public, max-age=300`.

## 4. Authentication middleware

**Rule SR-6.** `authMiddleware`:

1. Reads `Authorization`. The scheme must be exactly `Bearer` (case-insensitive), followed by a single token. Otherwise `401`.
2. Verifies the signature and expiry with `SECRET_JWT`. Otherwise `401` (`Invalid or expired token`).
3. On success, sets `req.user = { _id: <string> }` from the payload (`payload.data._id`), then calls `next()`.
4. Does not query the database. (Optional later: confirm the user still exists for sensitive routes.)

Typing: add `user?: { _id: string }` to `Request` in `src/types/express.d.ts`. Controllers read `req.user!._id` on protected routes instead of trusting body or params for identity.

- **(current)** The middleware calls `next()` without attaching anything, uses `startsWith('Bearer')` (which also accepts `Bearerfoo`), and returns `undefined` for an invalid token without a clear error path.

## 5. Transport and headers

**Rule SR-8.** `helmet` stays enabled and is mounted before every route, including static files.

- **Cross-origin images:** the frontend loads `/uploads/*` from a different origin. Helmet's default `Cross-Origin-Resource-Policy: same-origin` blocks that. Set `crossOriginResourcePolicy: { policy: 'cross-origin' }` for the uploads route, or for the whole app if it is the only public resource.
- **CSP:** the API returns JSON only, so a strict policy (`default-src 'none'`) is acceptable for API responses. Verify the behaviour for `/uploads` (images only).
- **(current)** `helmet()` is mounted with defaults, after `express.static`, so uploaded files are served without its headers.

**Rule SR-9.** CORS:

- `CORS_ORIGINS` is required in production. Startup fails if it is empty when `NODE_ENV=production`.
- Each entry is an exact origin (`https://site.example`): scheme, host, and port; no path, no trailing slash, no `*`.
- `credentials: true` is only used with the explicit allowlist, never with a wildcard.
- Changes to `CORS_ORIGINS` are documented in the deployment notes.
- **(current)** The allowlist is read from the environment and trimmed. An empty value blocks all cross-origin browser access, but startup does not fail.

## 6. Rate limiting

**Rule SR-7.** Use `express-rate-limit` (**not yet installed**; add it as a dependency when implementing). Limits are per client IP.

| Scope | Route | Limit (initial) |
|---|---|---|
| Login | `POST /api/user/login` | 5 failed attempts per 15 minutes; successful logins not counted |
| Contact form | `POST /api/message` | 5 requests per hour |
| Registration | `POST /api/user/register` | 10 requests per hour (in addition to SR-1) |
| General API | all `/api/*` | 300 requests per 15 minutes |

- Return `429` with the standard envelope: `{ status: 'Unsuccessful', message: 'Too many requests, try again later' }`.
- If the API runs behind a reverse proxy, set `trust proxy` to the number of proxy hops. Without this, all clients share one IP and the limits are wrong. Keep it off when the app is reached directly.
- Store counters in memory for a single instance. Multiple instances need a shared store (out of scope for now).

## 7. Input and uploads

- All request bodies, params, and query strings are validated with Zod before reaching a controller (`07-development-rules.md` §4).
- Uploads: `jpeg`, `jpg`, `png`, `webp` only; 5 MB maximum. The MIME type and extension are both checked (current). Recommended later: check file signatures (magic bytes), because the MIME type comes from the client.
- Filenames are generated by the server. Never use the client's filename on disk.
- Removing a file (course cleanup, CRS-09) uses the basename only and stays inside `uploads/`.

## 8. Secrets and logging

- `SECRET_JWT`, `MONGO_URL`, and other values come from the environment only. Never commit or log them.
- Token verification errors are logged without the token itself. (**Current:** `verifyToken` logs the error object; check that it does not include the token.)
- Error responses to clients never include stack traces or raw Mongo/driver messages in production (see `07-development-rules.md` §2).
- JWT lifetime is 2 hours. Tokens are not revocable (no denylist). Accept that for now, and treat a leaked token as valid until it expires.

## 9. Known gaps (to close)

| Gap | Rule |
|---|---|
| Public registration | SR-1 |
| Password hash returned | SR-2 |
| Short raw passwords accepted | SR-3 |
| Public message read | SR-4 |
| Public cache on protected data | SR-5 |
| Middleware doesn't attach identity | SR-6 |
| Helmet blocks cross-origin images (once changed) | SR-8 |
| No rate limiting | SR-7 |
| Empty CORS allowlist not caught | SR-9 |

## 10. Related documents

- `07-development-rules.md` — error handling, validation, Mongoose and caching rules used to enforce the above
- `08-task-management.md` — Phase 1 tasks for these rules
- `00-project-overview.md` — original risk list
