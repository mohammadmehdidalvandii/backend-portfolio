# 05 — API Design

_Last updated: 2026-12-11. This file holds the contract for endpoints that are specified or changed. The complete inventory of the current (existing) endpoints is in `02-system-architecture.md`, section 7._

## 1. Conventions

These apply to every endpoint, including the planned Course endpoints.

| Topic | Convention |
|---|---|
| Base URL | `http://<host>:<PORT>` (default port 3000) |
| Mount paths | Plural for `/api/projects` and `/api/courses`; singular for `/api/certificate` and `/api/message`; `/api/timeline`; `/api/user` |
| Content type | JSON for request and response bodies. Multipart `multipart/form-data` for endpoints that accept an image. |
| Auth | `Authorization: Bearer <jwt>` for protected endpoints. Token from `POST /api/user/login`, valid for 2 hours. |
| Response envelope | Success: `{ "status": "Successful", "message": "…", "data": … }`. Failure: `{ "status": "Unsuccessful", "message": "…" }`. |
| Cache headers | GET endpoints: `Cache-Control: public, max-age=<s>` via `setCacheHeaders`. Mutations: `Cache-Control: no-cache, no-store, must-revalidate` via `noCache`. |
| Errors | `400` invalid input or ID; `401` missing or invalid token; `404` not found; `500` unexpected. |
| IDs | MongoDB ObjectId: 24 hexadecimal characters. |
| Timestamps | `createdAt` and `updatedAt` (ISO 8601 strings in JSON). |

## 2. Course — `/api/courses`

Mount this router in `src/server.ts` with `app.use('/api/courses', CourseRouter)`.

### 2.1 Course resource shape

Response body for one course:

```json
{
  "_id": "65f1c0a2b3d4e5f6a7b8c9d0",
  "name": "Full-Stack Node.js Bootcamp",
  "link": "https://example.com/courses/nodejs-bootcamp",
  "image": "https://api.example.com/uploads/1781779108289-553806926.jpg",
  "description": "Recorded course covering Express, MongoDB, and deployment.",
  "createdAt": "2026-12-01T09:30:00.000Z",
  "updatedAt": "2026-12-01T09:30:00.000Z"
}
```

Field rules are in `04-database-design.md` (section 3.6) and `01-business-logic.md` (section 1.2).

### 2.2 Endpoints

| # | Method | Path | Auth | Cache | Content type | Success |
|---|---|---|---|---|---|---|
| E-1 | GET | `/api/courses` | Public | `public, max-age=1800` | — | 200 |
| E-2 | GET | `/api/courses/:id` | Public | `public, max-age=3600` | — | 200 |
| E-3 | POST | `/api/courses` | JWT | `no-cache` | `multipart/form-data` or JSON | 201 |
| E-4 | PATCH | `/api/courses/:id` | JWT | `no-cache` | `multipart/form-data` or JSON | 200 |
| E-5 | DELETE | `/api/courses/:id` | JWT | `no-cache` | — | 200 |

Cache durations match the Project list and detail endpoints. Change them here if the portfolio needs fresher course data.

---

#### E-1 `GET /api/courses` — list all courses

- **Auth:** none.
- **Sort:** `createdAt` descending (newest first).
- **Success (200):**

```json
{
  "status": "Successful",
  "message": "Get all courses successfully ✅",
  "data": [ { "_id": "…", "name": "…", "link": "…", "image": "…", "description": "…", "createdAt": "…", "updatedAt": "…" } ]
}
```

- An empty collection returns `200` with `"data": []`.
- No pagination in this version.

---

#### E-2 `GET /api/courses/:id` — get one course

- **Auth:** none.
- **Path parameter:** `id` — 24-character hex ObjectId.

| Status | When | Body `message` |
|---|---|---|
| 200 | Found | `Get course by ID successfully ✅` |
| 400 | `id` is not a valid ObjectId | `Invalid course ID` |
| 404 | No course with this ID | `Course not found` |

---

#### E-3 `POST /api/courses` — create a course

- **Auth:** `Authorization: Bearer <jwt>` required.
- **Content type:** `multipart/form-data` (when uploading a file) or `application/json` (when giving an image URL).

**Request fields**

| Field | Where | Required | Rule |
|---|---|---|---|
| `name` | body | yes | Non-empty string, trimmed |
| `link` | body | yes | Must match `^https?://.+` |
| `description` | body | yes | Non-empty string, trimmed |
| `image` | file field `image` **or** body string `image` | yes (one of the two) | File: jpeg/jpg/png/webp, ≤ 5 MB. URL: must match `^https?://.+`. If both are given, the file wins. |

**Example (multipart)**

```
POST /api/courses
Authorization: Bearer eyJhbGciOi…
Content-Type: multipart/form-data

name=Full-Stack Node.js Bootcamp
link=https://example.com/courses/nodejs-bootcamp
description=Recorded course covering Express, MongoDB, and deployment.
image=@cover.jpg
```

**Example (JSON, external image)**

```json
{
  "name": "Full-Stack Node.js Bootcamp",
  "link": "https://example.com/courses/nodejs-bootcamp",
  "description": "Recorded course covering Express, MongoDB, and deployment.",
  "image": "https://cdn.example.com/covers/nodejs.jpg"
}
```

**Responses**

| Status | When | Body `message` |
|---|---|---|
| 201 | Created | `Course created successfully ✅` (with `data`: the new course) |
| 400 | Required field missing or invalid | the first validation message, for example `Link is required` or `Invalid URL format` |
| 400 | No image (no file and no body `image`) | `Image is required` |
| 400 | Upload rejected (type or size) | `File is (jpeg , jpg , png , webp)` or `File too large` |
| 401 | Missing or invalid token | `No token provided` / `Invalid or expired token` (from middleware) |

**Side effects:** when a file is uploaded and the database write fails, the file is deleted before the error is returned.

---

#### E-4 `PATCH /api/courses/:id` — update a course

- **Auth:** `Authorization: Bearer <jwt>` required.
- **Content type:** `multipart/form-data` or `application/json`. All fields optional.

**Request fields:** `name`, `link`, `description`, and `image` (file or URL) — same rules as E-3. At least one field must be sent.

**Behaviour**

- Only the fields sent are changed.
- If a new image is sent (file or URL), the old local file is deleted after the update succeeds (CRS-08).
- Validators run on the update (`runValidators: true`).

| Status | When | Body `message` |
|---|---|---|
| 200 | Updated | `Course updated successfully ✅` (with `data`: the updated course) |
| 400 | Invalid ID | `Invalid course ID` |
| 400 | No fields and no file sent | `No fields to update` |
| 400 | A sent field fails validation | the validation message |
| 400 | Upload rejected | as E-3 |
| 401 | Missing or invalid token | as E-3 |
| 404 | No course with this ID | `Course not found` |

---

#### E-5 `DELETE /api/courses/:id` — delete a course

- **Auth:** `Authorization: Bearer <jwt>` required.
- **Behaviour:** removes the document, then deletes the local image file if the image was an upload under `${PUBLIC_API_URL}/uploads/` (CRS-09). A failed file deletion is logged, and the response is still 200.

| Status | When | Body `message` |
|---|---|---|
| 200 | Deleted | `Delete course successfully ✅` |
| 400 | Invalid ID | `Invalid course ID` |
| 401 | Missing or invalid token | as E-3 |
| 404 | No course with this ID | `Course not found` |

---

## 3. Shared error responses (Course endpoints)

Errors use the standard envelope:

```json
{ "status": "Unsuccessful", "message": "Course not found" }
```

Course endpoints map errors as follows (this is stricter than the existing endpoints, which return 500 for Mongoose errors; see `01-business-logic.md` decision D-5):

| Cause | Status |
|---|---|
| Invalid ObjectId in path | 400 |
| Mongoose validation error on create or update | 400 |
| Multer error (file type, file size, too many files) | 400 |
| Missing token or invalid token | 401 |
| Document not found | 404 |
| Anything else | 500 (`Internal Server Error`) |

## 4. Impact on existing documents

| Document | Change needed |
|---|---|
| `02-system-architecture.md` section 7 | Add a Courses row group (or link to this file) once implemented |
| `api-integration-guide.md` | Created 2026-12-11 with the planned Course endpoints (§7.6); update once implemented |
| `04-database-design.md` | Done: `courses` collection (section 3.6) |
| `08-task-management.md` | Done: Course implementation tasks |
