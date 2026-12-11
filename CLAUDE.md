# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install            # install deps (package-lock.json is committed; use npm ci for clean installs)
npm run dev            # nodemon + ts-node, reloads on changes under src/
npm run build          # tsc -> dist/ (required before npm start)
npm start              # node dist/server.js (production; does not rebuild)
```

- There is **no test runner** (`npm test` is a placeholder that exits 1) and **no lint config**. Verify changes with `npm run build` (type-check) and by hitting the endpoints with `npm run dev`.
- No Docker-side commands are needed for local work; `Dockerfile` is a two-stage build (`npm run build` in stage 1, `npm ci --omit=dev` + `dist/` + `uploads/` in stage 2, runs as `node` user on port 3000).

## Environment

Loaded via `dotenv/config` from `.env` in the project root (the file exists locally; never print or commit its values).

| Variable | Used by | Notes |
|---|---|---|
| `SECRET_JWT` | `src/utils/Auth.ts` | Required. Module throws at import if missing, so the app won't start. |
| `MONGO_URL` | `src/config/db.ts` | Required. Throws at import if missing. |
| `PUBLIC_API_URL` | `src/config/env.ts` | Required for project/certificate create and image update. Prefixed onto upload paths stored in the DB (`${PUBLIC_API_URL}/uploads/<file>`). Trailing slashes are stripped. |
| `PORT` | `src/server.ts` | Defaults to 3000. |
| `CORS_ORIGINS` | `src/server.ts` | Comma-separated allowlist. Read by code but not in the `.env` template. |

## Architecture

**Layering:** every resource follows `routes/` → `controller/` → `services/` → `repositories/` → `models/` (Mongoose). Resource files are named `<Name>.<layer>.ts` (e.g. `Project.router.ts`, `Project.controller.ts`). Route modules are mounted in `src/server.ts`.

**Mounted paths are inconsistent:** `/api/user`, `/api/projects` (plural), but `/api/certificate`, `/api/message` (singular), and `/api/timeline`. Check `server.ts` before assuming a URL.

**Error flow:** services throw plain objects shaped `{ status, message }` (not `Error` instances). Controllers catch them and map `error.status || 500` into the response. Responses use the envelope `{ status: 'Successful' | 'Unsuccessful', message, data? }`. Follow this shape when adding endpoints.

**Auth:** `authMiddleware` (`src/middleware/auth.middleware.ts`) expects `Authorization: Bearer <jwt>`, verifies it through `utils/Auth.ts`, and only calls `next()`. It does not attach the user to `req`. It is applied per route, not globally. Protection is inconsistent across routers: Project and Certificate writes are protected, Timeline writes are protected, and Message `GET /`, `PATCH`, and `DELETE` are protected, while Message `POST` and `GET /:id` are public. User `register` and `login` are unauthenticated. Tokens are signed with `{ data: { _id } }` and expire in 2h.

**Caching:** GET routes set `Cache-Control` via `setCacheHeaders(seconds)` (`cacheControl.middleware.ts`). Mutating routes use `noCache`. Add both when creating a new route, matching the existing pattern.

**Uploads:** `src/config/multer.ts` writes to `<cwd>/uploads` with a timestamp-random filename, enforces a 5MB limit, and allows jpeg/jpg/png/webp only. `server.ts` serves that directory at `/uploads`. Because the path is relative to `process.cwd()`, run the server from the backend root. The DB stores absolute URLs, so changing `PUBLIC_API_URL` does not rewrite existing records.

**Entry point:** `src/server.ts` builds the Express app and listens only after `connectToDB()` succeeds (exit 1 on failure). It also exposes `GET /health`, which returns 503 when Mongo is disconnected.

## Gotchas

- `src/types/express.d.ts` augments `Request` with `file`/`files` and exports the `ExpressHandler` type. Multer types come from `@types/multer`.
- `tsconfig.json` has `noUnusedLocals` and `noUnusedParameters` on, so unused imports or params fail `npm run build`.
- The module system is CommonJS (`"type": "commonjs"`) with `module: NodeNext`. Keep relative imports without file extensions, as the existing code does.
- `README.md` is partly stale: it references a `.env.example` that doesn't exist, and its note about a broken `dev` script no longer applies. Trust `package.json` and this file.

## Context & Documentation Files

All architectural specs, business rules, and task logs live in `docs/` (update this path to match your actual context folder):

- **Before any task:** Read `02-system-architecture.md`, `05-api-design.md`, `06-security-rules.md`, and `07-development-rules.md` to ensure new code aligns with target standards.
- **When touching data or core flows:** Read `01-business-logic.md` and `04-database-design.md`.
- **Before refactoring or adding features:** Check `08-task-management.md` and `10-execution-history.md`.
- **After completing any task:**
  1. Update `04-database-design.md` or `05-api-design.md` if schemas or routes changed.
  2. Move finished items from `08-task-management.md` to `09-completed-tasks.md`.
  3. Record significant technical decisions in `10-execution-history.md`.
  4. Update `api-integration-guide.md` if any endpoint contract, auth flow, or response shape changed.

## Refactoring & New Feature Direction

- Keep backward compatibility with existing response envelopes (`{ status: 'Successful' | 'Unsuccessful', message, data? }`) unless explicitly migrating a route documented in `05-api-design.md`.
- Fix known security gaps (such as public user registration and `GET /api/message/:id` exposure) according to `06-security-rules.md`.
- Always run `npm run build` before concluding any code change to verify zero TypeScript compilation errors.