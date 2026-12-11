# 01 — Business Logic

_Last updated: 2026-12-11. Scope so far: **Course** (specified, not yet implemented). Rules for Projects, Certificates, Timeline, Messages, and Users are not yet documented here; the current behaviour of those is described in `02-system-architecture.md`._

## 1. Course (recorded courses with purchase links)

### 1.1 Purpose

The portfolio lists recorded courses the owner has produced. Each entry shows a cover image, a name, a description, and a link where the visitor can buy the course. Visitors read the list; the owner manages it.

### 1.2 Rules

| ID | Rule |
|---|---|
| CRS-01 | A course has a `name`, `link`, `image`, and `description`. All four are required. |
| CRS-02 | `name` and `description` are trimmed before saving. |
| CRS-03 | `link` must be an absolute `http://` or `https://` URL. It is the purchase destination and is not checked for reachability. |
| CRS-04 | `image` is the course cover. It can come from either source (see CRS-05); either way it is stored as an absolute `http(s)://` URL. |
| CRS-05 | **Image source.** On create, the image is either (a) an uploaded file in the multipart `image` field, stored as `${PUBLIC_API_URL}/uploads/<file>`, or (b) an `image` string in the body that must be an `http(s)://` URL. If both are sent, the uploaded file wins and the body value is ignored. If neither is sent, the request fails with 400. |
| CRS-06 | Uploads accept only `jpeg`, `jpg`, `png`, and `webp`, up to 5 MB (shared limits from `src/config/multer.ts`). A rejected upload returns 400 with the `Unsuccessful` envelope, not an HTML error. |
| CRS-07 | On PATCH, every field is optional. Fields that are present are validated with the same rules as create (validators run on update). |
| CRS-08 | On PATCH, a new image (upload or URL) replaces the old one. If the old image was a local upload, its file is deleted from `uploads/`. |
| CRS-09 | On DELETE, the course is removed. If its image was a local upload, the file is deleted from `uploads/`. The file deletion is best-effort: if it fails, the course is still deleted, and the failure is logged. |
| CRS-10 | Local-file cleanup applies only to URLs that start with `${PUBLIC_API_URL}/uploads/`. External image URLs are never touched. Only the file's basename is used, so a stored value cannot point outside `uploads/`. |
| CRS-11 | Public listing returns all courses, newest first (`createdAt` descending). There is no pagination in this version. |
| CRS-12 | Reading one course by ID is public. An ID that is not a valid 24-character hex ObjectId returns 400. A valid ID with no document returns 404. |
| CRS-13 | Creating, updating, and deleting courses require a valid JWT (`authMiddleware`). Like the rest of the API, any valid token is accepted; there is no role check. |
| CRS-14 | Responses to mutations are never cached (`noCache`). Public GET responses are cached (see `05-api-design.md`). |

### 1.3 Decisions made in this spec

These differ from the existing Project and Certificate behaviour. They are recorded so the Course implementation and any later alignment are deliberate:

| # | Decision | Differs from | Why |
|---|---|---|---|
| D-1 | `image` accepts an upload or an external URL | Project and Certificate accept upload only | Owners may host the cover elsewhere (for example, on the course platform) |
| D-2 | Old and deleted local images are removed | Project and Certificate keep files | Keeps `uploads/` from growing when covers are replaced |
| D-3 | Update validators run (`runValidators: true`) | Other collections skip validation on PATCH | Prevents invalid URLs being saved through PATCH |
| D-4 | Invalid ID returns 400 | Other collections return 500 for cast errors | Matches the spec for courses |
| D-5 | Validation errors return 400 | Other collections return 500 for Mongoose errors | Clear client errors; a shared helper can extend this later |

### 1.4 Edge cases

- **Both an upload and a body `image` are sent:** the upload wins (CRS-05); the body value is discarded.
- **PATCH with no fields and no file:** returns 400 with `No fields to update`, rather than a silent no-op.
- **PATCH that sets `image` to the same local URL:** no file is deleted, because the old and new URL match.
- **Image replaced by an external URL:** the old local file is deleted (CRS-08).
- **PUBLIC_API_URL changed after uploads:** the old files no longer match the prefix (CRS-10), so they are not deleted. They remain in `uploads/` and must be cleaned manually.
- **Upload succeeds but the database write fails:** the uploaded file is left in `uploads/` with no owning course. The create path should delete the file when the write fails (see task list in `08-task-management.md`).
- **Two admins delete the same course:** the second request returns 404.

### 1.5 Out of scope (this version)

- Ordering or featuring specific courses (no `order` field).
- Price, currency, or availability fields.
- Pagination, search, or category filters.
- Tracking clicks on purchase links.
- Image resizing or format conversion.

## 2. Related documents

- `04-database-design.md` — `courses` collection (section 3.6)
- `05-api-design.md` — endpoints, request and response shapes, status codes
- `08-task-management.md` — implementation tasks
