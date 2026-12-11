# 04 — Database Design

_Last reviewed: 2026-12-11. Source: `src/models/*.ts`, plus the query code in `src/repositories/*.ts`._

## 1. Overview

- **Database:** MongoDB, accessed through Mongoose `^9.7.0`. The connection string is in `MONGO_URL`; the database name comes from that URL.
- **Collections:** five. Mongoose derives collection names from the model names (lowercased and pluralised).
- **Relationships:** none. No document references another with an `ObjectId`, and there are no populated fields.
- **Timestamps:** every collection uses `timestamps: true`, so each document has `createdAt` and `updatedAt` (Date, set by Mongoose).
- **Indexes:** only the default `_id` index, plus a unique index on `users.email`. Mongoose creates indexes on startup (`autoIndex` defaults to true). All list queries sort by `createdAt` without an index, which is fine at portfolio scale.
- **Binary data:** none. Images are stored on disk; the database holds only their URL.

## 2. Collections at a glance

| Model (`mongoose.model`) | Collection (default) | Purpose | Written by | Read by |
|---|---|---|---|---|
| `User` | `users` | Owner account for the admin API | `POST /api/user/register` | `POST /api/user/login` |
| `Project` | `projects` | Portfolio project entries | `/api/projects` (admin) | `/api/projects` (public) |
| `Certificate` | `certificates` | Certifications | `/api/certificate` (admin) | `/api/certificate` (public) |
| `TimeLine` | `timelines` | Career and experience timeline entries | `/api/timeline` (admin) | `/api/timeline` (public) |
| `Message` | `messages` | Contact-form submissions | `POST /api/message` (public) | `/api/message` (admin) |
| `Course` | `courses` | Recorded courses with purchase links | `/api/courses` (admin) | `/api/courses` (public) |

## 3. Entity definitions

Type abbreviations: **S** String, **N** Number, **B** Boolean, **D** Date, **[S]** array of strings.
"req" = `required` with the message shown. "trim" = whitespace trimmed on save.

### 3.1 `users` (model `User`, `src/models/Users.model.ts`)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `_id` | ObjectId | default | Included in the JWT payload as `data._id` |
| `username` | S | req ("username is required"), trim | |
| `email` | S | req ("email is required"), **unique** | No `trim`, no `lowercase`, no format check. Lookup is exact-match and case-sensitive. |
| `password` | S | req ("password is required"), `minLength: 8` | Stores a **bcrypt hash** (cost 10). The `minLength` check runs against the hash, not the raw password (see below). |
| `role` | S | default `'ADMIN'` | Not checked by any code path |
| `createdAt`, `updatedAt` | D | timestamps | |

Points to note:

- **Password length is not enforced.** `userServices.create` hashes the password before calling `repository.register`, so Mongoose validates a ~60-character hash against `minLength: 8`. The check always passes. The only raw-password check is that the field is non-empty (in the controller).
- **Password is not hidden.** There is no `select: false`, and no `toJSON` transform. `userRepository.findByEmail` uses `.select('+password')`, which would be needed only if the field were hidden. The register response returns the full document, so the hash is included.
- **Email uniqueness is enforced twice:** by the service (`findByEmail` before insert, returns 409) and by the unique index. A race between two registrations can still hit the index and return a 500.
- **Case sensitivity:** `Owner@x.com` and `owner@x.com` can be registered as two different users, and login only matches the exact string.

### 3.2 `projects` (model `Project`, `src/models/Project.model.ts`)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `_id` | ObjectId | default | Used in `/api/projects/:id` |
| `name` | S | req ("Name is required"), trim | Short name / identifier |
| `title` | S | req (message reads "Tile is required" — typo in source), trim | Display title |
| `stacks` | [S] | req ("Stacks are required") | Technology tags |
| `image` | S | req ("Image is required") | Absolute URL: `${PUBLIC_API_URL}/uploads/<file>`; set by the controller |
| `demoLink` | S | req, `match: /^https?:\/\/.+/` ("Invalid URL format") | |
| `githubLink` | [S] | req ("Github link is required"), `match` as above | Declared as an array of strings. The `match` validator is applied to the field; behaviour per element was not tested. |
| `year` | N | req ("Year is required"), `min: 2020` | |
| `role` | S | req ("Role is required") | Not trimmed |
| `features` | [S] | req ("Features are required") | |
| `shortDescription` | S | req | Not trimmed |
| `longDescription` | S | req | Not trimmed |
| `createdAt`, `updatedAt` | D | timestamps | Used for sorting |

### 3.3 `certificates` (model `Certificate`, `src/models/Certificate.model.ts`)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `_id` | ObjectId | default | |
| `title` | S | req, trim | |
| `issuer` | S | req, trim | |
| `year` | N | req, `min: 2020` | |
| `credentialId` | S | req, trim | |
| `image` | S | optional in schema | The controller always sets it on create (`${PUBLIC_API_URL}/uploads/<file>`), so in practice it is required |
| `verificationLink` | S | req, trim | No URL format check (unlike projects) |
| `createdAt`, `updatedAt` | D | timestamps | |

### 3.4 `timelines` (model `TimeLine`, `src/models/TimeLine.model.ts`)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `_id` | ObjectId | default | |
| `year` | **S** | req ("Year is required"), `min: 2020` | `min` applies only to numbers, so it has no effect on this string field. Values such as `"2019"` are accepted. |
| `role` | S | req, trim | |
| `company` | S | req, trim | |
| `detail` | S | req, trim | |
| `achievement` | [S] | req ("Achievement is required") | |
| `isCurrent` | B | default `false` | Marks the current position |
| `createdAt`, `updatedAt` | D | timestamps | |

### 3.5 `messages` (model `Message`, `src/models/Message.model.ts`)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `_id` | ObjectId | default | |
| `name` | S | req, trim | |
| `email` | S | req, trim | No format validation |
| `subject` | S | req, trim | |
| `message` | S | req, trim | |
| `isRead` | B | default `false` | Set by the admin through `PATCH /api/message/:id` |
| `createdAt`, `updatedAt` | D | timestamps | Used for sorting |

### 3.6 `courses` (model `Course`, planned: `src/models/Course.model.ts`)

_Status: specified, not yet implemented. See `01-business-logic.md` (Course rules) and `05-api-design.md` (Course endpoints)._

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `_id` | ObjectId | default | Used in `/api/courses/:id` |
| `name` | S | req ("Name is required"), trim | Course title shown on the portfolio |
| `link` | S | req ("Link is required"), `match: /^https?:\/\/.+/` ("Invalid URL format") | Purchase URL. Same pattern as `demoLink` in projects. |
| `image` | S | req ("Image is required"), `match: /^https?:\/\/.+/` | Cover image. Stored as an absolute URL, either `${PUBLIC_API_URL}/uploads/<file>` (upload) or a client-supplied `https?://` URL. |
| `description` | S | req ("Description is required"), trim | |
| `createdAt`, `updatedAt` | D | timestamps | `createdAt` drives the newest-first sort |

Points to note:

- The `match` on `image` accepts both upload-generated and external URLs, because both start with `http(s)://` (the upload URL is built from `PUBLIC_API_URL`, which must be an absolute URL).
- Course is the only collection that validates `image` as a URL. Project and Certificate store `image` without a format check.
- Updates to courses run with `runValidators: true` (see section 5). This is a departure from the other collections.
- Cleanup: when a course's `image` points to a local upload, deleting the course or replacing the image also deletes the file from `uploads/` (see section 8).

## 4. Field-level summary of validation

| Collection | Required fields | Format / range rules | Unique |
|---|---|---|---|
| users | username, email, password | password `minLength` (applies to hash) | email |
| projects | name, title, stacks, image, demoLink, githubLink, year, role, features, shortDescription, longDescription | demoLink and githubLink must start with `http://` or `https://`; year ≥ 2020 | — |
| certificates | title, issuer, year, credentialId, verificationLink | year ≥ 2020 | — |
| timelines | year, role, company, detail, achievement | year `min` ignored (string) | — |
| messages | name, email, subject, message | none on email | — |
| courses | name, link, image, description | link and image must start with `http://` or `https://` | — |

## 5. Write paths and their validation coverage

| Operation | Code path | Mongoose validators run? |
|---|---|---|
| Create (project, certificate, timeline, message, user) | `Model.create(data)` | **Yes** |
| Update (project, certificate, timeline, message) | `Model.findOneAndUpdate({ _id }, data, { new: true })` | **No** — `runValidators` is not set, so `required`, `min`, and `match` are not checked on PATCH. Casting still happens. |
| Update (course) | `Model.findOneAndUpdate({ _id }, data, { new: true, runValidators: true })` | **Yes** — required spec: validators run on PATCH |
| Delete | `Model.findOneAndDelete({ _id })` | n/a |

Updates also take the request body as-is (`...req.body`). Mongoose strict mode drops fields that are not in the schema, so arbitrary keys are ignored, but any schema field can be changed by any authenticated caller.

## 6. Read paths

| Query | Used by | Sorting |
|---|---|---|
| `Model.find({}).sort({ createdAt: -1 }).lean()` | project, certificate, timeline, message lists | `createdAt` descending |
| `Model.findById(id)` | get by ID (certificate, project, timeline), service existence checks | — |
| `Model.findById(id).lean()` | message get by ID | — |
| `UserModel.findOne({ email }).select('+password')` | login | — |
| `UserModel.findById(id)` | defined but not used by any service | — |
| `Course.find({}).sort({ createdAt: -1 }).lean()` (planned) | `GET /api/courses` | `createdAt` descending |
| `Course.findById(id)` (planned) | `GET /api/courses/:id`, PATCH/DELETE existence check | — |

`Model.find` is called without a limit or pagination, so responses grow with the collection.

## 7. Cross-collection behaviour

- There are no foreign keys or cascading deletes. Deleting a record does not affect others.
- Certificates, projects, and the timeline are independent. Ordering is by `createdAt` only; there is no manual `order` field.
- The JWT contains the user `_id`, but no other code uses it to join data.

## 8. File storage relationship (not in the database)

- Project and certificate `image` fields store `${PUBLIC_API_URL}/uploads/<filename>`.
- The file lives at `<cwd>/uploads/<filename>` and is served by `express.static`.
- Deleting or updating a record does not remove the old file, so files accumulate (`00-project-overview.md`, risk 8). **Exception (planned Course behaviour):** deleting a course, or replacing its image, removes the previous local file. The file is removed only if the stored URL starts with `${PUBLIC_API_URL}/uploads/`, and only the basename is used, so no path outside `uploads/` can be touched. A failed unlink is logged and does not fail the request.
- Changing `PUBLIC_API_URL` does not update stored URLs, so existing records keep the old host. For courses, this also means their files will no longer match the prefix and will not be cleaned up.

## 9. Known data-model issues

| # | Issue | Where | Effect |
|---|---|---|---|
| 1 | Password `minLength` checked against the hash | users | Short raw passwords are accepted |
| 2 | Password not hidden from queries or responses | users | Hash returned by `register` and by any query that returns the document |
| 3 | `min` on a string field | timelines.year | Year is not range-checked |
| 4 | No validators on updates | projects, certificates, timelines, messages | PATCH can set invalid or empty values |
| 5 | Email not normalised | users | Duplicate accounts possible with different letter case |
| 6 | `role` unused | users | No role-based access control |
| 7 | Typo in validation message | projects.title | "Tile is required" shown to clients |
| 8 | Inconsistent number vs string for `year` | projects and certificates use Number; timelines uses String | Clients must send different types |
| 9 | No pagination on list queries | all lists | Response size grows with data |
| 10 | Orphaned image files | uploads folder (projects, certificates) | Storage leak on delete or image replacement. Courses are planned to clean up. |
