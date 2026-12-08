import { validatePassword } from "./account-policy.js";

async function recoveryRequest(path, body) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  let result = {};
  try { result = await response.json(); } catch {}
  if (!response.ok)
    throw Object.assign(new Error(result.error || "Permintaan pemulihan belum berhasil."), { status: response.status });
  return result;
}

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
  throw new Error("Tautan pemulihan tidak lengkap atau bukan tautan FlexKas. Minta tautan baru.");
}
export async function requestRecovery(email) {
  await recoveryRequest("/api/auth/recovery/request", { email: recoveryEmail(email) });
}
export async function establishRecovery(tokens) {
  if (!tokens?.token) throw new Error("Tautan pemulihan tidak valid.");
  await recoveryRequest("/api/auth/recovery/verify", tokens);
  return tokens;
}
export async function completeRecovery(token, password, confirmation) {
  validatePassword(password, confirmation);
  if (!token) throw new Error("Tautan pemulihan tidak valid.");
  await recoveryRequest("/api/auth/recovery/complete", { token, password, confirmation });
}
