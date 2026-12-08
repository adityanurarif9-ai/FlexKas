# Phase 4 Coolify setup

Status: **BLOCKED before project creation.** Coolify dashboard showed its login page; no authenticated session/API token was available to Codex. The project/environment have not been created, and no server/resource IDs are claimed.

Read-only metadata confirms projects `FlexBox`, `My first project`, and `pocproj` exist; no project named `FlexKas` exists. The existing projects and containers were left intact.

The reviewed repository configuration is Git-based Docker Compose at root `docker-compose.yml`, source `https://github.com/adityanurarif9-ai/FlexKas`, branch `main`, build context `.`. Expected application services: `postgres`, one-shot `migrate`, `api`, and `web`. The Compose definition uses a private PostgreSQL network, no published DB/API ports, an app network for web/API/proxy, a persistent PostgreSQL 18 volume, and staging-only resource limits.

Project `FlexKas`, environment `staging`, repository resource, assigned staging URL, secrets, and deployment must be created after dashboard login, review of the localhost Attention status, and owner acknowledgement that the staging workload shares the VPS with Coolify and existing apps.
