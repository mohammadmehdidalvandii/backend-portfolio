# 02 — System Architecture

_Last reviewed: 2026-12-11._

## 1. Architectural style

A single, stateless Express 5 application in one process:

- **Style:** layered monolith. Each resource is split into `routes → controller → services → repositories → models`.
- **Language and module system:** TypeScript compiled to CommonJS (`"type": "commonjs"`, `module: NodeNext`). Relative imports have no file extensions.
- **State:** all durable state is in MongoDB. Uploaded files are on the local filesystem. The process keeps no session state (the JWT is self-contained).
- **Runtime:** `node dist/server.js` in production; `nodemon` + `ts-node` in development.

## 2. Component diagram

```
          Browser (portfolio frontend)
                 │  HTTPS (CORS allowlist)
                 ▼
┌──────────────────────────────────────────────────────────────┐
│ Express 5 app (src/server.ts)                                │
│                                                              │
│  cookieParser → json/urlencoded → morgan('dev') → helmet     │
│  → cors(allowlist, credentials) → /uploads (static)          │
│  → /health → /api/* routers → notFound (404)                 │
│                                                              │
│  Router ─► Controller ─► Service ─► Repository ─► Model       │
│                │                                  │          │
│          multer (uploads)                    Mongoose        │
│                │                                  │          │
│        <cwd>/uploads/ (disk)            MongoDB (MONGO_URL)  │
└──────────────────────────────────────────────────────────────┘
```

Note that `express.static('/uploads')` and `cookieParser` run before `helmet` and `cors`, so the static files and early error responses do not get the same security headers. This is the order in `src/server.ts`. It is unlikely to matter for the current content, but it is worth knowing.

## 3. Layering rules (the pattern used in every resource)

| Layer | Folder | File pattern | Responsibility |
|---|---|---|---|
| Routes | `src/routes/` | `<Name>.router.ts` | Path → middleware → controller wiring |
| Controllers | `src/controller/` | `<Name>.controller.ts` | Read `req`, call services, build the response envelope, map errors to HTTP status |
| Services | `src/services/` | `<Name>.services.ts` | Business rules: existence checks (404), duplicate-email check (409), password hashing, token generation |
| Repositories | `src/repositories/` | `<Name>.repository.ts` | Mongoose queries only; no business rules |
| Models | `src/models/` | `<Name>.model.ts` | Mongoose schemas and validation |
| Types | `src/types/` | `<name>.d.ts` | DTO types (`ProjectDTO`, `CertificateDTO`, `TimelineDTO`, `MessageDTO`) |
| Validation | `src/validation/` | `AuthValidation.ts` | `RegisterDTO` / `LoginDTO` types (despite the name, there is no runtime validation here) |
| Config | `src/config/` | `db.ts`, `env.ts`, `multer.ts` | Database connection, `PUBLIC_API_URL` helper, upload storage |
| Middleware | `src/middleware/` | `auth`, `cacheControl`, `notFound` | Cross-cutting HTTP concerns |
| Utils | `src/utils/` | `Auth.ts` | JWT sign/verify, bcrypt hash/compare |

Dependency direction is one-way: controllers import only services, and services import repositories (plus `utils/Auth` and the auth DTO types in `validation/`). Every resource follows this, including Message.

## 4. Startup sequence

1. `import 'dotenv/config'` loads `.env` from the working directory.
2. `src/config/db.ts` throws at import time if `MONGO_URL` is missing.
3. `src/utils/Auth.ts` throws at import time if `SECRET_JWT` is missing.
4. `src/config/multer.ts` creates `<cwd>/uploads` if it does not exist.
5. The Express app is built and all middleware and routers are mounted.
6. `startServer()` calls `connectToDB()`. On failure it logs the error and calls `process.exit(1)`.
7. Only after the database connects does `app.listen(PORT)` run (default port `3000`).

Because `uploads` and the `/uploads` static path are relative to `process.cwd()`, the server must be started from the backend root (or the Docker `WORKDIR /app`).

## 5. Middleware order (global)

| # | Middleware | Effect |
|---|---|---|
| 1 | `helmet({ crossOriginResourcePolicy: 'cross-origin' })` | Security headers on every response, including `/uploads` |
| 2 | `cors({ credentials: true, origin: CORS_ORIGINS allowlist })` | CORS. Startup fails in production when the allowlist is empty, and when any entry is not an exact origin (`src/config/cors.ts`) |
| 3 | `express.static(<cwd>/uploads)` at `/uploads` | Serves uploaded images; ends the request for matching files |
| 4 | `cookieParser()` | Parses cookies (the `token` cookie is set on login but never read) |
| 5 | `express.json()` / `express.urlencoded({ extended: true })` | Body parsing (default JSON size limit applies) |
| 6 | `morgan('dev')` | Request logging |
| 7 | `apiRateLimiter` on `/api` | 300 requests per 15 minutes per IP; over the limit returns `429` with the standard envelope |
| 8 | `GET /health` | Health probe; 200 if `mongoose.connection.readyState === 1`, else 503 |
| 9 | `/api/*` routers | Feature routes (see section 7) |
| 10 | `notFoundMiddleware` | Catch-all 404 |

## 6. Request lifecycle (typical protected write)

Example: `PATCH /api/projects/:id` with an image.

1. Global middleware (section 5) runs.
2. Router matches `/:id` and runs, in order:
   - `authMiddleware`: requires `Authorization: Bearer <jwt>`, verifies it, calls `next()`. It does **not** attach the user to `req`.
   - `noCache`: sets `Cache-Control: no-cache, no-store, must-revalidate`.
   - `upload.single('image')` (multer): writes the file to `uploads/` (5 MB limit; jpeg/jpg/png/webp only).
3. `projectController.update` builds `updateData` from `req.body` and, when a file is present, sets `image` to `${PUBLIC_API_URL}/uploads/<filename>`.
4. `projectServices.updateProjectById` checks that the document exists (404 if not), then calls the repository.
5. Repository runs `findOneAndUpdate({ _id }, data, { new: true })`.
6. The controller returns `200` with `{ status: 'Successful', message, data }`.

## 7. Endpoint inventory

Auth column: **Public** = no token; **JWT** = `Authorization: Bearer` required (signature only, no role check).
Cache column: value passed to `setCacheHeaders(seconds)` (always `public`), or `no-cache` for mutations.

### 7.1 Users — `/api/user`

| Method | Path | Auth | Cache | Success | Notes |
|---|---|---|---|---|---|
| POST | `/register` | Bootstrap: none (only while no users exist; creates an `ADMIN`). Afterwards: JWT of an `ADMIN` (creates a `USER`) | none | 201 | Body: `username`, `email`, `password` (8 to 72 bytes). Returns a safe projection (`_id`, `username`, `email`, `role`, timestamps); the hash is never returned. 400 password policy, 401 no/invalid token, 403 caller is not an admin, 409 email exists. Rate-limited: 10 per hour per IP. |
| POST | `/login` | Public | none | 200 | Body: `email`, `password`. Returns `data: <token>` and sets an httpOnly `token` cookie (1 h). 401 on bad credentials. Rate-limited: 5 failed attempts per 15 minutes per IP (successful logins are not counted); 429 when exceeded. |

### 7.2 Projects — `/api/projects`

| Method | Path | Auth | Cache | Success | Notes |
|---|---|---|---|---|---|
| GET | `/` | Public | 1800 s | 200 | Sorted by `createdAt` descending |
| GET | `/:id` | Public | 3600 s | 200 | 404 if not found |
| POST | `/` | JWT | no-cache | 201 | Multipart: `image` file is required (400 otherwise) |
| PATCH | `/:id` | JWT | no-cache | 200 | Multipart: `image` optional |
| DELETE | `/:id` | JWT | no-cache | 200 | Removes the document; the image file is kept |

### 7.3 Certificates — `/api/certificate`

Same pattern as projects, with GET `/` and GET `/:id` cached for 3600 s. POST requires the `image` file.

### 7.4 Timeline — `/api/timeline`

| Method | Path | Auth | Cache | Success | Notes |
|---|---|---|---|---|---|
| GET | `/` | Public | 1800 s | 200 | Sorted by `createdAt` descending |
| GET | `/:id` | Public | 3600 s | 200 | |
| POST | `/` | JWT | no-cache | 201 | JSON body (no file upload) |
| PATCH | `/:id` | JWT | no-cache | 200 | |
| DELETE | `/:id` | JWT | no-cache | 200 | |

### 7.5 Messages — `/api/message`

| Method | Path | Auth | Cache | Success | Notes |
|---|---|---|---|---|---|
| GET | `/` | JWT | `private, no-store` | 200 | Sorted by `createdAt` descending. Auth runs before the cache header is set. |
| GET | `/:id` | JWT | `private, no-store` | 200 | Requires a token (SR-4). 401 without one. |
| POST | `/` | Public | no-cache | 201 | Contact form submission. Rate-limited: 5 per hour per IP. |
| PATCH | `/:id` | JWT | no-cache | 200 | Partial update (for example `isRead`) |
| DELETE | `/:id` | JWT | no-cache | 200 | |

### 7.6 Courses — `/api/courses` (planned)

Not yet implemented. The full contract is in `05-api-design.md` §2: public `GET /` and `GET /:id`; JWT-protected `POST /`, `PATCH /:id`, and `DELETE /:id`. Images accept an upload or an `http(s)://` URL.

### 7.7 Operational

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/health` | Public | `{ status: 'ok' \| 'unhealthy', database: 'connected' \| 'disconnected' }` with 200 or 503 |
| GET | `/uploads/<file>` | Public | Static image file |
| any | unmatched | — | 404 `{ success: false, error: { status: 404, message: 'Route <url> not found' } }` |

## 8. Response envelope

Successful and failed controller responses share one shape:

```json
{ "status": "Successful", "message": "…", "data": { } }
{ "status": "Unsuccessful", "message": "…" }
```

Rules that the code follows (and that `CLAUDE.md` asks new endpoints to follow):

- Services throw **plain objects** `{ status, message }`, not `Error` instances.
- Controllers catch and respond with `error.status || 500` and `error.message || 'Internal Server Error'`.
- Known deviations: the 404 handler uses a different shape; register and login use `'successful'` in lowercase; Mongoose and multer errors fall through to the 500 path with their internal message text.

## 9. Authentication and authorisation

- **Login** (`userServices.login`): looks up the user by exact email, compares the password with bcrypt, and signs a JWT with payload `{ data: { _id } }`, HS256 (the `jsonwebtoken` default for a string secret), `expiresIn: '2h'`, secret `SECRET_JWT`. A missing user and a wrong password return the same 401 message.
- **Verification** (`authMiddleware`): reads the `Authorization` header only. It requires the `Bearer` prefix, verifies the signature and expiry, and passes control on. It does not check that the user still exists, and it does not check a role.
- **Cookie:** login also sets `token` as an httpOnly, `secure`, `sameSite: none` cookie with a 1-hour max age. No code reads that cookie, so the browser sends it on cross-site requests but nothing uses it.
- **Roles:** the `User` model has a `role` field (default `'ADMIN'`), but no code checks it. Every valid token has the same access.
- **Rate limiting:** none. Login and public message submission are unthrottled.

## 10. Caching

- GET routes call `setCacheHeaders(seconds)`, which sets `Cache-Control: public, max-age=<seconds>`.
- Mutating routes use `noCache`, which sets `Cache-Control: no-cache, no-store, must-revalidate`.
- Because the header is `public`, CDNs and browsers can cache GET responses for the stated TTL. Content updates can take up to 1800–3600 seconds to appear on public pages.
- No ETag or server-side cache is used.

## 11. File uploads

- **Storage:** `multer.diskStorage` writes to `<cwd>/uploads`. Filenames are `Date.now() + '-' + random + ext`.
- **Limits:** 5 MB per file; only `jpeg|jpg|png|webp` by both MIME type and extension. A rejected file causes a multer error that is not caught by a controller, so it reaches Express's default error handler.
- **Serving:** `express.static` at `/uploads`.
- **Stored value:** the controller writes the absolute URL `${PUBLIC_API_URL}/uploads/<filename>` into the document. Trailing slashes on `PUBLIC_API_URL` are stripped. Changing `PUBLIC_API_URL` does not rewrite existing records.
- **Lifecycle:** files are never deleted by the application (see overview, risk 8).

## 12. Error handling

| Source | Behaviour |
|---|---|
| Service "not found" / "conflict" | Plain object `{ status: 404 \| 409 \| 401, message }`; controller returns that status |
| Mongoose validation / cast errors | No `status`, so 500 with the Mongoose message |
| Invalid ObjectId in `:id` | Mongoose `CastError`, so 500 |
| Multer file-filter / size errors | Passed to Express default error handler (HTML 500 response) |
| Unhandled errors outside controllers | Express default handler |
| Database connection failure at startup | Logged, then `process.exit(1)` |

## 13. Configuration

| Variable | Read in | Required | Behaviour when missing |
|---|---|---|---|
| `MONGO_URL` | `config/db.ts` | yes | Throws at import; the app does not start |
| `SECRET_JWT` | `utils/Auth.ts` | yes | Throws at import; the app does not start |
| `PUBLIC_API_URL` | `config/env.ts` | for project/certificate create and image update | Throws when called (request returns 500) |
| `PORT` | `server.ts` | no | `3000` |
| `CORS_ORIGINS` | `server.ts` | no (not in `.env` template) | Empty allowlist: no cross-origin browser access |

## 14. Deployment architecture

- **Build:** Dockerfile stage 1 (`node:24-alpine`) runs `npm ci`, copies `tsconfig.json` and `src/`, and runs `npm run build` into `dist/`.
- **Runtime:** stage 2 (`node:24-alpine`) runs `npm ci --omit=dev`, copies `dist/` and `uploads/`, sets `NODE_ENV=production`, chowns `/app` to `node`, switches to `USER node`, exposes port `3000`, and runs `npm start`.
- **Not covered by the image:** MongoDB (external via `MONGO_URL`), the environment file (`.dockerignore` excludes `.env`, so variables must be injected at run time), and persistent storage for `uploads/` (see overview, risk 9).
- **Consequence for scaling:** the app is stateless apart from the upload directory, so horizontal scaling needs shared storage for uploads. Otherwise an image uploaded on one replica is missing on the others.

## 15. Known architectural issues

Summary of the risks listed in `00-project-overview.md` (section 5), grouped by layer:

- **Routing and auth:** public registration; authenticated message list cached as `public`; public `GET /api/message/:id`; no role model.
- **Controllers and errors:** validation errors surface as 500; 404 and success envelopes are inconsistent.
- **Services and repositories:** no `runValidators` on updates; repositories return full documents (password hash included).
- **Models:** password length check applied to the hash; `TimeLine.year` is a `String` with a numeric `min` (ignored).
- **Storage:** orphaned files; uploads not persisted by the container.
