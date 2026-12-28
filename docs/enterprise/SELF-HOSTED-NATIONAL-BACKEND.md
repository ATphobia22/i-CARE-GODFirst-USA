# Self-hosted national backend and production operations

## Architecture decision

Render is not part of this deployment. The national API and persistent database run on a Linux host controlled by the project. The existing Cloudflare Pages frontend and Cloudflare Worker/D1 public edge API remain in service; this deployment adds the national PostGIS system behind the existing moderated synchronization boundary.

| Responsibility | Open-source / controlled component |
|---|---|
| Application runtime | Docker Engine and Docker Compose |
| National API | Existing FastAPI application in backend/api.py |
| Persistent spatial database | PostgreSQL 17 + PostGIS |
| Background refresh | Existing backend.worker process |
| HTTPS and reverse proxy | Caddy with automatic certificate management |
| Build and release | GitHub Actions, Docker Buildx, SSH with pinned host keys |
| Encrypted database backup | PostgreSQL custom-format dump + age |
| Optional off-host backup copy | rclone to an operator-controlled S3-compatible or other configured remote |
| Frontend and edge API | Existing Cloudflare Pages / Workers / D1 deployment |

Docker Compose is selected over adding a second PaaS control plane because the repository already defines the complete multi-service application in compose.yaml. Dokku is a viable open-source single-host PaaS, but adding it alongside Compose would duplicate routing, deployment and service lifecycle ownership.

## Open-source references

- Docker Engine and Compose: https://docs.docker.com/engine/ and https://docs.docker.com/compose/
- Caddy automatic HTTPS: https://caddyserver.com/docs/automatic-https
- PostGIS: https://postgis.net/ and https://github.com/postgis/docker-postgis
- Dokku alternative PaaS: https://dokku.com/docs/
- pgvector for future embedding-based retrieval: https://github.com/pgvector/pgvector
- pg_tileserv for PostGIS-backed vector tiles: https://github.com/CrunchyData/pg_tileserv
- GeoServer for OGC map services: https://geoserver.org/
- age file encryption: https://github.com/FiloSottile/age
- WAL-G, an alternative for WAL archiving and point-in-time recovery: https://github.com/wal-g/wal-g

The production stack uses PostGIS directly for authoritative spatial storage and queries. It does not publish fabricated polygons: current Census centroid coordinates are routing references, not geographic boundaries. pg_tileserv/GeoServer should only be enabled after authoritative Census boundary geometries are imported and validated.

The current API's PostgreSQL full-text indexes are lexical retrieval, not embedding-based semantic search. pgvector is a credible next extension, but it must be paired with a selected embedding model, fixed vector dimensions, reproducible model/version metadata, and tested re-indexing. No empty vector columns or invented embeddings are introduced in this cutover.

## Host requirements

Use a dedicated Ubuntu Server 24.04 LTS host with:

- A public static IPv4 address and DNS A/AAAA record for the API hostname.
- At least 4 vCPU, 8 GiB RAM and 100 GiB SSD for the initial national import and concurrent API/worker/database workload. Larger provider and boundary datasets may require more.
- A persistent disk with tested snapshots or off-host backups.
- Inbound TCP 22 (restricted to trusted administration IPs where practical), TCP 80/443 and UDP 443. PostgreSQL port 5432 is never public.
- A dedicated non-root deployment account with SSH public-key authentication.

The Compose database volume is persistent, the API binds only to loopback, and Caddy is the only public container. Docker group membership is root-equivalent; protect the deployment account and key as privileged infrastructure credentials.

## First-time installation

1. Create the Linux host, assign its static address and point the API DNS hostname at it.
2. SSH to the host as the dedicated deployment account.
3. Clone the public repository into /opt/icare-godfirst-usa:

   ```sh
   sudo install -d -o "$USER" -g "$USER" -m 0750 /opt/icare-godfirst-usa
   git clone https://github.com/ATphobia22/i-CARE-GODFirst-USA.git /opt/icare-godfirst-usa
   cd /opt/icare-godfirst-usa
   ```

4. Install Docker, Compose, firewall rules, fail2ban, age and system packages:

   ```sh
   scripts/ops/install-ubuntu-host.sh "$USER"
   ```

5. Log out and back in so Docker group membership takes effect.
6. Generate unique database, admin and Beacon synchronization credentials:

   ```sh
   scripts/ops/configure-production.sh
   ```

   This creates mode-0600 .env and .deployment-secrets files and a private age backup identity. The synchronization token is generated once and shared with the Worker only through GitHub Actions secrets. Do not place credentials in Git or chat.

7. Add the DNS record and confirm ports 80/443 reach this host. Start the full stack:

   ```sh
   docker compose --profile public config --quiet
   docker compose --profile public up -d --build
   docker compose ps
   ```

   First boot runs the idempotent schema/bootstrap and national Census/provider snapshot import before Uvicorn starts. The API readiness endpoint intentionally remains unhealthy until the import and PostGIS checks pass.

8. Verify local and public readiness:

   ```sh
   curl --fail --show-error https://YOUR_CONFIGURED_API_HOSTNAME/healthz
   curl --fail --show-error https://YOUR_CONFIGURED_API_HOSTNAME/readyz
   curl --fail --show-error 'https://YOUR_CONFIGURED_API_HOSTNAME/v1/national/geographies?parent_geoid=18'
   curl --fail --show-error 'https://YOUR_CONFIGURED_API_HOSTNAME/v1/national/providers?zip=47620&radius=25&limit=5'
   ```

   Replace the hostname with the exact value entered during configuration. Readiness must report 56 jurisdictions, at least 3,000 counties, 10,000 places, 20,000 subdivisions, 30,000 ZIP geographies, 40,000 providers, five sources, a completed import and a PostGIS version.

## GitHub Actions deployment

Configure repository Actions variables:

- BACKEND_DEPLOY_HOST: the host DNS name or IP.
- BACKEND_DEPLOY_USER: the dedicated deployment account.
- BACKEND_DEPLOY_PORT: SSH port (22 unless deliberately changed).
- BACKEND_DEPLOY_PATH: /opt/icare-godfirst-usa.
- NATIONAL_BACKEND_URL: public HTTPS origin, without a trailing slash.

Configure repository Actions secrets:

- BACKEND_DEPLOY_SSH_KEY: private SSH key authorized for the deployment account.
- BACKEND_DEPLOY_KNOWN_HOSTS: the host key line collected and independently verified by the operator.

The workflow builds the backend image, connects only to the pinned SSH host key, checks out the triggering main commit on the server, validates Compose, builds and starts the services, then checks public HTTPS readiness, national counts, PostGIS, GEOID hierarchy and provider query contracts. Missing deployment settings cause a clearly marked build-only run, never a false production success.

## Cloudflare Worker connection

After the national API is externally ready:

1. Read NATIONAL_BACKEND_URL and COMMUNITY_BEACON_SYNC_TOKEN from the private .deployment-secrets file.
2. Set NATIONAL_BACKEND_URL as a GitHub Actions variable.
3. Set COMMUNITY_BEACON_SYNC_TOKEN as a GitHub Actions secret. It must exactly match the backend's .env value.
4. Configure Cloudflare API credentials and two independent reviewer identities/tokens and explicit jurisdiction allowlists as documented in the Cloudflare production workflow.
5. Enable exactly one Worker deployment lane. If GitHub Actions deploys the Worker, pause Workers Builds auto-deploy first; never run both deployment lanes concurrently.
6. Run the Cloudflare workflow and verify Worker health, version, audit and national provider synchronization routes.

Do not change site/data/backend.json until the Worker and national API both pass their live checks. The current verified public Worker remains the frontend API until the cutover is proven.

## Backups and recovery

The configuration script creates an age encryption identity under $HOME/.config/icare-godfirst/backup-identity.txt. Copy this private identity into an offline secure vault before relying on backups. Losing the identity makes encrypted backups unrecoverable.

Install the daily 03:17 UTC backup timer:

```sh
scripts/ops/install-backup-timer.sh
```

Run a backup immediately and verify its restore-list integrity:

```sh
scripts/ops/backup-postgres.sh
systemctl list-timers icare-postgres-backup.timer
```

Backups are encrypted before being retained locally. For disaster recovery, configure an rclone remote in the private .env file as BACKUP_RCLONE_REMOTE; the backup script uploads the encrypted object after local integrity validation. Periodically restore a backup into an isolated PostgreSQL/PostGIS instance and run the national readiness checks. A backup that has never been restored is not a verified recovery plan.

## Operations and release safety

- Inspect: docker compose ps, docker compose logs --tail=200 api worker db proxy.
- Restart API: docker compose restart api.
- Deploy a known main revision: use the GitHub Actions workflow; do not manually drift the server checkout.
- Roll back: select a previously verified main commit and deploy it through the same reviewed workflow. Database migrations are forward-only; restore from a tested backup for data-level rollback.
- Database access is internal to the Compose network. Do not publish port 5432.
- Caddy handles HTTPS. Do not terminate TLS at a second unmanaged proxy.
- The public API is read-only except protected sync and moderation routes.
- A provider listing is not proof of service availability, eligibility or facility coverage.
- No agency reviewer receives nationwide authorization by default.
- No national frontend switch occurs until live API and Worker integration tests pass.
