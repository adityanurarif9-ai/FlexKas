import test from "node:test";
import assert from "node:assert/strict";
import { createPool, checkDatabase, closePool } from "../server/db/pool.js";
import { runMigrations } from "../server/db/migrate.js";

// Live PostgreSQL 18 checks. They are skipped unless DATABASE_URL is provided:
//   npm run test:db   (node --env-file=.env.local --test tests/postgres.mjs)
const hasDatabase = Boolean(process.env.DATABASE_URL);

test("PostgreSQL 18 schema enforces roles, CAS revisions and reminder claims", { skip: !hasDatabase && "DATABASE_URL tidak diset" }, async () => {
  const pool = createPool();
  try {
    const database = await checkDatabase(pool);
    assert.equal(database.ok, true);
    assert.match(database.serverVersion, /^18\./);

    const migration = await runMigrations(pool);
    // Second run must be idempotent.
    assert.deepEqual((await runMigrations(pool)).applied, []);
    assert.ok(migration.applied.length + migration.skipped.length >= 2);

    const members = await pool.query(
      "select member_key, access_role from public.flex_members order by member_key",
    );
    assert.deepEqual(
      members.rows.map((row) => row.member_key),
      ["adit", "bima", "fakhri", "kiandra", "rainer"],
    );
    assert.equal(
      members.rows.filter((row) => row.access_role === "admin").length,
      1,
    );

    // Accounts are deliberately not seeded by migrations: production creates
    // them with one-time passwords. Provision a throwaway pair just for this
    // assertion and remove it again, so the test never depends on or leaves
    // real credentials behind.
    const seeded = await pool.query(
      `insert into public.app_users(member_key, login_identifier, status, password_reset_required)
       select m.member_key, m.login_email, 'password_reset_required', true
         from public.flex_members m
        where m.member_key in ('adit','fakhri')
       on conflict (member_key) do nothing
       returning member_key, id`,
    );
    const users = await pool.query(
      `select member_key, id, password_hash from public.app_users
        where member_key in ('adit','fakhri')`,
    );
    const userId = Object.fromEntries(
      users.rows.map((row) => [row.member_key, row.id]),
    );
    const createdByTest = new Set(seeded.rows.map((row) => row.member_key));
    assert.ok(userId.adit && userId.fakhri, "akun uji harus dapat dibuat");

    const client = await pool.connect();
    let savepoint = 0;
    // Errors abort the whole transaction; isolate each expected failure.
    const attempt = async (run) => {
      const name = `sp_${++savepoint}`;
      await client.query(`SAVEPOINT ${name}`);
      try {
        return await run();
      } finally {
        await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
        await client.query(`RELEASE SAVEPOINT ${name}`);
      }
    };
    try {
      await client.query("BEGIN");
      const snapshot = (
        await client.query("select public.get_flex_wallet_snapshot($1) as s", [
          userId.adit,
        ])
      ).rows[0].s;
      assert.equal(snapshot.profile.access_role, "viewer");
      assert.equal(snapshot.state.members.length, 5);

      await assert.rejects(
        attempt(() =>
          client.query("select public.save_flex_wallet($1, $2::jsonb, $3)", [
            userId.adit,
            JSON.stringify(snapshot.state),
            snapshot.revision,
          ]),
        ),
        /Hanya Fakhri/,
      );

      await assert.rejects(
        attempt(() =>
          client.query("select public.save_flex_wallet($1, $2::jsonb, $3)", [
            userId.fakhri,
            JSON.stringify(snapshot.state),
            snapshot.revision + 99,
          ]),
        ),
        /Kas sudah berubah/,
      );

      await assert.rejects(
        attempt(() =>
          client.query("select public.save_flex_wallet($1, $2::jsonb, $3)", [
            userId.fakhri,
            JSON.stringify({ ...snapshot.state, members: [] }),
            snapshot.revision,
          ]),
        ),
        /Jumlah data kas tidak valid/,
      );

      const saved = (
        await client.query("select public.save_flex_wallet($1, $2::jsonb, $3) as s", [
          userId.fakhri,
          JSON.stringify({
            ...snapshot.state,
            transactions: [
              {
                id: "pg18-test-tx",
                type: "expense",
                category: "Uji",
                amount: 1000,
                title: "Uji integrasi",
                date: "2026-10-25",
              },
            ],
            openingBalance: 5000,
          }),
          snapshot.revision,
        ])
      ).rows[0].s;
      assert.equal(saved.revision, snapshot.revision + 1);
      assert.equal(saved.state.importSummary, undefined);
      assert.equal(saved.state.demo, false);

      const events = await client.query(
        "select kind, transaction_ids from public.flex_transaction_events where wallet_revision = $1",
        [saved.revision],
      );
      assert.equal(events.rowCount, 1);
      assert.equal(events.rows[0].kind, "expense");
      assert.deepEqual(events.rows[0].transaction_ids, ["pg18-test-tx"]);

      const claim = async () =>
        (
          await client.query(
            "select public.flex_claim_reminder($1, '2026-W01', '2026-10-25') as c",
            [userId.adit],
          )
        ).rows[0].c;
      assert.equal(await claim(), true);
      assert.equal(await claim(), false);
      await assert.rejects(
        attempt(() =>
          client.query(
            "select public.flex_claim_reminder($1, '2026-W01', '2026-10-25')",
            ["00000000-0000-0000-0000-000000000000"],
          ),
        ),
        /foreign key|violates/i,
      );

      await assert.rejects(
        attempt(() =>
          client.query(
            `insert into public.flex_push_subscriptions(user_id, endpoint, p256dh, auth)
             values ($1, 'https://127.0.0.1/not-allowed', $2, $3)`,
            [userId.adit, "a".repeat(60), "b".repeat(20)],
          ),
        ),
        /check constraint|violates/i,
      );

      const snapshotAfter = (
        await client.query("select public.get_flex_wallet_snapshot($1) as s", [
          userId.fakhri,
        ])
      ).rows[0].s;
      assert.equal(snapshotAfter.profile.access_role, "admin");

      // Runtime role must not own the schema it writes to. A deployment that
      // skips docker/postgres-init would run migrations as the API role and
      // silently grant DDL/ownership; assert the split when both roles exist.
      const roles = await client.query(
        `select rolname from pg_roles
          where rolname in ('flexkas_migrator','flexkas_api','flexkas_owner')`,
      );
      const roleNames = roles.rows.map((row) => row.rolname);
      const splitRoles =
        roleNames.includes("flexkas_migrator") && roleNames.includes("flexkas_api");

      if (splitRoles) {
        const ownership = await client.query(
          `select n.nspowner::regrole::text as schema_owner
             from pg_namespace n where n.nspname = 'public'`,
        );
        assert.equal(ownership.rows[0].schema_owner, "flexkas_migrator");

        const assets = await client.query(
          `select tablename, tableowner from pg_tables
            where schemaname = 'public' and tablename in ('flex_wallet','app_users')`,
        );
        assert.equal(assets.rowCount, 2);
        for (const row of assets.rows) assert.equal(row.tableowner, "flexkas_migrator");

        const apiWrite = await client.query(
          `select has_table_privilege('flexkas_api','public.flex_wallet','INSERT') as ins,
                  has_table_privilege('flexkas_api','public.flex_wallet','SELECT') as sel,
                  has_schema_privilege('flexkas_api','public','CREATE') as create`,
        );
        assert.equal(apiWrite.rows[0].ins, true);
        assert.equal(apiWrite.rows[0].sel, true);
        assert.equal(apiWrite.rows[0].create, false, "runtime role must not create objects");
      }
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  } finally {
    try {
      await pool.query(
        `delete from public.app_users where member_key = any($1::text[])
           and password_hash is null`,
        [[...createdByTest]],
      );
    } catch {
      // Cleanup is best-effort; never mask the real assertion result.
    }
    await closePool(pool);
  }
});