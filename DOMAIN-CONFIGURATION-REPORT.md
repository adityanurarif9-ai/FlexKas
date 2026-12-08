# Domain Configuration Report

Status: **NEEDS MANUAL ACTION**

Official origin: `https://flexkas.flexbox.web.id`.

- `APP_ORIGIN` and explicit `APP_ORIGINS` allowlist added to `.env.example`.
- Same-origin target paths: `/api/auth/login`, `/api/wallet`, `/api/notifications`.
- Backend now binds `0.0.0.0` for reverse proxy access.
- HTTPS certificate, Coolify routing, and DNS: NOT RUN. No DNS or dashboard changes made.
- SameSite=Lax and Secure production cookie behavior exists. CSRF protection currently relies on explicit Origin validation; manual browser verification required.
