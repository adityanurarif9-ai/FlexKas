import { readFile } from "node:fs/promises";
import { validateReplacement } from "../server/auth/account-roster.js";
import { hashPassword } from "../server/auth/passwords.js";
import { closePool, createPool } from "../server/db/pool.js";
import { withTransaction } from "../server/db/transaction.js";

// Applies the fixed team roster in one transaction: identity, Argon2id password,
// session revocation and recovery-token invalidation. Passwords are read from a
// local 0600 file and are never printed or written anywhere else.
const path =
  process.argv.slice(2).find((value) => !value.startsWith("-")) ||
  ".local-data/account-replacement.local.json";

let accounts;
try {
  accounts = validateReplacement(JSON.parse(await readFile(path, "utf8")));
} catch (error) {
  console.error(`Batal: ${error.message}`);
  process.exit(1);
}

// Hash before opening the transaction so row locks stay short.
const pending = [];
for (const account of accounts) {
  const password_hash = await hashPassword(account.password);
  pending.push({
    member_key: account.member_key,
    email: account.email,
    display_role: account.display_role,
    access_role: account.access_role,
    password_hash,
  });
}
accounts = null;

const pool = createPool();
try {
  const summary = await withTransaction(pool, async (client) => {
    const keys = pending.map((account) => account.member_key);

    const members = await client.query(
      `select member_key from public.flex_members
        where member_key = any($1::text[]) for update`,
      [keys],
    );
    if (members.rowCount !== keys.length)
      throw new Error("Roster flex_members tidak lengkap.");

    const users = await client.query(
      `select id from public.app_users
        where member_key = any($1::text[]) for update`,
      [keys],
    );
    if (users.rowCount !== keys.length)
      throw new Error("Akun app_users tidak lengkap. Jalankan setup:accounts dulu.");

    const emails = pending.map((account) => account.email);
    const clash = await client.query(
      `select 'app_users' as source, login_identifier as email
         from public.app_users
        where login_identifier = any($1::text[])
          and member_key <> all($2::text[])
       union all
       select 'flex_members', login_email
         from public.flex_members
        where login_email = any($1::text[])
          and member_key <> all($2::text[])`,
      [emails, keys],
    );
    if (clash.rowCount)
      throw new Error(
        `Email bentrok dengan akun lain: ${clash.rows.map((row) => row.email).join(", ")}`,
      );

    const revoked = await client.query(
      `update public.app_refresh_sessions set revoked_at = now()
        where revoked_at is null
          and user_id in (select id from public.app_users where member_key = any($1::text[]))`,
      [keys],
    );
    const tokens = await client.query(
      `update public.app_password_reset_tokens set used_at = now()
        where used_at is null
          and user_id in (select id from public.app_users where member_key = any($1::text[]))`,
      [keys],
    );

    for (const account of pending) {
      await client.query(
        `update public.flex_members
            set login_email = $2, display_role = $3, access_role = $4
          where member_key = $1`,
        [account.member_key, account.email, account.display_role, account.access_role],
      );
      await client.query(
        `update public.app_users
            set login_identifier = $2,
                password_hash = $3,
                status = 'active',
                password_reset_required = false,
                updated_at = now()
          where member_key = $1`,
        [account.member_key, account.email, account.password_hash],
      );
      await client.query(
        `insert into public.audit_events(user_id, event_type, metadata)
         select id, 'auth.account_replaced', $2::jsonb
           from public.app_users where member_key = $1`,
        [
          account.member_key,
          JSON.stringify({
            email: account.email,
            access_role: account.access_role,
            sessions_revoked: revoked.rowCount,
            reset_tokens_invalidated: tokens.rowCount,
          }),
        ],
      );
    }

    const check = await client.query(
      `select count(*)::int as total,
              count(*) filter (where m.member_key = 'fakhri' and m.access_role = 'admin')::int as admins,
              count(*) filter (where m.member_key <> 'fakhri' and m.access_role = 'viewer')::int as viewers,
              bool_and(m.login_email = u.login_identifier) as emails_match,
              bool_and(u.status = 'active' and u.password_hash is not null) as active,
              bool_and(u.password_hash like '\$argon2id\$%') as argon2id
         from public.flex_members m
         join public.app_users u using (member_key)
        where m.member_key = any($1::text[])`,
      [keys],
    );
    const row = check.rows[0];
    if (
      row.total !== 5 ||
      row.admins !== 1 ||
      row.viewers !== 4 ||
      !row.emails_match ||
      !row.active ||
      !row.argon2id
    )
      throw new Error("Verifikasi pasca-update gagal; transaksi dibatalkan.");

    return {
      total: row.total,
      sessions_revoked: revoked.rowCount,
      reset_tokens_invalidated: tokens.rowCount,
    };
  });

  console.log(
    `Akun diganti: ${summary.total}. Sesi dicabut: ${summary.sessions_revoked}. ` +
      `Token recovery diinvalidasi: ${summary.reset_tokens_invalidated}.`,
  );
} finally {
  await closePool(pool);
}