import test from "node:test";
import assert from "node:assert/strict";
import { buildMapping, compareSummaries, financialSummary, planImport, validateWalletState } from "../scripts/migration/lib.js";

const state = {
  openingBalance: 10000, weeklyDues: 5000, duesFrequency: "weekly",
  members: ["adit", "rainer", "kiandra", "bima", "fakhri"].map((name) => ({ id: `flexbox-${name}`, name })),
  duesPeriods: [{ id: "2026-W01", year: 2026, week: 1, start: "2026-01-01", end: "2026-01-07" }],
  transactions: [
    { id: "income-1", type: "income", category: "Iuran", memberId: "flexbox-adit", duesPeriod: "2026-W01", amount: 5000, title: "Iuran", date: "2026-01-02" },
    { id: "expense-1", type: "expense", category: "Operasional", amount: 1000, title: "Kertas", date: "2026-01-03" },
  ],
};

test("migration financial summary uses integer arithmetic and validates roster", () => {
  assert.deepEqual(validateWalletState(state), []);
  assert.deepEqual(financialSummary(state), {
    openingBalance: "10000", totalIncome: "5000", totalExpense: "1000", closingBalance: "14000",
    transactionCount: 2, incomeCount: 1, expenseCount: 1, duplicateTransactionIds: [],
    minDate: "2026-01-02", maxDate: "2026-01-03", byMonth: { "2026-01": 2 }, byYear: { "2026": 2 },
    byCategory: { Iuran: 1, Operasional: 1 },
    dues: { allocations: 1, installmentAllocations: 0, paidInFull: 1, partial: 0, overpaid: 0, byMember: { "flexbox-adit": { periods: 1, payments: 1, total: "5000" } } },
    problems: [],
  });
});

test("identity mapping rejects missing member profile and keeps source UUID", () => {
  const result = buildMapping({
    flex_members: ["adit", "rainer", "kiandra", "bima", "fakhri"].map((member_key) => ({ member_key, login_email: `${member_key}@x.test` })),
    auth_users: [{ id: "u1", email: "adit@x.test" }],
    flex_profiles: [{ user_id: "u1", member_key: "adit" }],
  });
  assert.equal(result.rows[0].target_user_id, "u1");
  assert.match(result.problems.join(";"), /tidak punya profile/);
});

test("import plan aborts wallet divergence and does not overwrite local account", () => {
  const members = ["adit", "rainer", "kiandra", "bima", "fakhri"].map((member_key) => ({ member_key, display_name: member_key, login_email: `${member_key}@x.test`, display_role: "x", access_role: member_key === "fakhri" ? "admin" : "viewer" }));
  const data = { flex_members: members, auth_users: members.map((m, i) => ({ id: `u${i}`, email: m.login_email })), flex_profiles: members.map((m, i) => ({ user_id: `u${i}`, member_key: m.member_key })), flex_wallet: [{ state, revision: 4, updated_at: "2026-01-01T00:00:00Z" }], flex_push_subscriptions: [], flex_reminder_deliveries: [], flex_push_test_limits: [], flex_transaction_events: [], flex_transaction_deliveries: [] };
  const target = { members, users: members.map((m, i) => ({ id: `u${i}`, member_key: m.member_key, login_identifier: m.login_email, has_password: m.member_key === "fakhri" })), wallet: { state: { ...state, openingBalance: 999 }, revision: 3, updated_at: "2026-01-01T00:00:00Z" }, subscriptions: [], reminders: [], testLimits: [], events: [], deliveries: [] };
  const plan = planImport(data, target);
  assert.ok(plan.conflicts.some((x) => x.table === "flex_wallet"));
  assert.equal(plan.actions.usersPreservedLocal, 1);
});

test("summary comparison detects financial mismatch", () => {
  assert.equal(compareSummaries({ tables: { flex_members: 5 }, memberKeys: [], admins: [], walletRevision: "1", duesPeriods: 1, reminderByStatus: {}, deliveryByStatus: {}, eventKinds: {}, subsPerMember: {}, financial: { openingBalance: "1", totalIncome: "2", totalExpense: "0", closingBalance: "3", transactionCount: 0, incomeCount: 0, expenseCount: 0, minDate: null, maxDate: null, byMonth: {}, byYear: {}, byCategory: {}, duplicateTransactionIds: [], dues: { paidInFull: 0, partial: 0, overpaid: 0, allocations: 0 } } }, { tables: { flex_members: 5 }, memberKeys: [], admins: [], walletRevision: "1", duesPeriods: 1, reminderByStatus: {}, deliveryByStatus: {}, eventKinds: {}, subsPerMember: {}, financial: { openingBalance: "1", totalIncome: "9", totalExpense: "0", closingBalance: "10", transactionCount: 0, incomeCount: 0, expenseCount: 0, minDate: null, maxDate: null, byMonth: {}, byYear: {}, byCategory: {}, duplicateTransactionIds: [], dues: { paidInFull: 0, partial: 0, overpaid: 0, allocations: 0 } } }).some((x) => x.path === "financial.totalIncome"), true);
});
