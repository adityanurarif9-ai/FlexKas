# Phase 4 VPS audit

Status: **AUDIT COMPLETE.** No VPS configuration or resource was changed during this audit.

## Target and commit

- SSH target: `root@217.216.146.40:20260` (key stayed local; no key/password printed).
- Hostname: `flexbox-16419`.
- OS: Ubuntu 24.04.5 LTS, kernel `6.8.0-147-generic`, x86-64/KVM.
- Project source reviewed: `main` commit `8dcd1d8380432d85770faed316c11d807ee7135e`.

## Capacity and host health

- CPU: 2 cores; load at audit: `0.87, 0.62, 0.60`.
- Memory: 3.8 GiB total, 2.4 GiB available, no swap configured.
- Root disk: 38 GiB filesystem, 24 GiB available (39% used); block device is 40 GiB.
- Docker Engine `29.10.1`; Docker Compose `v5.8.1`.
- Docker daemon running. Coolify, Coolify proxy, DB and Redis containers reported healthy; active app/database containers were running.
- Host DNS resolved `api.github.com`, outbound HTTPS returned HTTP 200. A prior Docker daemon log contained one DNS timeout; this audit did not reproduce it.
- UFW is inactive. Provider firewall/security-group rules were not visible from the host and remain unverified.
- Listening public ports observed: SSH 22, HTTP 80, HTTPS 443, Coolify 8000, proxy dashboard 8080, and Coolify 6001–6002. No PostgreSQL port 5432 mapping was present.

## Coolify and existing resources

- Coolify image/version: `coollabsio/coolify:4.7.10`.
- Coolify proxy container healthy and listening on 80/443; running Traefik `3.7.19` (`traefik:v3.7`). Dashboard's Attention menu says `Proxy Update available`; Coolify server is `Server Ready` and Sentinel is `In sync`.
- The Attention notice is therefore a proxy update notice, not a failed server connection. No global proxy update/restart was attempted because it affects existing FlexBox services.
- Existing projects: `FlexBox`, `My first project`, and `pocproj`; no `FlexKas` project existed at audit time. Existing projects were not changed.
- Existing FlexBox production/staging app and PostgreSQL resource containers were running and reported healthy.
- The Coolify server record is `localhost`, points to `host.docker.internal`, has `unreachable_count=0`, `is_validating=false`, and an empty validation log. The dashboard confirms this server is ready to host resources.

## Capacity decision

Disk and current health are adequate for a carefully limited staging stack. Available memory is 2.4 GiB with no swap, while this same machine runs Coolify and existing FlexBox workloads. Compose limits new staging workloads to 1.2 GiB PostgreSQL, 512 MiB API, 128 MiB web, and 512 MiB transient migration work; image builds can still add transient host load. Server `localhost` selection must wait until the owner acknowledges the shared-resource impact and the dashboard Attention status is reviewed.
