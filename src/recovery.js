import { validatePassword } from "./account-policy.js";
export const RECOVERY_REDIRECT =
  "https://kas.flexboxstudio.site/reset-password.html";
export function recoveryEmail(value) {
  const email = String(value || "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/.test(email))
    throw new Error("Masukkan Gmail yang sudah dihubungkan ke akun FlexKas.");
  return email;
}
export function recoveryTokens(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.has("error") || params.has("error_code"))
    throw new Error(
      "Tautan sudah kedaluwarsa atau tidak berlaku. Minta tautan baru.",
    );
  if (!hash) return null;
  if (
    params.get("type") !== "recovery" ||
    !params.get("access_token") ||
    !params.get("refresh_token")
  )
    throw new Error("Tautan pemulihan tidak lengkap. Minta tautan baru.");
  return {
    access_token: params.get("access_token"),
    refresh_token: params.get("refresh_token"),
  };
}
export async function requestRecovery(client, email) {
  if (!client)
    throw new Error("Layanan akun belum tersedia. Hubungi pengelola.");
  const { error } = await client.auth.resetPasswordForEmail(
    recoveryEmail(email),
    { redirectTo: RECOVERY_REDIRECT },
  );
  if (error) throw error;
}
export async function establishRecovery(client, tokens) {
  if (!client || !tokens)
    throw new Error("Buka tautan pemulihan terbaru dari Gmail.");
  const { data, error } = await client.auth.setSession(tokens);
  if (error || !data.session)
    throw new Error(
      "Tautan sudah kedaluwarsa atau tidak berlaku. Minta tautan baru.",
    );
  const verified = await client.auth.getUser();
  if (verified.error || !verified.data.user)
    throw new Error("Sesi pemulihan tidak valid. Minta tautan baru.");
  return verified.data.user;
}
export async function completeRecovery(client, password, confirmation) {
  validatePassword(password, confirmation);
  const verified = await client.auth.getUser();
  if (verified.error || !verified.data.user)
    throw new Error("Sesi pemulihan berakhir. Minta tautan baru.");
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
}
