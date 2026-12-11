# 07 — Development Rules

_Last updated: 2026-12-11. Status: target rules. Items marked **(current)** describe today's code. Security rules are in `06-security-rules.md`._

## 1. Layering and file layout

Every resource follows `routes → controller → services → repositories → models` (see `02-system-architecture.md` §3).

| Layer | Path | File name |
|---|---|---|
| Routes | `src/routes/` | `<Name>.router.ts` |
| Controllers | `src/controller/` | `<Name>.controller.ts` |
| Services | `src/services/` | `<Name>.services.ts` |
| Repositories | `src/repositories/` | `<Name>.repository.ts` |
| Models | `src/models/` | `<Name>.model.ts` |
| Validation schemas | `src/validation/` | `<Name>.schema.ts` (new) |
| Types | `src/types/` | `<name>.d.ts` |
| Errors and middleware | `src/middleware/`, `src/utils/` | see §2 |

Rules:

- Controllers import services only. Services import repositories and utils. Repositories import models. Models import nothing from the app.
- Keep relative imports without file extensions (CommonJS, `module: NodeNext`).
- Services contain business rules (existence, uniqueness, hashing). Repositories contain query code only.
- Remove unused imports and parameters. Prefix an intentionally unused parameter with `_`.

## 2. Errors

### 2.1 `AppError`

**Rule DR-1.** Services and middleware throw `AppError`, not plain objects.

```ts
// src/utils/AppError.ts
export class AppError extends Error {
    constructor(
        public readonly statusCode: number,
        message: string,
        public readonly details?: unknown,
    ) {
        super(message);
        this.name = 'AppError';
    }
}
```

- Use the factory style for common cases only if it stays short; otherwise `throw new AppError(404, 'Course not found')`.
- `details` is for client-safe extra data (for example, a list of Zod issues). Never put stack traces or database internals in it.
- **(current)** Services throw `{ status, message }` objects, and controllers read `error.status`.

### 2.2 Global error middleware

**Rule DR-2.** One error handler, registered **last** in `server.ts` (after `notFoundMiddleware`), with the four-argument signature `(err, req, res, next)`. Controllers do not build error responses themselves; they call `next(err)` or let the async wrapper forward it.

Mapping:

| Source | HTTP | `message` |
|---|---|---|
| `AppError` | `err.statusCode` | `err.message` |
| Zod error (from `validate`) | 400 | first issue, e.g. `link: Invalid URL format` |
| Mongoose `ValidationError` | 400 | first field message |
| Mongoose `CastError` | 400 | `Invalid <path>` (e.g. `Invalid course ID`) |
| Mongo duplicate key (`code 11000`) | 409 | `<Field> already exists` |
| Multer error (`MulterError`, or the file-filter error) | 400 | `File too large` / `Invalid file type` |
| Malformed JSON body (`SyntaxError` with `body`) | 400 | `Invalid JSON body` |
| Anything else | 500 | `Internal Server Error` (full error logged server-side) |

Response shape: `{ status: 'Unsuccessful', message, details? }`. `details` is included only for validation errors.

- In production, a 500 never includes the underlying error message.
- Log every 500 with its stack trace. Log 4xx only in development.

### 2.3 Async handlers

Express 5 forwards rejected promises from route handlers to the error middleware. Controllers may use `async` functions and throw; they do not need `try/catch` blocks just to format responses. Keep a `try/catch` only when the handler must clean up something first (for example, deleting an uploaded file when a save fails).

## 3. Response envelope

**Rule DR-3.** Every JSON response uses:

```json
{ "status": "Successful", "message": "…", "data": { } }
{ "status": "Unsuccessful", "message": "…" }
```

- `data` is omitted on errors and on deletes that return nothing.
- Use `'Successful'` with a capital S everywhere. (**Current:** register and login use `'successful'`.)
- The 404 handler uses the same envelope. (**Current:** it returns `{ success: false, error: {…} }`.)

## 4. Validation

**Rule DR-4.** Request validation uses Zod (`zod` is already in `package.json`; use it rather than adding another library).

- Schemas live in `src/validation/<Name>.schema.ts`. Export both the schema and the inferred type, for example `export type CreateCourseInput = z.infer<typeof createCourseSchema>`.
- Use the `validate(schema)` middleware for `body`, `params`, and `query`. It runs before the controller.
- The middleware checks each part the schema declares and returns a Zod error on failure (mapped to 400 by DR-2).
- **Express 5 note:** `req.query` is a getter and cannot be reassigned. The middleware stores parsed values in `res.locals.validated` (`{ body, params, query }`), and controllers read from there. Do not assign to `req.query` directly.
- Multipart requests: the Zod schema validates the text fields. The file is checked by multer, not Zod.
- Login and register use the same `validate` middleware. Remove the hand-written `if (!username …)` checks.
- **(current)** `src/validation/AuthValidation.ts` contains plain TypeScript types only, and no runtime validation exists except Mongoose schemas and presence checks.

## 5. Mongoose

**Rule DR-5.** Every update operation uses both options:

```ts
Model.findOneAndUpdate({ _id: id }, data, { new: true, runValidators: true });
```

- Applies to `findOneAndUpdate`, `updateOne`, and `updateMany`.
- Pass only the fields the schema allows. Build the update object from validated input, not from `req.body` directly.
- **(current)** No update uses `runValidators`. The repositories for projects, certificates, timelines, and messages pass `req.body` through.

**Rule DR-6.** Schema validators (`required`, `min`, `match`, `trim`) remain on the model, so writes through any path are checked. Zod validation is the first line; the schema is the second.

**Rule DR-7.** Use `.lean()` for read-only list queries. Do not return documents containing `password` (see `06-security-rules.md` SR-2).

## 6. Caching

**Rule DR-8.** Cache headers match the route's auth status:

| Route type | Header |
|---|---|
| Public GET | `setCacheHeaders(seconds)` → `public, max-age=<s>` |
| Protected GET | `private, no-store` |
| Any mutation (POST, PATCH, DELETE) | `noCache` → `no-cache, no-store, must-revalidate` |

- Never apply a `public` header to a route that requires `authMiddleware`.
- Place `authMiddleware` before the cache middleware on protected routes, so a rejected request does not carry a cache header. (Public routes can place the cache middleware first.)
- **(current)** `GET /api/message` sets `public, max-age=300` before `authMiddleware` runs.

## 7. Build and verification

**Rule DR-9.** Before a change is considered done:

1. `npm run build` completes with **zero** TypeScript errors (the project has `strict`, `noUnusedLocals`, and `noUnusedParameters` enabled).
2. `npm run dev` starts, connects to MongoDB, and responds on `/health`.
3. The changed endpoints are called manually (success, validation failure, auth failure, not found). There is no test runner yet (task REF-5).
4. Docs are updated as `CLAUDE.md` requires: `04` or `05` for schema or route changes; `08` → `09` for task status; `10` for significant decisions; `api-integration-guide.md` for contract changes.

**Rule DR-10.** Do not commit or leave in place: `console.log` of request bodies, tokens, or passwords; commented-out code blocks; `any` in new code (use the inferred Zod or Mongoose types).

## 8. Configuration

- Read environment variables in one place (`src/config/env.ts`, extended as needed). Validate them at startup: `SECRET_JWT`, `MONGO_URL`, `PUBLIC_API_URL` are required; `PORT` defaults to 3000; `CORS_ORIGINS` is required in production (`06-security-rules.md` SR-9).
- Never read `process.env` in controllers or services.

## 9. Naming and style

- Resource names: singular in code (`Course`), plural in collections (`courses`).
- Route paths: plural for collections (`/api/courses`). Existing singular mounts (`/api/certificate`, `/api/message`) stay as they are unless a migration is documented.
- Service and repository objects are named `<name>Services` and `<name>Repository` (existing pattern).
- Controller functions are `async`, one per HTTP action (`getAll`, `getById`, `create`, `update`, `delete`).

## 10. Related documents

- `06-security-rules.md` — security requirements that these rules enforce
- `02-system-architecture.md` — current layering and endpoints
- `08-task-management.md` — tasks that apply these rules
