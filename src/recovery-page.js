import { createClient } from "@supabase/supabase-js";
import {
  recoveryTokens,
  requestRecovery,
  establishRecovery,
  completeRecovery,
} from "./recovery.js";
import "./styles.css";
import "./glass.css";
import "./motion.css";
import "./recovery.css";
const root = document.querySelector("#app");
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// Isolate recovery from the dashboard session. No recovery token is persisted.
const client =
  url && key && !key.startsWith("sb_secret_")
    ? createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: "flexkas-recovery",
        },
      })
    : null;
const hash = location.hash;
history.replaceState(null, "", location.pathname);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let ready = false;
function shell(title, description, body) {
  root.innerHTML = `<main class="recovery-shell"><div class="auth-card"><img class="recovery-logo" src="/assets/flexkas-logo.svg" alt="FlexKas"><p class="eyebrow">AKUN TIM FLEXBOX</p><h1>${title}</h1><p class="subtitle">${description}</p>${body}<a class="text-btn recovery-back" href="/">Kembali ke halaman masuk</a></div></main>`;
}
function message(error) {
  if (
    error?.status === 429 ||
    /rate.limit|too.many/i.test(error?.message || "")
  )
    return "Terlalu banyak permintaan. Tunggu beberapa menit lalu coba lagi.";
  if (/fetch|network|offline/i.test(error?.message || ""))
    return "Sambungan terputus. Periksa internet lalu coba lagi.";
  if (error?.code === "same_password")
    return "Gunakan password baru yang berbeda.";
  return error?.message || "Belum berhasil. Coba lagi atau hubungi pengelola.";
}
function requestForm(error = "") {
  ready = false;
  shell(
    "Lupa password?",
    "Tautan untuk membuat password baru dikirim ke Gmail yang sudah dihubungkan ke akunmu.",
    `<form id="recovery-form"><label class="field">Gmail anggota<input name="email" type="email" required autocomplete="email" placeholder="nama@gmail.com" autocapitalize="none" spellcheck="false"></label><p id="recovery-error" class="error" role="alert">${esc(error)}</p><button class="btn primary auth-submit" type="submit" ${client ? "" : "disabled"}>Kirim tautan ke Gmail</button></form><p class="auth-help">Belum menghubungkan Gmail? Hubungi pengelola. Periksa juga folder Spam setelah meminta tautan.</p>`,
  );
  document.querySelector("#recovery-form").onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget,
      button = form.querySelector("button"),
      error = root.querySelector("#recovery-error");
    button.disabled = true;
    button.textContent = "Mengirim…";
    error.textContent = "";
    try {
      await requestRecovery(client, form.elements.email.value);
      shell(
        "Periksa Gmail kamu",
        "Jika Gmail tersebut terhubung ke akun FlexKas, tautan pemulihan akan dikirim ke sana.",
        '<p class="auth-help" role="status">Buka email terbaru dari FlexKas dan tekan tautan pemulihan. Jika belum terlihat, periksa folder Spam. Tunggu beberapa menit sebelum meminta ulang.</p><button class="btn" id="request-again">Gunakan Gmail lain</button>',
      );
      root.querySelector("#request-again").onclick = () => requestForm();
    } catch (e) {
      error.textContent = message(e);
      button.disabled = false;
      button.textContent = "Kirim tautan ke Gmail";
    }
  };
}
function passwordForm() {
  shell(
    "Buat password baru",
    "Gunakan minimal 12 karakter dan simpan passwordmu dengan aman.",
    `<form id="password-form"><label class="field">Password baru<input name="password" type="password" required minlength="12" autocomplete="new-password"></label><label class="field">Ulangi password baru<input name="confirmation" type="password" required minlength="12" autocomplete="new-password"></label><label class="recovery-reveal"><input type="checkbox" id="show-password"> Tampilkan password</label><p id="recovery-error" class="error" role="alert"></p><button class="btn primary auth-submit" type="submit">Simpan password baru</button></form>`,
  );
  root.querySelector("#show-password").onchange = (e) =>
    root
      .querySelectorAll("input[name=password],input[name=confirmation]")
      .forEach(
        (input) => (input.type = e.target.checked ? "text" : "password"),
      );
  root.querySelector("#password-form").onsubmit = async (event) => {
    event.preventDefault();
    if (!ready) return;
    const form = event.currentTarget,
      button = form.querySelector("button"),
      error = root.querySelector("#recovery-error");
    button.disabled = true;
    error.textContent = "";
    try {
      await completeRecovery(
        client,
        form.elements.password.value,
        form.elements.confirmation.value,
      );
      ready = false;
      await client.auth.signOut({ scope: "local" }).catch(() => {});
      shell(
        "Password berhasil diperbarui",
        "Kamu bisa masuk kembali memakai Gmail anggota dan password yang baru.",
        '<p role="status">Akun serta catatan kasmu tetap tersimpan.</p>',
      );
    } catch (e) {
      error.textContent = message(e);
      button.disabled = false;
    }
  };
}
async function boot() {
  try {
    const tokens = recoveryTokens(hash);
    if (!tokens) {
      requestForm();
      return;
    }
    shell(
      "Memeriksa tautan…",
      "Tunggu sebentar.",
      '<p role="status">Menghubungkan sesi pemulihan.</p>',
    );
    await establishRecovery(client, tokens);
    ready = true;
    passwordForm();
  } catch (error) {
    requestForm(message(error));
  }
}
boot();
