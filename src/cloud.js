import { loginEmail, validatePassword } from "./account-policy.js";

const apiBase = import.meta.env.VITE_API_BASE_URL || "";
export const cloudConfigured = true;
export const cloud = { standalone: true };
const endpoint = (path) => `${apiBase}${path}`;

async function request(path, method = "GET", body) {
  const response = await fetch(endpoint(path), {
    method,
    credentials: "include",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  let result = {};
  try { result = await response.json(); } catch {}
  if (!response.ok) throw Object.assign(new Error(result.error || "Permintaan belum berhasil."), { status: response.status });
  return result;
}

export function authMessage(error) {
  if (error?.status === 429) return "Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.";
  if (error?.status === 401) return "Nama akun atau password belum benar.";
  if (/fetch|network|offline/i.test(error?.message || "")) return "Sambungan ke server terputus. Periksa internet lalu coba lagi.";
  return error?.message || "Permintaan belum berhasil. Coba lagi.";
}

export async function signIn(email, password) {
  const result = await request("/api/auth/login", "POST", { login: loginEmail(email), password });
  return { user: { id: result.profile.user_id }, profile: result.profile, password_reset_required: result.password_reset_required };
}
export async function readSnapshot() { return request("/api/wallet"); }
export async function writeSnapshot(state, revision) { return request("/api/wallet", "PUT", { state, expected_revision: revision }); }
export async function changePassword(_email, current, password, confirmation) {
  validatePassword(password, confirmation);
  return request("/api/auth/change-password", "POST", { current, password, confirmation });
}
export async function apiRequest(path, method = "POST", body = {}) {
  return request(path, method, method === "GET" ? undefined : body);
}
export async function currentSession() {
  try { const result = await request("/api/auth/me"); return { user: { id: result.profile.user_id }, profile: result.profile }; }
  catch (error) { if (error.status === 401) return null; throw error; }
}
export async function signOut() { await request("/api/auth/logout", "POST", {}); }
