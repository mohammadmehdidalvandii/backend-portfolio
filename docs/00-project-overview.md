# 00 — Project Overview

_Last reviewed: 2026-12-11 (based on the source in `src/`, `package.json`, `tsconfig.json`, and `Dockerfile`)._

## 1. What this project is

`backend` is the REST API behind a personal developer portfolio. It serves the public content of the portfolio (projects, certificates, career timeline), accepts visitor contact messages, and provides a write interface (create / update / delete) for the portfolio owner, who authenticates with a JWT.

The package is named `backend` (version `1.0.0`, ISC license, CommonJS). It is a single Express 5 + TypeScript service backed by MongoDB through Mongoose.

## 2. Who uses it

| Actor | What they do | How they authenticate |
|---|---|---|
| Public visitor (portfolio frontend) | Reads projects, certificates, timeline; submits contact messages | None |
| Portfolio owner / admin | Manages projects, certificates, timeline; reads and triages messages | `POST /api/user/login` → Bearer JWT |
| Anyone | Can register an account via `POST /api/user/register` | None (see risks below) |

## 3. Functional scope

| Area | Mounted at | Capability |
|---|---|---|
| Users | `/api/user` | Register, login (issues a 2-hour JWT) |
| Projects | `/api/projects` | List, get by ID, create (with image upload), update, delete |
| Certificates | `/api/certificate` | List, get by ID, create (with image upload), update, delete |
| Timeline | `/api/timeline` | List, get by ID, create, update, delete (career/experience entries) |
| Messages | `/api/message` | Public contact-form submit; admin list, get by ID, mark/update, delete |
| Uploads | `/uploads/*` | Static serving of uploaded JPEG/PNG/WebP images (max 5 MB) |
| Health | `/health` | Returns 200 when MongoDB is connected, 503 otherwise |

The full endpoint list is in `02-system-architecture.md`.

## 4. Current state of the project

- **Deployment target:** a two-stage Docker image (Node 24 Alpine) that runs as the `node` user on port 3000. Commit `7504c6a` is titled "Prepare portfolio backend for production deployment".
- **Environment:** configured through a `.env` file (loaded with `dotenv/config`). Required variables: `SECRET_JWT`, `MONGO_URL`, `PUBLIC_API_URL`. Optional: `PORT` (default `3000`), `CORS_ORIGINS` (comma-separated allowlist; not in the `.env` template).
- **Testing:** there is no test runner and no lint configuration. `npm test` is a placeholder that exits with code 1. Verification is `npm run build` (TypeScript type-check) plus manual endpoint checks with `npm run dev`.
- **Persistence:** MongoDB only. Uploaded images live on the local filesystem (`<cwd>/uploads`) and are referenced by absolute URL in the database.

## 5. Known gaps and risks

These are observations from reading the code. They are listed so they can be prioritised; they are not yet tracked in `08-task-management.md` (that file does not exist yet).

1. **Public registration grants write access.** `POST /api/user/register` is unauthenticated, and the auth middleware only checks that a JWT signature is valid. It does not check a role. Anyone who registers can call every write endpoint.
2. **Password length is not enforced on the raw password.** The schema's `minLength: 8` is applied to the bcrypt hash (which is always about 60 characters), so it never rejects a short password.
3. **The register response leaks the password hash.** `userServices.create` returns the full Mongoose document, and the `password` field is not excluded (`select: false` is not set).
4. **Message endpoints have inconsistent protection.** `GET /api/message/:id` is public and returns any message by ID. `POST /api/message` is public and unthrottled.
5. **Authenticated responses may be publicly cacheable.** `GET /api/message` sets `Cache-Control: public, max-age=300` before the auth check runs, so shared caches may store admin data.
6. **Update validators are off.** `findOneAndUpdate` is called without `runValidators`, so PATCH requests skip schema validation (for example, the minimum year and URL formats).
7. **Mongoose validation errors return 500.** The controllers map `error.status || 500`, and Mongoose errors have no `status`, so bad input on create often returns 500 instead of 400.
8. **Orphaned image files.** Deleting or replacing a project or certificate does not delete the file in `uploads/`.
9. **Uploads are lost on container recreation.** The Dockerfile copies `uploads/` into the image, and no volume is declared. Images uploaded at runtime live only in the container's writable layer.
10. **Unused dependencies.** `zod` and `express-validator` are declared in `package.json` but never imported.
11. **Inconsistent envelopes.** The 404 handler returns `{ success, error: { status, message } }` instead of `{ status, message }`. The register and login success responses use lowercase `'successful'` instead of `'Successful'`.

## 6. Related documents

- `01-business-logic.md` — not yet created
- `02-system-architecture.md` — layering, request flow, auth, caching, uploads, endpoints
- `03-technology-stack.md` — runtime, dependencies, tooling, Docker
- `04-database-design.md` — collections, fields, validation, relationships
- `CLAUDE.md` (repository root) — agent guidance for working in this codebase
