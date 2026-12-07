import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { transactionNotices } from "../src/transaction-notices.js";
import { visibleNotifications } from "../src/notification-policy.js";
import { processTransactionNotices } from "../server/transaction-notifications.js";

test("cash and grouped notifications commit together, with team-only access and service-only delivery claims", async () => {
  const db = new PGlite();
  const ids = {
    fakhri: "00000000-0000-0000-0000-000000000001",
    adit: "00000000-0000-0000-0000-000000000002",
    outsider: "00000000-0000-0000-0000-000000000003",
  };
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;`,
    );
    await db.exec(
      await readFile(
        new URL("../supabase/001_team_accounts.sql", import.meta.url),
        "utf8",
      ),
    );
    const migration = await readFile(
      new URL(
        "../supabase/migrations/20261203125817_transaction_notifications.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(migration);
    await db.exec(migration);
    for (const [member, id] of Object.entries(ids)) {
      await db.query("insert into auth.users values($1)", [id]);
      if (member !== "outsider")
        await db.query(
          "insert into flex_profiles(user_id,member_key) values($1,$2)",
          [id, member],
        );
    }
    const as = async (member, role = "authenticated") => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        ids[member] || "",
      ]);
      await db.exec("set role " + role);
    };
    assert.equal(
      (await db.query("select count(*)::int as n from flex_transaction_events"))
        .rows[0].n,
      0,
    );
    await as("fakhri");
    const initial = (await db.query("select flex_snapshot() as s")).rows[0].s
      .state;
    let state = {
      ...initial,
      transactions: [
        {
          id: "in-one",
          type: "income",
          title: "Setoran",
          amount: 20000,
          date: "2026-12-03",
          category: "Lainnya",
        },
        {
          id: "in-two",
          type: "income",
          title: "Tambahan",
          amount: 10000,
          date: "2026-12-03",
          category: "Lainnya",
        },
        {
          id: "out-one",
          type: "expense",
          title: "Kertas",
          amount: 3000,
          date: "2026-12-03",
          category: "Operasional",
        },
      ],
    };
    await db.query("select flex_save_wallet($1,0)", [JSON.stringify(state)]);
    let events = (
      await db.query("select * from flex_transaction_events order by kind")
    ).rows;
    assert.equal(events.length, 2);
    assert.deepEqual(events.find((e) => e.kind === "income").transaction_ids, [
      "in-one",
      "in-two",
    ]);
    await db.query("select flex_save_wallet($1,1)", [JSON.stringify(state)]);
    assert.equal(
      (await db.query("select count(*)::int as n from flex_transaction_events"))
        .rows[0].n,
      2,
    );
    state = {
      ...state,
      transactions: state.transactions.map((tx) => ({
        ...tx,
        title: tx.title + " edit",
      })),
    };
    await db.query("select flex_save_wallet($1,2)", [JSON.stringify(state)]);
    assert.equal(
      (await db.query("select count(*)::int as n from flex_transaction_events"))
        .rows[0].n,
      2,
    );
    await assert.rejects(
      db.query("select flex_save_wallet($1,3)", [
        JSON.stringify({
          ...state,
          transactions: [
            ...state.transactions,
            {
              id: "bad-expense",
              type: "expense",
              title: "Invalid",
              amount: 99999999,
              date: "2026-12-03",
            },
          ],
        }),
      ]),
      /negatif/,
    );
    assert.equal(
      (await db.query("select count(*)::int as n from flex_transaction_events"))
        .rows[0].n,
      2,
    );
    await assert.rejects(
      db.exec(
        "insert into flex_transaction_events(wallet_revision,kind,transaction_ids) values(999,'income','{fake}')",
      ),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select flex_claim_transaction_notice($1,$2)", [
        events[0].id,
        ids.adit,
      ]),
      /permission denied/,
    );
    await as("adit");
    assert.equal(
      (await db.query("select * from flex_transaction_events")).rows.length,
      2,
    );
    await assert.rejects(
      db.query("select flex_save_wallet($1,3)", [JSON.stringify(state)]),
      /Hanya Fakhri/,
    );
    await as("outsider");
    assert.equal(
      (await db.query("select * from flex_transaction_events")).rows.length,
      0,
    );
    await as("", "anon");
    await assert.rejects(
      db.query("select * from flex_transaction_events"),
      /permission denied/,
    );
    await as("adit", "service_role");
    const claim = async (user) =>
      (
        await db.query("select flex_claim_transaction_notice($1,$2) as ok", [
          events[0].id,
          ids[user],
        ])
      ).rows[0].ok;
    assert.equal(await claim("adit"), true);
    assert.equal(await claim("adit"), false);
    assert.equal(await claim("fakhri"), true);
    await db.exec("update flex_transaction_deliveries set status='sent'");
    assert.equal(await claim("adit"), false);
    await db.exec("update flex_transaction_deliveries set status='failed'");
    assert.equal(await claim("adit"), true);
  } finally {
    await db.close();
  }
});

test("transaction inbox includes exact amounts/dates, groups bulk payments, and remains visible after dues are paid", () => {
  const profile = { user_id: "adit" },
    state = {
      transactions: [
        {
          id: "a",
          type: "income",
          title: "Iuran Adit",
          amount: 5000,
          date: "2026-12-03",
        },
        {
          id: "b",
          type: "income",
          title: "Iuran Adit",
          amount: 5000,
          date: "2026-12-03",
        },
        {
          id: "c",
          type: "expense",
          title: "Beli kertas",
          amount: 2000,
          date: "2026-12-03",
        },
      ],
    };
  const events = [
    {
      id: "e1",
      kind: "income",
      transaction_ids: ["a", "b"],
      created_at: "2026-12-03T10:00:00Z",
    },
    {
      id: "e2",
      kind: "expense",
      transaction_ids: ["c"],
      created_at: "2026-12-03T10:01:00Z",
    },
  ];
  const notices = transactionNotices(events, state, profile);
  assert.equal(notices.length, 2);
  assert.match(notices[0].body, /2 catatan pemasukan.*10.000/);
  assert.match(notices[1].body, /Beli kertas.*2.000.*3 Des 2026/);
  assert.equal(visibleNotifications(notices, state, profile).length, 2);
  assert.equal(
    visibleNotifications(notices, state, { user_id: "other" }).length,
    0,
  );
  assert.equal(
    transactionNotices(events, { transactions: [] }, profile).length,
    0,
  );
});

test("push targets every opted-in member once and never broadcasts between accounts", async () => {
  const events = [
      {
        id: "e",
        kind: "income",
        transaction_ids: ["a"],
        created_at: new Date().toISOString(),
      },
    ],
    claims = new Set(),
    sent = [];
  const state = {
    transactions: [
      {
        id: "a",
        type: "income",
        title: "Kas",
        amount: 5000,
        date: "2026-12-03",
      },
    ],
  };
  const db = {
    from(table) {
      const q = {
        select() {
          return q;
        },
        eq(key, value) {
          q[key] = value;
          return q;
        },
        gte() {
          return q;
        },
        order() {
          return q;
        },
        limit() {
          return q;
        },
        single: async () => ({ data: { state } }),
        update(values) {
          q.values = values;
          return q;
        },
        then(resolve) {
          let data = [];
          if (table === "flex_transaction_events") data = events;
          if (table === "flex_profiles")
            data = [
              { user_id: "admin" },
              { user_id: "viewer" },
              { user_id: "no-device" },
            ];
          if (table === "flex_push_subscriptions" && q.user_id !== "no-device")
            data = [{ id: "device-" + q.user_id }];
          return Promise.resolve({ data, error: null }).then(resolve);
        },
      };
      return q;
    },
    rpc: async (name, args) => {
      assert.equal(name, "flex_claim_transaction_notice");
      const key = args.p_event_id + ":" + args.p_user_id;
      if (claims.has(key)) return { data: false };
      claims.add(key);
      return { data: true };
    },
  };
  const deliver = async (_, subs, payload) => {
    assert.equal(subs[0].id, "device-" + payload.data.userId);
    assert.equal(payload.data.kind, "income");
    sent.push(payload);
    return { sent: 1, failed: 0 };
  };
  assert.equal((await processTransactionNotices(db, { deliver })).sent, 2);
  assert.equal((await processTransactionNotices(db, { deliver })).sent, 0);
  assert.deepEqual(
    sent.map((n) => n.data.userId),
    ["admin", "viewer"],
  );
  assert.equal(claims.size, 2);
});
