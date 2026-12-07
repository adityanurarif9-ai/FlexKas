import { Router } from "express";
import { requireAdmin, requireProfile } from "../http.js";
import { getWalletSnapshot, saveWallet } from "../db/wallet.js";

function walletError(error) {
  if (error?.code === "42501")
    return Object.assign(new Error("Hanya Fakhri sebagai admin yang dapat mengubah kas."), {
      status: 403,
    });
  if (error?.code === "40001")
    return Object.assign(
      new Error("Kas sudah berubah. Muat ulang sebelum menyimpan."),
      { status: 409 },
    );
  if (error?.code === "22P02" || error?.code === "22007")
    return Object.assign(new Error("Format kas tidak valid."), { status: 400 });
  if (error?.code === "P0001")
    return Object.assign(new Error(error.message), { status: 400 });
  return error;
}

export function createWalletRouter({ pool }) {
  const router = Router();

  router.get("/wallet", async (req, res) => {
    const profile = requireProfile(req);
    const snapshot = await getWalletSnapshot(pool, profile.user_id);
    return res.json(snapshot);
  });

  router.put("/wallet", async (req, res) => {
    const profile = requireAdmin(req);
    const state = req.body?.state;
    const expectedRevision = req.body?.expected_revision ?? req.body?.expectedRevision;
    try {
      const snapshot = await saveWallet(
        pool,
        profile.user_id,
        state,
        expectedRevision,
      );
      return res.json(snapshot);
    } catch (error) {
      throw walletError(error);
    }
  });

  router.get("/members", async (req, res) => {
    requireProfile(req);
    const result = await pool.query(
      `select member_key, display_name, display_role, access_role
         from public.flex_members
        order by case member_key
          when 'adit' then 1 when 'rainer' then 2 when 'kiandra' then 3
          when 'bima' then 4 else 5 end`,
    );
    return res.json({ members: result.rows });
  });

  return router;
}