# Historical PostgreSQL/PostGIS + FastAPI reference backend

> **Not part of production.** The production platform runs on Cloudflare Free only: Pages + Worker + D1. This directory is retained as historical engineering reference and isolated regression-test material. It is not deployed, has no production host, no supported production deployment workflow, and is not called by the production Worker. Do not provision Render, a VPS, paid PostgreSQL, or any external database for this code.

## Current production contracts

- National public geography and provider data are published as compressed, versioned static artifacts under `site/data/` and served by Cloudflare Pages.
- National read APIs are implemented by `cloudflare/src/national.mjs` and read those published snapshots.
- Resident submissions, reviewer decisions, moderation audit events and approved Beacons are persisted directly in Cloudflare D1 (`GRANTS_DB`).
- `cloudflare/src/community-beacon-integration.mjs` projects approved, unexpired D1 Beacons into the public provider response. There is no external PostgreSQL synchronization outbox.
- The active deployment guide is [Cloudflare Free deployment](../docs/cloudflare-free-deployment.md). The system architecture is [Cloudflare-only architecture](../docs/enterprise/ARCHITECTURE.md).

## Why this source remains

The FastAPI/PostGIS code documents a possible future relational/geospatial implementation and provides regression fixtures for Census hierarchy, PostGIS import semantics, source provenance and agency authorization. It must not be mistaken for the current production database or API.

Do not point `site/data/backend.json` at this backend. Do not configure `NATIONAL_PROVIDER_API_URL` or `COMMUNITY_BEACON_SYNC_TOKEN`. Those external-backend settings have been removed from the Worker production path.

## Regression coverage

The historical backend suite is isolated from production deployment and may run in GitHub Actions with an ephemeral PostgreSQL/PostGIS service container. Passing that suite validates the reference code only; it does not create a durable database, deploy an API or alter Cloudflare production.

The Cloudflare production acceptance suite is `cd cloudflare && npm test`. It validates Worker routes, D1 workflow persistence, independent reviewer enforcement, direct D1 Beacon provider projection, source snapshot handling and the public API contracts.

## Historical source files

- `api.py`: historical FastAPI endpoints.
- `storage.py`, `bootstrap.py`: historical PostgreSQL connection and schema setup.
- `migrations/`: historical PostGIS and agency API schemas.
- `national_import.py`: historical Census/provider import logic.
- `worker.py`: historical background refresh process.
- `tests/`: regression tests for the archived implementation.

No production deployment or service is implied by the presence of these files.
