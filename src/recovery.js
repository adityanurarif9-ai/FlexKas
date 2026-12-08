import { validatePassword } from "./account-policy.js";
export const RECOVERY_REDIRECT = "https://flexkas.flexbox.web.id/reset-password.html";
export function recoveryEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/.test(email)) throw new Error("Masukkan Gmail yang sudah dihubungkan ke akun FlexKas.");
  return email;
}
export function recoveryTokens(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.has("error") || params.has("error_code")) throw new Error("Tautan sudah kedaluwarsa atau tidak berlaku. Minta tautan baru.");
  if (!hash) return null;
  if (params.get("token")) return { token: params.get("token") };
  if (params.get("type") !== "recovery" || !params.get("access_token") || !params.get("refresh_token")) throw new Error("Tautan pemulihan tidak lengkap. Minta tautan baru.");
  return { access_token: params.get("access_token"), refresh_token: params.get("refresh_token") };
}
export async function requestRecovery(client, email) {
  if (client?.auth) { const { error } = await client.auth.resetPasswordForEmail(recoveryEmail(email), { redirectTo: "https://flexkas.flexbox.web.id/reset-password.html" }); if (error) throw error; return; }
  const response = await fetch("/api/auth/recovery/request", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: recoveryEmail(email) }) });
  if (!response.ok) throw new Error("Permintaan pemulihan belum berhasil.");
}
export async function establishRecovery(client, tokens) {
  if (client?.auth && tokens?.access_token) { const { data, error } = await client.auth.setSession(tokens); if (error || !data.session) throw new Error("Tautan pemulihan tidak valid."); const verified = await client.auth.getUser(); if (verified.error || !verified.data.user) throw new Error("Sesi pemulihan tidak valid."); return verified.data.user; }
  if (!tokens?.token) throw new Error("Tautan pemulihan tidak valid.");
  const response = await fetch("/api/auth/recovery/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(tokens) });
  if (!response.ok) throw new Error("Tautan pemulihan tidak valid.");
  return tokens;
}
export async function completeRecovery(client, password, confirmation) {
  validatePassword(password, confirmation);
  if (client?.auth) { const verified = await client.auth.getUser(); if (verified.error || !verified.data.user) throw new Error("Sesi pemulihan berakhir."); const { error } = await client.auth.updateUser({ password }); if (error) throw error; return; }
  const token = new URLSearchParams(location.hash.replace(/^#/, "")).get("token");
  const response = await fetch("/api/auth/recovery/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password, confirmation }) });
  if (!response.ok) throw new Error("Tautan sudah kedaluwarsa atau tidak berlaku. Minta tautan baru.");
}
