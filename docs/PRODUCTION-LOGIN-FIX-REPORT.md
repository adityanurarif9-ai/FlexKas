# Production Login Fix Report — FlexKas

**Target:** https://flexkas.flexbox.web.id/
**Date:** 2026-12-08 (UTC)
**Repository:** https://github.com/adityanurarif9-ai/FlexKas
**Branch:** `main` @ `3c24f42` (`feat(auth): transactional team account replacement`)
**Deployed production image:** `3sjrgloveqkqzir4fc6pgdhg_api:3c24f42c276029b9e2a25d7793263a8cb699dcbe`

> Credentials are **never** reproduced in this document. All email addresses and
> passwords were preserved byte-for-byte from the owner's secure file
> `.local-data/account-replacement.local.json` (Git-ignored, never committed,
> never pushed, deleted from the host and container after use).

---

## 1. Root cause

**PASS — root cause identified and confirmed.**

The production database was structurally healthy but had **never received the
owner's credentials**:

| Evidence | Value |
|---|---|
| `audit_events` where `event_type='auth.account_replaced'` (before) | **0** |
| `POST /api/auth/login` for all five exact owner credentials (before) | **HTTP 401 ×5** |
| `app_users` rows / `flex_members` rows | 5 / 5 |
| Hash algorithm | Argon2id (`$argon2id$…`) |
| `status` | `active` for all five |
| `access_role` | fakhri `admin`, other four `viewer` |

The five accounts existed and were active, holding Argon2id hashes that did
**not** correspond to the owner's passwords. They had been provisioned by the
random-password bootstrap path (`create-accounts.mjs`), and the transactional
replacement (`scripts/replace-accounts.mjs`) had never been executed against
production — its audit marker count was zero.

This is an **operational/provisioning gap, not a code defect**: the shipped
implementation, roster, hashing, RBAC and cookie code were all correct and were
reused unchanged.

---

## 2. Production account update result

**PASS**

Applied with the existing transactional script, inside the live API container,
using the existing `withTransaction` rollback mechanism:

```
docker cp <secure file> <api>:/tmp/fk_creds.json   # root, then chown node, chmod 600
docker exec -u node -w /app <api> node scripts/replace-accounts.mjs /tmp/fk_creds.json
```

Output (no secrets emitted):

```
Akun diganti: 5. Sesi dicabut: 17. Token recovery diinvalidasi: 0.
replace_exit=0
```

The script's own post-update assertion passed before commit (exactly 5 accounts,
1 admin, 4 viewers, emails match roster, all active, all `$argon2id$`), otherwise
the transaction would have rolled back.

| Invariant | Result |
|---|---|
| All five existing accounts updated (no new accounts, no duplicates) | **PASS** — `app_users` = 5, `flex_members` = 5, duplicate emails = 0 |
| Passwords hashed with Argon2id (m=19456, t=2, p=1) | **PASS** |
| Existing user IDs preserved | **PASS** — all five UUIDs identical to the pre-change snapshot |
| Wallet data preserved | **PASS** — `flex_wallet.revision` = 1 (unchanged) |
| Transactions preserved | **PASS** — `flex_wallet.state->'transactions'` length = 0 (unchanged; **no fake transactions created**) |
| Audit history preserved and extended | **PASS** — 17 → 37 rows; +5 `auth.account_replaced`, rest are new `auth.login` events |
| Existing sessions revoked | **PASS** — 17 active sessions revoked |
| Old recovery tokens invalidated | **PASS** — 0 open tokens existed; 0 invalidated |
| All five accounts `active`, `password_reset_required=false` | **PASS** |
| Fakhri only admin; Adit, Rainer, Kiandra, Bima viewers | **PASS** |
| `create-accounts.mjs` (random passwords) not used | **PASS** |
| Credential file removed from container and host | **PASS** — both verified absent |

---

## 3. Backup verification

**PASS**

Taken **before** any mutation, with the read-only `flexkas_backup` role, stored
outside the application container on the VPS host:

```
/root/flexkas-backups/flexkas-pre-replacement-20261208T210315Z.dump   (0600)
sha256: b245c8008ca2c1a8306c8095d825640be0c05ff5c9e53dcef98856592b0c6b78
```

Verification with `pg_restore -l`:

| Check | Result |
|---|---|
| `pg_restore -l` exit code | **0** |
| TOC entries | 118 |
| `TABLE DATA` entries | 13 |
| Critical tables present: `app_users`, `flex_members`, `app_refresh_sessions`, `app_password_reset_tokens`, `audit_events`, `flex_wallet`, `schema_migrations` | **PASS — all OK** |

Backup was readable and complete before the procedure continued.

---

## 4. Five login test results

**PASS — real production logins verified.**

`POST https://flexkas.flexbox.web.id/api/auth/login` with the exact owner
credentials, then `GET /api/auth/me` with the issued cookie:

| Account | Email | Login | Session cookie | Profile / member_key | access_role | `/api/auth/me` |
|---|---|---|---|---|---|---|
| Fakhri | `fakhri@flexboxstudio.site` | **200** | `flexkas_session` | fakhri | admin | **200** |
| Adit | `adit@flexboxstudio.site` | **200** | `flexkas_session` | adit | viewer | **200** |
| Rainer | `rainer@flexboxstudio.site` | **200** | `flexkas_session` | rainer | viewer | **200** |
| Kiandra | `kiandra@flexboxstudio.site` | **200** | `flexkas_session` | kiandra | viewer | **200** |
| Bima | `bima@flexboxstudio.site` | **200** | `flexkas_session` | bima | viewer | **200** |

Before the fix all five returned **401**. After the fix all five return **200**
with the correct profile, `member_key`, `access_role`, and a valid session.

### Browser verification (Playwright, production HTTPS)

Real form submission in headless Chromium, asserting cookie persistence:

| Account | Browser login | HttpOnly | Secure | SameSite | `/api/auth/me` |
|---|---|---|---|---|---|
| Fakhri | **PASS** | true | true | Lax | fakhri/admin |
| Adit | **PASS** | true | true | Lax | adit/viewer |
| Rainer | **PASS** | true | true | Lax | rainer/viewer |
| Kiandra | **PASS** | true | true | Lax | kiandra/viewer |
| Bima | **PASS** | true | true | Lax | bima/viewer |

---

## 5. RBAC verification

**PASS**

Wallet mutation was probed with a PUT that fails body validation **after** the
authorization check (`saveWallet` validates before touching the database), so a
`400` proves authorization succeeded and `403` proves it was denied — **without
mutating any wallet data**. `flex_wallet.revision` remained 1 and the transaction
list remained empty throughout.

| Account | Role | GET `/api/wallet` (dashboard/transactions/dues) | GET `/api/members` | PUT `/api/wallet` | Expected | Result |
|---|---|---|---|---|---|---|
| Fakhri | admin | 200 | 200 | **400** (authorized, invalid body) | 400 | **PASS** |
| Adit | viewer | 200 | 200 | **403** | 403 | **PASS** |
| Rainer | viewer | 200 | 200 | **403** | 403 | **PASS** |
| Kiandra | viewer | 200 | 200 | **403** | 403 | **PASS** |
| Bima | viewer | 200 | 200 | **403** | 403 | **PASS** |

Interpretation:

- **Fakhri (admin)** can read the wallet snapshot and is *allowed* through the
  authorization gate for wallet mutation. Actual persistence of income/expense
  writes was **NOT TESTED** on purpose, because the owner instructed that no fake
  transactions may be created in production. The authorization path is proven;
  the write path is the same `save_flex_wallet` SQL that the DB test suite covers.
- **All four viewers** can view dashboard/transactions/dues (read endpoints 200)
  and receive **HTTP 403** for wallet mutation, as required.
- No viewer could modify wallet data. No fake transactions were created.

---

## 6. HTTPS / TLS status

**PASS — HTTPS is genuinely working; no provider action is outstanding.**

| Check | Result |
|---|---|
| DNS `flexkas.flexbox.web.id` → `217.216.146.40` | **PASS** |
| TLS certificate subject | `CN = flexkas.flexbox.web.id` |
| Issuer | `Let's Encrypt` (YR2) |
| Validity | 2026-12-08 → 2027-03-08 (valid) |
| Chain verification (real client handshake) | **`Verify return code: 0 (ok)`** — PASS |
| Protocol / cipher | TLSv1.3 / TLS_AES_128_GCM_SHA256 |
| `http://` → `https://` redirect | **302** to `https://flexkas.flexbox.web.id/…` — PASS |
| SPA root over HTTPS | 200 |
| Cookie `Secure` | **PASS** |
| Cookie `HttpOnly` | **PASS** |
| Cookie `SameSite=Lax` | **PASS** |
| Cookie `Path=/` | **PASS** |
| Browser can persist and send the cookie | **PASS** (Playwright, all five accounts) |

The previously reported domain/provider gateway blocker **no longer reproduces**:
the certificate is issued and served, HTTP redirects to HTTPS, and real browser
sessions persist and authenticate. No DNS records or unrelated VPS applications
were changed.

---

## 7. API health status

**PASS**

| Endpoint | Status | Body |
|---|---|---|
| `GET /healthz` | **200** | `ok` |
| `GET /api/health/live` | **200** | `{"ok":true}` |
| `GET /api/health/ready` | **200** | `{"ok":true,"database":"flexkas","role":"flexkas_api","version":"18.7 (Debian 18.7-1.pgdg12+5)"}` |

API container, web container and PostgreSQL container all reported `healthy`.

---

## 8. Test and build results

| Command | Result |
|---|---|
| `npm test` | **PASS** — 72 tests, 71 pass, 0 fail, 1 skipped (the DB test, skipped when `DATABASE_URL` is unset) |
| `npm run test:db` | **PASS** — 1/1 pass (local PostgreSQL 18 schema, roles, CAS revisions, reminder claims) |
| `npm run build` | **PASS** — Vite build OK, 34 modules, 21 offline-shell files, no errors |
| Production health checks | **PASS** (see §7) |
| Playwright browser login | **PASS** — 5/5 (see §4) |

---

## 9. Remaining manual actions

1. **None required for login.** All five members can log in at
   https://flexkas.flexbox.web.id/ with their exact assigned emails and passwords.
2. **Owner action — distribution.** Deliver each password to its owner over a
   private channel. They were never printed in logs, reports, or Git.
3. **Owner action — rotate if needed.** If the local secure file was ever shared,
   rotate from inside the app with "Ganti password" (each member, self-service).
4. **Owner action — wallet write smoke test (optional).** Fakhri may create a real
   income or expense entry through the UI whenever convenient; this was
   deliberately not exercised to avoid fake production transactions.
5. **Operational note — certificate renewal.** The Let's Encrypt certificate
   expires **2027-03-08**. Coolify/Traefik handles renewal automatically; no action
   unless auto-renewal is disabled.
6. **Operational note — backup retention.** Keep
   `/root/flexkas-backups/flexkas-pre-replacement-20261208T210315Z.dump` until the
   team confirms normal operation, then delete it according to the retention policy.

### Git

No source-code change was required — the fix reused the already-committed,
already-deployed `scripts/replace-accounts.mjs`. The working tree is **clean** at
`3c24f42`; no commit or push of credentials, backups, env files or private keys
occurred. `.local-data/` remains Git-ignored (verified with `git check-ignore`).

---

## Summary

| Area | Status |
|---|---|
| Root cause identification | **PASS** |
| Production backup + verification | **PASS** |
| Exact-credential replacement (5 accounts, IDs/wallet/audit preserved) | **PASS** |
| Login for all five accounts (API) | **PASS** |
| Login for all five accounts (browser) | **PASS** |
| RBAC (1 admin, 4 viewers, 403 on wallet mutation) | **PASS** |
| HTTPS / TLS / secure cookie | **PASS** |
| Health endpoints | **PASS** |
| `npm test` / `npm run test:db` / `npm run build` | **PASS** |
| Admin wallet *write* persistence in production | **NOT TESTED** (intentional — no fake transactions) |
