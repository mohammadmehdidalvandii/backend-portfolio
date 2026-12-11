# 03 — Technology Stack

_Last reviewed: 2026-12-11. Versions are the ranges declared in `package.json`; the exact resolved versions are in `package-lock.json`._

## 1. Runtime

| Item | Value | Source |
|---|---|---|
| Language | TypeScript (`typescript` `^6.0.3`) | `package.json` devDependencies |
| JavaScript runtime | Node.js 24 (Alpine image) | `Dockerfile` (`node:24-alpine`); no `engines` field in `package.json` |
| Module system | CommonJS (`"type": "commonjs"`) | `package.json` |
| Module resolution | `NodeNext` | `tsconfig.json` |
| Compile target | ES2022 | `tsconfig.json` |
| Entry point | `dist/server.js` (`main` and `start` script) | `package.json` |

## 2. Framework and libraries (runtime dependencies)

| Package | Range | Used for | Where used |
|---|---|---|---|
| `express` | `^5.2.1` | HTTP server, routers, middleware | `src/server.ts`, all routes |
| `mongoose` | `^9.7.0` | MongoDB ODM: schemas, queries, connection | `src/models/*`, `src/repositories/*`, `src/config/db.ts`, `src/server.ts` (readyState) |
| `multer` | `^2.2.0` | Multipart upload parsing and disk storage | `src/config/multer.ts`, routes for Projects and Certificates |
| `jsonwebtoken` | `^9.0.3` | Sign and verify JWT | `src/utils/Auth.ts` |
| `bcryptjs` | `^3.0.3` | Password hashing and comparison (pure JS) | `src/utils/Auth.ts` |
| `helmet` | `^8.2.0` | Security headers | `src/server.ts` |
| `cors` | `^2.8.6` | CORS with an origin allowlist and credentials | `src/server.ts` |
| `cookie-parser` | `^1.4.7` | Parse cookies (the `token` cookie is set but not read) | `src/server.ts` |
| `morgan` | `^1.11.0` | HTTP request logging (`dev` format) | `src/server.ts` |
| `dotenv` | `^17.4.2` | Load `.env` (`import 'dotenv/config'`) | `src/server.ts` |
| `nodemon` | `^3.1.14` | Watch-and-restart in development | `dev` script (listed under `dependencies`, not `devDependencies`) |

### Declared but unused

| Package | Range | Status |
|---|---|---|
| `zod` | `^4.4.3` | Not imported anywhere in `src/` |
| `express-validator` | `^7.3.2` | Not imported anywhere in `src/` |

The request-body types in `src/validation/AuthValidation.ts` are plain TypeScript types, so no runtime validation library is in use. Input is currently validated only by Mongoose schemas and the presence checks in the user controller.

## 3. Type definitions (devDependencies)

| Package | Range |
|---|---|
| `@types/express` | `^5.0.6` |
| `@types/node` | `^25.9.3` |
| `@types/multer` | `^2.1.0` |
| `@types/cors` | `^2.8.19` |
| `@types/cookie-parser` | `^1.4.10` |

Also in `dependencies` (used only for types): `@types/bcryptjs` `^2.4.6`, `@types/jsonwebtoken` `^9.0.10`, `@types/morgan` `^1.9.10`.

`tsconfig.json` sets `"types": ["node", "express"]`, so `@types/multer` is loaded through `src/types/express.d.ts`, and `@types/cookie-parser`, `@types/cors`, and `@types/morgan` are picked up from their imports.

## 4. TypeScript configuration

From `tsconfig.json`:

| Option | Value | Effect |
|---|---|---|
| `strict` | `true` | Full strict type checking |
| `noImplicitAny` | `true` | No implicit `any` |
| `strictNullChecks` | `true` | Null/undefined checked |
| `noUnusedLocals` | `true` | Unused imports or variables fail the build |
| `noUnusedParameters` | `true` | Unused function parameters fail the build (use `_` prefix) |
| `rootDir` | `./src` | Only `src/` is compiled |
| `outDir` | `./dist` | Output directory |
| `sourceMap` | `true` | `.js.map` files emitted |
| `incremental` | `true` | Writes `tsconfig.tsbuildinfo` (git-ignored) |
| `esModuleInterop` | `true` | Default imports from CommonJS packages |
| `skipLibCheck` | `true` | Declaration files in `node_modules` are not type-checked |
| `resolveJsonModule` | `true` | JSON imports allowed |
| `moduleDetection` | `force` | Every file is treated as a module |

Include: `src/**/*`. Exclude: `node_modules`, `dist`.

## 5. npm scripts

| Script | Command | Purpose |
|---|---|---|
| `dev` | `nodemon --watch src --exec ts-node src/server.ts` | Development server; restarts on changes under `src/` |
| `build` | `tsc` | Type-check and compile to `dist/` (the only verification step in the project) |
| `start` | `node dist/server.js` | Production start; does not rebuild |
| `test` | `echo "Error: no test specified" && exit 1` | Placeholder; no test runner installed |

There is no lint script, formatter config, or test framework.

## 6. Configuration and environment

- Loaded through `dotenv/config` from `.env` in the working directory.
- Variables: `MONGO_URL`, `SECRET_JWT`, `PUBLIC_API_URL`, `PORT`, `CORS_ORIGINS`. Values are not recorded in documentation.
- `.env` is git-ignored and excluded from the Docker build context.

## 7. Container and deployment

From `Dockerfile` (two stages, both `node:24-alpine`):

| Stage | Steps |
|---|---|
| `builder` | `WORKDIR /app` → copy `package*.json` → `npm ci` → copy `tsconfig.json` and `src/` → `npm run build` |
| `production` | `WORKDIR /app` → `NODE_ENV=production` → copy `package*.json` → `npm ci --omit=dev` and `npm cache clean --force` → copy `dist/` from builder → copy `uploads/` → `chown -R node:node /app` → `USER node` → `EXPOSE 3000` → `CMD ["npm", "start"]` |

Build-context exclusions (`.dockerignore`): `node_modules`, `dist`, `.env`, `.env.*`, `.git`, `.gitignore`, `npm-debug.log*`, `*.tsbuildinfo`, `coverage`.

Notes:
- `nodemon` is in `dependencies`, so it is installed in the production image even though only development uses it.
- The image does not declare a `VOLUME` for `uploads/`.
- The image has no `HEALTHCHECK`. The `/health` endpoint is available for an external probe.

## 8. External services

| Service | Connection | Required |
|---|---|---|
| MongoDB | `MONGO_URL` (via Mongoose `connect`) | Yes; the process exits if the connection fails at startup |
| Filesystem | `<cwd>/uploads` (read/write) | Yes |

No email, object storage, message queue, or third-party API is used.

## 9. Tooling summary

| Concern | Tool in use |
|---|---|
| Package manager | npm (`package-lock.json` committed) |
| Type checking and build | `tsc` |
| Dev reload | `nodemon` + `ts-node` |
| Logging | `morgan` (`dev` format) to stdout; application logs via `console.log` / `console.error` |
| Tests | None |
| Lint and format | None configured |
| CI/CD | None in the repository |

## 10. Known stack issues

- **Unused runtime dependencies:** `zod` and `express-validator` (see section 2). Remove them or adopt them for input validation.
- **Dependency placement:** `nodemon` and `@types/*` packages are in `dependencies` rather than `devDependencies`, which enlarges the production install.
- **No test or lint setup:** regressions are caught only by `npm run build` and manual testing.
- **Logging:** request logs use `morgan` but application errors use `console.log` with an unstructured message.
