# Turnip

Turnip webapp lets construction engineers report deviations from the building site on their
phone, in as few clicks as possible. School project for Agile PRO203.

**Stack:** React + TypeScript + Vite (`frontend/`), FastAPI + PostgreSQL (`backend/`),
RustFS for photos and voice notes.

## Getting started

```
docker compose up --build
```

- App: http://localhost:5173
- API docs: http://localhost:8000/docs

## Tests

CI runs both on every pull request.

**Backend** (pytest), with the containers running:

```
docker compose exec backend pytest
```

They use their own database (`turnip_test`, created fresh on each run), so your dev data
is never touched.

**Frontend** (Vitest), with the containers running:

```
docker compose exec frontend npm test
```

Or without Docker, from the `frontend` folder: `npm test` (`npm run test:watch` reruns the
tests on every save).

After pulling new dependencies, rebuild once: `docker compose up -d --build -V frontend`
(`-V` gives the container a fresh `node_modules`, otherwise it keeps the old one).

## Documentation

- [Backend API guide](docs/backend-api.md): everything for building the frontend on the API
  - Demo accounts (admin and engineers) and demo projects
  - Roles: what engineers and admins can see and do
  - All endpoints, including photo and voice note uploads
  - Database tables, error codes and tips (GPS, microphone)
