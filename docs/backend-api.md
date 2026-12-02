# Turnip backend: guide for frontend work

Short reference for building UI on top of the API. Full, always-up-to-date
details (every field, try requests live): **http://localhost:8000/docs**

## Run it

1. Ask a teammate for the `.env` values and put them in a `.env` file in the repo root.
   Needed keys: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET_KEY`,
   `SEED_DEMO_DATA=true`, `DEMO_USER_PASSWORD`.
2. `docker compose up --build`
3. Open **http://localhost:5173** (frontend) · **http://localhost:8000/docs** (API docs)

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
  `getDeviations` and the TypeScript types. Add new calls there, following the same pattern.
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
| `admin` | Everything an engineer can, plus see **all** deviations and the user list |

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
| `GET /api/health` | anyone | `{ "status": "ok", "database": "ok" }` |

### Report a deviation: `POST /api/deviations`

```json
{
  "title": "Crack in foundation wall",
  "latitude": 59.8961,
  "longitude": 10.6268,
  "project_id": 1
}
```

| Field | Rules |
|---|---|
| `title` | Required, 1–200 characters, not only spaces (spaces around it are trimmed) |
| `latitude` | Optional, −90 to 90 (decimal degrees, from `navigator.geolocation`) |
| `longitude` | Optional, −180 to 180 |
| `project_id` | Required, must be an existing project (else 404 `Project not found`) |

**Location is optional, but as a pair:** send both `latitude` and `longitude`, or leave
both out (e.g. the user denied GPS). Only one of them → 422. Without location, both are
`null` in responses.

Photo upload is **not built yet**: `photo_path` is always `null` for now.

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
| `photo_path` | text or `null` | Photo upload coming later |
| `latitude` | number or `null` | −90 to 90. Both set or both `null` |
| `longitude` | number or `null` | −180 to 180 |
| `project_id` | number | → projects |
| `reporter_id` | number | → users (who reported it) |
| `created_at` | date-time | Set automatically. ISO string in JSON, e.g. `2026-12-02T09:20:30Z` |

## Errors

| Status | Meaning | `detail` |
|---|---|---|
| 401 | Not signed in / session expired / wrong login | Text |
| 403 | Signed in, but not allowed (e.g. engineer → users) | `"Admins only"` |
| 404 | Not found | Text, e.g. `"Project not found"` |
| 422 | Invalid input | **List** of problems, each with `loc` (which field) and `msg` |

Example 422:
```json
{ "detail": [ { "loc": ["body", "latitude"], "msg": "Input should be less than or equal to 90" } ] }
```

## Good to know

- **GPS** (`navigator.geolocation`) only works on `http://localhost` or HTTPS. Testing on a
  phone via `http://192.168.x.x:5173` gives no location.
- Need a new endpoint or field? Ask the backend owner, or check `/docs` first: it is
  generated from the code and is always current.
