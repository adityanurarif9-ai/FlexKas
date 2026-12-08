# FlexKas staging environment and secrets

Set values in the Coolify `FlexKas` / `staging` environment only. Do not commit actual values, print them in terminal output, or put them in screenshots/reports. Generate long random hexadecimal passwords so the PostgreSQL connection URI needs no escaping.

| Variable | Required | Purpose / staging policy |
|---|---:|---|
| `POSTGRES_ADMIN_PASSWORD` | Yes | Bootstrap superuser for first initialization only; never used by API/migration. |
| `FLEXKAS_OWNER_PASSWORD` | Yes | Database owner/admin account; not used by application runtime. |
| `FLEXKAS_MIGRATOR_PASSWORD` | Yes | One-shot schema migration job only. |
| `FLEXKAS_API_PASSWORD` | Yes | Least-privilege runtime account used by API. |
| `FLEXKAS_BACKUP_PASSWORD` | Yes | Read-only backup role; no backup schedule is enabled by this stack. |
| `APP_ORIGIN` | Yes | HTTPS staging URL assigned/configured in Coolify; must not be the production domain. |
| `RECOVERY_DELIVERY_URL` | No | Leave empty until an email provider and staging recipient are approved. |
| `VITE_VAPID_PUBLIC_KEY` | No | Public key embedded in the staging frontend build; leave empty until device testing is planned. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | No | Server-side push keys; leave empty until HTTPS device validation is approved. |
| `VAPID_SUBJECT` | No | Valid HTTPS URL or mailto subject if push is enabled. |
| `CRON_SECRET` | No | Leave empty; do not configure a scheduler or real reminder delivery in staging. |

`POSTGRES_PASSWORD` is the only credential passed to the official image's initialization superuser. The init SQL creates four separate roles. Rotate all database passwords with a planned procedure; changing Coolify variables alone does not rotate credentials in an already initialized volume.

The Compose file does not publish PostgreSQL or API ports. API and migration services share a private internal database network; API and web also share Coolify's resource-specific application network, which the proxy can join. The API keeps outbound access for future providers. Database data is stored in the dedicated named volume at the PostgreSQL 18 parent mount `/var/lib/postgresql`.
