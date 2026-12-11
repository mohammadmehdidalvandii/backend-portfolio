# API Integration Guide

_Last updated: 2026-12-11. For frontend developers. Reflects the current API, with planned changes marked **(planned)**. Full specifications: `05-api-design.md`, `06-security-rules.md`, `07-development-rules.md`._

## 1. Base URL

| Environment | Base URL |
|---|---|
| Local development | `http://localhost:3000` (set `PORT` to change) |
| Production | The value of `PUBLIC_API_URL` configured by the backend owner |

All paths below are relative to the base URL, for example `GET {base}/api/projects`.

Browser access is limited to the origins in the backend's `CORS_ORIGINS` allowlist. If requests fail with a CORS error, ask the backend owner to add your origin (exact scheme, host, and port).

## 2. Authentication

### 2.1 Flow

1. **Register** (`POST /api/user/register`). Open only while no users exist (the user created is `ADMIN`). After that it requires the token of an `ADMIN`; the new user gets role `USER`.
2. **Login** (`POST /api/user/login`) with `email` and `password`. The response contains the token in `data`.
3. **Call protected endpoints** with the header `Authorization: Bearer <token>`.
4. **Token expiry:** 2 hours. There is no refresh endpoint. On `401`, clear the stored token and send the user to login.

```http
GET /api/projects HTTP/1.1
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

Notes:
- The login response also sets an httpOnly `token` cookie. The API does not read it, so send the token in the header.
- Send the header exactly as `Bearer <token>` (one space, no quotes).
- Rate limits (per IP): login 5 failed attempts per 15 minutes (successful logins are not counted); contact form 5 per hour; register 10 per hour; all `/api` routes 300 per 15 minutes. Handle `429` by showing a retry message.

### 2.2 Example

```js
const res = await fetch(`${BASE}/api/user/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const body = await res.json();
if (body.status !== 'successful' && body.status !== 'Successful') throw new Error(body.message);
const token = body.data;  // store securely; see note below
```

Store the token in memory or `sessionStorage`. Do not put it in `localStorage` if you can avoid it.

## 3. Response envelope

Every JSON response has this shape:

```json
{ "status": "Successful", "message": "Get all projects successfully ✅", "data": [] }
```

```json
{ "status": "Unsuccessful", "message": "Project not found" }
```

| Field | Meaning |
|---|---|
| `status` | `Successful` or `Unsuccessful`. Check this, and also the HTTP status. |
| `message` | Human-readable text. Safe to display, but do not parse it. |
| `data` | Present on success when there is a result. Absent on errors and on some deletes. |

- Every error, including the unknown-route 404, uses the same envelope: `{ "status": "Unsuccessful", "message": "…" }`. Validation errors may add a `details` field.
- Malformed JSON bodies return 400 `Invalid JSON body`. An invalid ObjectId in a path returns 400 `Invalid _id` (or `Invalid <field>`) on routes that query by ID, before any service-level check.
- Unexpected server errors return 500 `Internal Server Error` with no internal detail.

## 4. Status codes

| Code | Meaning | Client action |
|---|---|---|
| 200 | Success (read, update, delete) | — |
| 201 | Created | — |
| 400 | Invalid input or ID | Show the `message`; fix the input |
| 401 | Missing, malformed, or expired token | Log in again |
| 403 | Authenticated but not allowed (for example, a non-admin calling register) | Show a permission message |
| 404 | Resource not found | Show "not found" |
| 409 | Duplicate (for example, email already registered) | Ask for a different value |
| 429 | Too many requests | Wait and retry |
| 500 | Server error | Show a generic error; retry later |
| 503 | `/health` only: database not connected | — |

## 5. Caching

GET responses are cached by browsers and CDNs:

| Endpoint group | Cache |
|---|---|
| Projects list / by ID | 30 min / 60 min |
| Certificates by ID and list | 60 min |
| Timeline list / by ID | 30 min / 60 min |
| Courses list / by ID **(planned)** | 30 min / 60 min |
| Message list and by ID (protected) | `private, no-store` (never cached publicly) |

After an admin change, public pages may show old data until the cache expires. To force fresh data during testing, use a hard refresh or a cache-busting query parameter (the API ignores unknown query parameters).

## 6. Uploading images

Projects, certificates, and courses (planned) accept images as `multipart/form-data`:

- Field name: `image` (exactly this name).
- Accepted types: JPEG, JPG, PNG, WebP.
- Maximum size: 5 MB.
- Create: an image is required (projects, certificates). Courses also accept an `https://` image URL in the body instead of a file **(planned)**.
- Update: the image is optional. Sending a new one replaces the old one.

Example:

```js
const form = new FormData();
form.append('name', 'Full-Stack Node.js Bootcamp');
form.append('link', 'https://example.com/courses/nodejs-bootcamp');
form.append('description', 'Recorded course covering Express, MongoDB, and deployment.');
form.append('image', fileInput.files[0]);

await fetch(`${BASE}/api/courses`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },  // do NOT set Content-Type; the browser sets the boundary
  body: form,
});
```

Do not set `Content-Type` yourself for `FormData`; the browser must add the multipart boundary.

Image URLs in responses are absolute (`${PUBLIC_API_URL}/uploads/<file>`) and can be used directly in `<img src>`.

## 7. Endpoints

Fields are listed as they are returned in `data`. Dates are ISO 8601 strings. IDs are 24-character hex strings. `Auth` means `Authorization: Bearer <token>` is required.

### 7.1 Users — `/api/user`

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| POST | `/register` | Open only when no users exist; otherwise admin token | `{ username, email, password }` (password 8 to 72 bytes) | 201, `data`: `_id`, `username`, `email`, `role`, timestamps (no password). 403 for a non-admin token, 409 for a duplicate email |
| POST | `/login` | None | `{ email, password }` | 200, `data`: token string |

Password requirement **(planned, SR-3)**: at least 8 characters.

### 7.2 Projects — `/api/projects`

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| GET | `/` | None | — | 200, `data`: Project[] (newest first) |
| GET | `/:id` | None | — | 200, `data`: Project; 404 if missing |
| POST | `/` | Yes | multipart: text fields + `image` file (required) | 201, `data`: Project |
| PATCH | `/:id` | Yes | multipart or JSON; `image` optional | 200, `data`: Project |
| DELETE | `/:id` | Yes | — | 200 |

Project fields: `_id`, `name`, `title`, `stacks` (string[]), `image` (URL), `demoLink` (http(s) URL), `githubLink` (string[]), `year` (number, ≥ 2020), `role`, `features` (string[]), `shortDescription`, `longDescription`, `createdAt`, `updatedAt`.

### 7.3 Certificates — `/api/certificate`

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| GET | `/` | None | — | 200, `data`: Certificate[] |
| GET | `/:id` | None | — | 200, `data`: Certificate |
| POST | `/` | Yes | multipart + `image` file (required) | 201, `data`: Certificate |
| PATCH | `/:id` | Yes | multipart or JSON; `image` optional | 200 |
| DELETE | `/:id` | Yes | — | 200 |

Certificate fields: `_id`, `title`, `issuer`, `year` (number, ≥ 2020), `credentialId`, `image` (URL), `verificationLink`, `createdAt`, `updatedAt`.

### 7.4 Timeline — `/api/timeline`

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| GET | `/` | None | — | 200, `data`: Timeline[] (newest first) |
| GET | `/:id` | None | — | 200, `data`: Timeline |
| POST | `/` | Yes | JSON | 201, `data`: Timeline |
| PATCH | `/:id` | Yes | JSON (partial) | 200 |
| DELETE | `/:id` | Yes | — | 200 |

Timeline fields: `_id`, `year` (**string**, e.g. `"2024"`), `role`, `company`, `detail`, `achievement` (string[]), `isCurrent` (boolean, default false), timestamps.

### 7.5 Messages — `/api/message`

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| POST | `/` | None (contact form) | `{ name, email, subject, message }` | 201, `data`: Message. Rate-limited: 5 per hour per IP |
| GET | `/` | Yes | — | 200, `data`: Message[] |
| GET | `/:id` | Yes | — | 200, `data`: Message |
| PATCH | `/:id` | Yes | partial, e.g. `{ isRead: true }` | 200 |
| DELETE | `/:id` | Yes | — | 200 |

`GET /api/message` and `GET /api/message/:id` require a token and return `Cache-Control: private, no-store`.

Message fields: `_id`, `name`, `email`, `subject`, `message`, `isRead` (boolean), timestamps.

### 7.6 Courses — `/api/courses` **(planned)**

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| GET | `/` | None | — | 200, `data`: Course[] (newest first) |
| GET | `/:id` | None | — | 200, `data`: Course; 400 invalid ID; 404 missing |
| POST | `/` | Yes | multipart (`image` file) **or** JSON with `image` URL | 201, `data`: Course |
| PATCH | `/:id` | Yes | multipart or JSON; all fields optional | 200, `data`: Course |
| DELETE | `/:id` | Yes | — | 200 |

Course fields: `_id`, `name`, `link` (purchase URL, http(s)), `image` (URL), `description`, `createdAt`, `updatedAt`.

Example response:

```json
{
  "status": "Successful",
  "message": "Get all courses successfully ✅",
  "data": [
    {
      "_id": "65f1c0a2b3d4e5f6a7b8c9d0",
      "name": "Full-Stack Node.js Bootcamp",
      "link": "https://example.com/courses/nodejs-bootcamp",
      "image": "https://api.example.com/uploads/1781779108289-553806926.jpg",
      "description": "Recorded course covering Express, MongoDB, and deployment.",
      "createdAt": "2026-12-01T09:30:00.000Z",
      "updatedAt": "2026-12-01T09:30:00.000Z"
    }
  ]
}
```

### 7.7 Health — `/health`

| Method | Path | Auth | Success |
|---|---|---|---|
| GET | `/health` | None | 200 `{ status: "ok", database: "connected" }`; 503 `{ status: "unhealthy", database: "disconnected" }` |

## 8. Error handling checklist

1. Check the HTTP status first, then `status` in the body.
2. On `400` with validation, show the `message` next to the form.
3. On `401`, discard the token and redirect to login.
4. On `429`, wait before retrying.
5. On `500`, show a generic message; the server does not return internal details in production **(planned)**.
6. Network failures (no response) are not in the envelope; handle them separately.

## 9. Change log for this guide

| Date | Change |
|---|---|
| 2026-12-11 | Initial version. Documents the current API and planned Course endpoints. |
| 2026-12-11 | Phase 1.1 security changes: register is admin-only after bootstrap (401/403), password 8 to 72 bytes, password hash removed from responses, `GET /api/message` and `/:id` require a token, rate limits (429 envelope), new `role` default `USER`. |
