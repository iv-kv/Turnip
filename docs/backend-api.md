# Turnip backend: guide for frontend work

Short reference for building UI on top of the API. Full, always-up-to-date
details (every field, try requests live): **http://localhost:8000/docs**

## Run it

1. Ask a teammate for the `.env` values and put them in a `.env` file in the repo root.
   Needed keys: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET_KEY`,
   `SEED_DEMO_DATA=true`, `DEMO_USER_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`.
   (Your own values are fine too. Generate secrets with `openssl rand -hex 24`.)
2. `docker compose up --build`
3. Open **http://localhost:5173** (frontend) · **http://localhost:8000/docs** (API docs)
   · **http://localhost:9001/rustfs/console/** (file storage: log in with the two `S3_` keys)

**Copied a new `.env` and the backend can't reach the database?** Postgres keeps the
password it was first created with. Reset your local database (demo data comes back):
`docker compose down -v` and then `docker compose up --build`.

Frontend code changes reload automatically. With `SEED_DEMO_DATA=true` an empty
database gets demo data (below).

**Added or updated an npm package** (`package.json` changed)? Rebuild the frontend and
refresh its `node_modules`: `docker compose up -d --build -V frontend`

## Demo accounts

All demo users share the password from `DEMO_USER_PASSWORD` in `.env`.

| Email | Name | Role |
|---|---|---|
| kari@turnip.test | Kari Nordmann | admin |
| ola@turnip.test | Ola Hansen | engineer |
| ingrid@turnip.test | Ingrid Berg | engineer |
| lars@turnip.test | Lars Johansen | engineer |
| sofie@turnip.test | Sofie Larsen | engineer |
| emil@turnip.test | Emil Olsen | engineer |

Demo projects: Fornebu school, Bjørvika tower, Lysaker bridge. Six demo deviations
spread across them (one without a location).

## Calling the API from the frontend

- **Use `frontend/src/api.ts`.** It already has `login`, `logout`, `getMe`,
  `getDeviations`, `getProjects` and the TypeScript types. Add new calls there, following the same pattern.
- **Always call relative URLs** like `/api/deviations` (never `http://localhost:8000/...`).
  Vite forwards `/api/*` to the backend, so there are no CORS issues.
- **Login is a cookie.** After `login()`, the browser stores an HttpOnly cookie and sends
  it automatically on every request. There is **no token to store or send** in JavaScript.
  The session lasts 8 hours.
- **401** on any request (except login) = session expired → `api.ts` already sends the
  user back to the sign-in screen.

## Roles

| Role | Can do |
|---|---|
| `engineer` | Report deviations, see **only their own** deviations, see projects |
| `admin` | Everything an engineer can, plus see **all** deviations, change any case's case officer, and the user list |

## Endpoints

| Method & path | Who | What |
|---|---|---|
| `POST /api/auth/login` | anyone | Body `{ "email", "password" }` → user. Sets the session cookie. 401 if wrong. |
| `POST /api/auth/logout` | anyone | Removes the session cookie. 204. |
| `GET /api/auth/me` | signed in | The current user. 401 if not signed in. |
| `GET /api/projects` | signed in | All projects, sorted by name. |
| `GET /api/projects/{id}` | signed in | One project. 404 if missing. |
| `GET /api/users` | admin | All users, sorted by name. 403 for engineers. |
| `GET /api/users/{id}` | admin | One user. |
| `GET /api/deviations` | signed in | Newest first. Optional filters `?project_id=` and `?reporter_id=` (admins). Engineers always get only their own. |
| `GET /api/deviations/{id}` | signed in | One deviation. 404 if missing or (for engineers) not theirs. |
| `POST /api/deviations` | signed in | Report a deviation (body below). 201 → the new deviation. The reporter is the signed-in user. |
| `PATCH /api/deviations/{id}` | reporter, case officer or admin | Change `solution` and/or `status`. Admins can also send `case_officer_id` (a user id, or `null` to remove the case officer); 403 for others. |
| `POST /api/analysis/image`, `POST /api/analysis/text` | signed in | Suggestions for a new case (title, category, discipline, phase, `location`, cause, …), or `null`. Placeholder: only recognises the demo cases. |
| `POST /api/deviations/{id}/attachments` | reporter or admin | Upload a photo or voice note (see below). 201 → the attachment. |
| `GET /api/attachments/{id}/file` | reporter or admin | The file itself. Use as `<img src>` / `<audio src>`. |
| `DELETE /api/attachments/{id}` | reporter or admin | Remove a photo or voice note. 204. |
| `GET /api/health` | anyone | `{ "status": "ok", "database": "ok", "storage": "ok" }` |

### Report a deviation: `POST /api/deviations`

```json
{
  "title": "Crack in foundation wall",
  "description": "Hairline crack about 1 m long, next to the drain.",
  "location": "Building A, basement",
  "latitude": 59.8961,
  "longitude": 10.6268,
  "project_id": 1
}
```

| Field | Rules |
|---|---|
| `title` | Required, 1–200 characters, not only spaces (spaces around it are trimmed) |
| `description` | Optional, max 2000 characters. What happened. Leave out when the user sent a voice note instead |
| `location` | Optional, max 200 characters. Where on site, **as text** the user typed or picked |
| `latitude` | Optional, −90 to 90 (decimal degrees, from `navigator.geolocation`) |
| `longitude` | Optional, −180 to 180 |
| `project_id` | Required, must be an existing project (else 404 `Project not found`) |

`description` and `location` are trimmed. Empty or only spaces is stored as `null`.

**Two kinds of location:** `location` is text for people to read. `latitude` +
`longitude` is the GPS point. Use either, both or neither.

**GPS is optional, but as a pair:** send both `latitude` and `longitude`, or leave
both out (e.g. the user denied GPS). Only one of them → 422. Without GPS, both are
`null` in responses.

Photos and a voice note are added **after** creating the deviation, one file per request
(next section). A new deviation has `"attachments": []`.

### Photos and voice notes: `POST /api/deviations/{id}/attachments`

Send the file as a multipart form with the field name **`file`**. Let the browser set the
`Content-Type` header (don't set it yourself, or the boundary goes missing):

```ts
const form = new FormData()
form.append('file', blob, 'voice-note.webm') // a File from <input type="file">, or the recorder's Blob
const response = await fetch(`/api/deviations/${deviationId}/attachments`, {
  method: 'POST',
  body: form,
})
```

| Kind | Accepted types | Per deviation |
|---|---|---|
| `photo` | `image/jpeg`, `image/png`, `image/heic`, `image/heif` | max 5 |
| `audio` (voice note) | `audio/webm` (Chrome/Android), `audio/mp4` (iPhone Safari), `audio/ogg` (Firefox) | max 1 |

- **Max 10 MB per file.** The kind is worked out from the file type, so you don't send it.
- The file's **content is checked**: renaming a PDF to `.jpg` gets a 415.
- **Photos are stored without metadata.** The server decodes each photo and saves a fresh
  copy of its pixels, turned upright: no GPS position, camera, date or colour profile. HEIC is stored as
  JPEG, so `content_type` and `size_bytes` in the response describe the stored copy.
- **Max 50 megapixels per photo** (phones take at most 48), so a small file can't claim huge
  dimensions and fill the server's memory.
- Files are stored under a random name; the uploaded filename is never used.
- The response, and every deviation's `attachments` list, look like this:

```json
{
  "id": 7,
  "deviation_id": 3,
  "kind": "audio",
  "content_type": "audio/webm",
  "size_bytes": 48213,
  "created_at": "2026-12-03T10:15:00Z",
  "url": "/api/attachments/7/file"
}
```

- **Show the file** with `url` directly: `<img src={a.url}>` or `<audio controls src={a.url}>`.
  The login cookie goes along automatically. Files are **never public**: other engineers get 404.
- **Replace the voice note** by deleting the old one first (`DELETE /api/attachments/{id}`),
  then uploading the new one.

| Status | Meaning |
|---|---|
| 400 | Empty file |
| 404 | Deviation (or attachment) doesn't exist, or isn't yours |
| 409 | Already 5 photos, or already a voice note |
| 413 | File larger than 10 MB, or photo larger than 50 megapixels |
| 415 | Type not allowed, the content doesn't match the type, or the photo can't be decoded |

## Data (database tables)

**projects**
| Field | Type | Notes |
|---|---|---|
| `id` | number | |
| `name` | text, max 200 | Unique |
| `created_at` | date-time | Set automatically |

**users**
| Field | Type | Notes |
|---|---|---|
| `id` | number | |
| `name` | text, max 200 | |
| `email` | text, max 320 | Unique, used to log in |
| `role` | `"engineer"` \| `"admin"` | Default `engineer` |
| `created_at` | date-time | |
| `password_hash` | text | bcrypt hash. **Never returned by the API** |

**deviations**
| Field | Type | Notes |
|---|---|---|
| `id` | number | |
| `title` | text, max 200 | |
| `description` | text, max 2000, or `null` | What happened |
| `location` | text, max 200, or `null` | Where on site, as text, e.g. `Building A, 3rd floor` |
| `latitude` | number or `null` | GPS, −90 to 90. Both set or both `null` |
| `longitude` | number or `null` | −180 to 180 |
| `project_id` | number | → projects |
| `reporter_id` | number | → users (who reported it) |
| `created_at` | date-time | Set automatically. ISO string in JSON, e.g. `2026-12-02T09:20:30Z` |
| `attachments` | list | Only in API responses (from the table below), oldest first |

**attachments** (the files themselves are in the S3 storage container, not the database)
| Field | Type | Notes |
|---|---|---|
| `id` | number | |
| `deviation_id` | number | → deviations. Deleted together with the deviation |
| `kind` | `"photo"` \| `"audio"` | |
| `content_type` | text | e.g. `image/jpeg`, `audio/webm` |
| `size_bytes` | number | |
| `created_at` | date-time | |
| `storage_key` | text | Where the file is in storage. **Not returned by the API**: use `url` |

## Errors

| Status | Meaning | `detail` |
|---|---|---|
| 401 | Not signed in / session expired / wrong login | Text |
| 403 | Signed in, but not allowed (e.g. engineer → users) | `"Admins only"` |
| 404 | Not found | Text, e.g. `"Project not found"` |
| 409 / 413 / 415 | Upload refused (see attachments above) | Text, e.g. `"File is larger than 10 MB"` |
| 422 | Invalid input | **List** of problems, each with `loc` (which field) and `msg` |

Example 422:
```json
{ "detail": [ { "loc": ["body", "latitude"], "msg": "Input should be less than or equal to 90" } ] }
```

## Good to know

- **GPS** (`navigator.geolocation`) only works on `http://localhost` or HTTPS. Testing on a
  phone via `http://192.168.x.x:5173` gives no location. The same goes for the
  **microphone** (voice notes).
- **Browse uploaded files** in the storage console (http://localhost:9001/rustfs/console/),
  bucket `turnip-attachments`, folder `deviations/<id>/`.
- Need a new endpoint or field? Ask the backend owner, or check `/docs` first: it is
  generated from the code and is always current.
