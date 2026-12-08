import { teamRole } from "../../src/team.js";

// Fixed team roster for account replacement. This is the single source for
// login identity and access role; passwords never live here.
//
// display_role is the cosmetic job title and is read from src/team.js so the
// account panel and the cash roster never disagree. Access is decided by
// access_role alone: exactly one admin (fakhri) and four viewers.
export const TEAM_ROSTER = [
  { member_key: "fakhri", email: "fakhri@flexboxstudio.site", access_role: "admin" },
  { member_key: "adit", email: "adit@flexboxstudio.site", access_role: "viewer" },
  { member_key: "rainer", email: "rainer@flexboxstudio.site", access_role: "viewer" },
  { member_key: "kiandra", email: "kiandra@flexboxstudio.site", access_role: "viewer" },
  { member_key: "bima", email: "bima@flexboxstudio.site", access_role: "viewer" },
].map((row) => ({ ...row, display_role: teamRole(row.member_key) }));

export const MIN_PASSWORD_LENGTH = 12;

// Throws without ever echoing a password. Returns accounts in roster order.
export function validateReplacement(payload) {
  if (!payload || !Array.isArray(payload.accounts))
    throw new Error("File kredensial tidak valid.");
  if (payload.accounts.length !== TEAM_ROSTER.length)
    throw new Error(`Harus tepat ${TEAM_ROSTER.length} akun.`);

  const expected = new Map(TEAM_ROSTER.map((row) => [row.member_key, row]));
  const seen = new Set();
  const accounts = [];

  for (const entry of payload.accounts) {
    const memberKey = String(entry?.member_key ?? "").trim();
    const roster = expected.get(memberKey);
    if (!roster) throw new Error(`member_key tidak dikenal: ${memberKey || "(kosong)"}`);
    if (seen.has(memberKey)) throw new Error(`member_key ganda: ${memberKey}`);
    seen.add(memberKey);

    const email = String(entry?.email ?? "").trim().toLowerCase();
    if (email !== roster.email)
      throw new Error(`Email ${memberKey} harus ${roster.email}.`);

    const password = String(entry?.password ?? "");
    if (!password || password === "FILL_LOCALLY")
      throw new Error(`Password ${memberKey} belum diisi.`);
    if (password.length < MIN_PASSWORD_LENGTH)
      throw new Error(`Password ${memberKey} minimal ${MIN_PASSWORD_LENGTH} karakter.`);

    accounts.push({ ...roster, password });
  }

  const missing = TEAM_ROSTER.filter((row) => !seen.has(row.member_key));
  if (missing.length)
    throw new Error(`Akun belum lengkap: ${missing.map((row) => row.member_key).join(", ")}.`);
  if (new Set(accounts.map((row) => row.email)).size !== accounts.length)
    throw new Error("Email duplikat.");

  return accounts;
}