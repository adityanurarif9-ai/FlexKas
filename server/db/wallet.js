import { withTransaction } from "./transaction.js";

function assertActor(actorUserId) {
  if (!actorUserId || typeof actorUserId !== "string") {
    throw Object.assign(new Error("Sesi tidak valid. Masuk kembali."), { status: 401 });
  }
}

export async function getWalletSnapshot(pool, actorUserId) {
  assertActor(actorUserId);
  const result = await pool.query(
    "SELECT public.get_flex_wallet_snapshot($1) AS snapshot",
    [actorUserId],
  );
  return result.rows[0].snapshot;
}

export async function saveWallet(pool, actorUserId, state, expectedRevision) {
  assertActor(actorUserId);
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw Object.assign(new Error("Format kas tidak valid."), { status: 400 });
  }
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    throw Object.assign(new Error("Revision kas tidak valid."), { status: 400 });
  }

  return withTransaction(pool, async (client) => {
    const result = await client.query(
      "SELECT public.save_flex_wallet($1, $2::jsonb, $3) AS snapshot",
      [actorUserId, JSON.stringify(state), expectedRevision],
    );
    return result.rows[0].snapshot;
  });
}
