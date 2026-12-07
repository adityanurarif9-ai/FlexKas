import { recentAlarmRows } from "./alarm-audio.js";
import {
  unlockReminderSound,
  showReminderAlarm,
  dismissReminderAlarm,
  reconcileReminderAlarm,
} from "./reminder-alarm.js";
import { notificationView } from "./notification-view.js";
import { visibleNotifications } from "./notification-policy.js";
import { notificationStore } from "./notification-store.js";
import { annualReportData } from "./annual-report.js";
import { annualReportView, annualReportCsv } from "./annual-view.js";
import { openDuesPayment } from "./dues-payment-ui.js";
import {
  cloud,
  cloudConfigured,
  signIn,
  readSnapshot,
  writeSnapshot,
  changePassword,
  authMessage,
  apiRequest,
} from "./cloud.js";
import { canManage, memberDues, duesForPeriod } from "./account-policy.js";
import { showLogin, showLoading } from "./auth-ui.js";
import {
  enablePush,
  disablePush,
  testPush,
  sendReminders,
  pushState,
} from "./push-client.js";
const inbox = {
  userId: null,
  rows: [],
  prefs: null,
  loading: false,
  error: "",
  timer: null,
};
const runtime = {
  profile: null,
  session: null,
  loading: true,
  busy: false,
  revision: 0,
  updatedAt: null,
  error: "",
  generation: 0,
};
import { createInstallExperience } from "./install-experience.js";
let installExperience = null;
import "./styles.css";
import "./annual-payment.css";
import "./notifications.css";
import "./reminder-alarm.css";
import "./glass.css";
import "./motion.css";
import {
  captureScreen,
  animateScreen,
  openPanel,
  closePanel,
} from "./motion.js";
import { initialTeam, applyTeamRoles, teamRole } from "./team.js";
import {
  cashBalance,
  chooseWeek,
  paidForMember,
  weeklyTarget,
  readCashWorkbook,
} from "./cash-import.js";
const $ = (s, r = document) => r.querySelector(s);
const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${{ bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>', sound: '<path d="m11 4-6 5H2v6h3l6 5V4zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>', refresh: '<path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 3M19 16a8 8 0 0 1-13 3l-2-3"/>', home: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', wallet: '<path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h14V8H6a2 2 0 0 1 0-4"/><path d="M20 12h-5v5h5"/><path d="M17 14.5h.1"/>', swap: '<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v2"/>', chart: '<path d="M4 3v18h17M9 16V9m5 7V5m5 11v-4"/>', plus: '<path d="M12 5v14M5 12h14"/>', down: '<path d="M12 4v16m-6-6 6 6 6-6"/>', up: '<path d="M12 20V4m-6 6 6-6 6 6"/>', arrow: '<path d="M4 12h16m-5-5 5 5-5 5"/>', search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>', download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', check: '<path d="m5 12 4 4L19 6"/>', close: '<path d="m6 6 12 12M6 18 18 6"/>', edit: '<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z"/>', trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>', shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>', chevron: '<path d="m9 6 6 6-6 6"/>', print: '<path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 15h12v6H6z"/>', box: '<path d="m12 3 9 5-9 5-9-5 9-5zm-9 5v10l9 5 9-5V8M12 13v10"/>' }[name] || ""}</svg>`;
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const id = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const rupiah = (n) => "Rp" + Math.abs(n).toLocaleString("id-ID");
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = iso(new Date());
let month = today.slice(0, 7),
  page = ["dues", "notifications"].includes(
    new URL(location.href).searchParams.get("page"),
  )
    ? new URL(location.href).searchParams.get("page")
    : "overview",
  query = "",
  filter = "all",
  modalType = "income",
  editing = null,
  duesWeek = "";
const monthName = (m) =>
  new Date(m + "-02T12:00:00").toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
const dateName = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
let reportMode = "month",
  reportYear = today.slice(0, 4);
const KEY = "flexkas:v1";
let storageOK = true;

let state = initialTeam(),
  localArchive = null,
  teamBackup = null;
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (
    saved &&
    Array.isArray(saved.members) &&
    Array.isArray(saved.transactions)
  )
    localArchive = saved;
} catch {}

async function save(next) {
  if (!ensureAdmin()) return false;
  if (runtime.busy) {
    toast("Kas sedang disimpan. Tunggu sebentar.");
    return false;
  }
  runtime.busy = true;
  const generation = runtime.generation;
  document
    .querySelectorAll(".modal button[type=submit],#confirm")
    .forEach((b) => (b.disabled = true));
  try {
    const result = await writeSnapshot(next, runtime.revision);
    if (generation !== runtime.generation) return false;
    applySnapshot(result);
    try {
      await apiRequest("/api/transaction-notifications");
      await refreshNotifications();
    } catch {
      /* Cash and inbox events are already committed; push delivery can retry. */
    }
    return generation === runtime.generation;
  } catch (error) {
    toast(authMessage(error));
    return false;
  } finally {
    runtime.busy = false;
    document
      .querySelectorAll(".modal button[type=submit],#confirm")
      .forEach((b) => (b.disabled = false));
  }
}
let toastTimer;
function toast(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 4000);
}
const titles = {
  overview: "Beranda",
  transactions: "Transaksi",
  dues: "Iuran Tim",
  reports: "Laporan",
  notifications: "Notifikasi",
  members: "Anggota",
};
const navIcons = {
  overview: "home",
  transactions: "swap",
  dues: "wallet",
  reports: "chart",
  notifications: "bell",
  members: "users",
};
function nav() {
  return Object.entries(titles)
    .map(
      ([key, title]) =>
        `<button data-page="${key}" class="${page === key ? "active" : ""}" ${page === key ? 'aria-current="page"' : ""}>${icon(navIcons[key])}<span>${title}</span>${key === "notifications" ? `<span class="notification-count" data-inbox-badge ${unreadNotifications() ? "" : "hidden"}>${unreadNotifications()}</span>` : ""}${key === "members" ? `<span class="count">${state.members.length}</span>` : ""}</button>`,
    )
    .join("");
}
const initials = (n) =>
  n
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
function avatar(m, i = 0) {
  return `<span class="avatar" style="background:${["#e7eff9", "#f2ece7", "#e9f1ed", "#efecf5"][i % 4]};color:${["#587fa8", "#a3856e", "#6f9483", "#9483b0"][i % 4]}">${esc(initials(m.name))}</span>`;
}
function selected() {
  return state.transactions.filter((t) => t.date.slice(0, 7) === month);
}
const total = (tx, type) =>
  tx.filter((t) => t.type === type).reduce((a, t) => a + t.amount, 0);
const balance = () => cashBalance(state);
const paidFor = (m) =>
  paidForMember(
    state,
    m.id,
    state.duesFrequency === "weekly" ? duesWeek : month,
  );
const monthSelect = () =>
  `<input type="month" class="month-picker" aria-label="Pilih bulan laporan" value="${month}" min="2000-01" max="2100-12" id="month">`;
function heading(title, subtitle, extra = "") {
  return `<div class="page-heading"><div><p class="eyebrow">RUANG KEUANGAN FLEXBOX</p><h1>${title}</h1><p class="subtitle">${subtitle}</p></div><div class="actions">${extra}</div></div>`;
}
function summary() {
  const tx = selected(),
    income = total(tx, "income"),
    expense = total(tx, "expense");
  return `<div class="summary"><section class="card balance"><div class="card-label">Saldo kas Flexbox ${icon("wallet")}</div><p class="money">${balance() < 0 ? "−" : ""}${rupiah(balance())}</p><p class="balance-footer">Tersimpan untuk tumbuh bersama.</p>${canEdit() ? `<div class="hero-actions"><button class="income" data-add="income">${icon("plus")} Tambah pemasukan</button><button class="expense" data-add="expense">${icon("up")} Catat pengeluaran</button></div>` : `<div class="read-only-pill">${icon("shield")} Akses lihat saja · kas dikelola Fakhri</div>`}</section><section class="card metric in"><span class="metric-icon">${icon("down")}</span><div><div class="card-label">Pemasukan</div><p class="money">${rupiah(income)}</p><div class="metric-footer">${esc(monthName(month))}</div></div></section><section class="card metric out"><span class="metric-icon out">${icon("up")}</span><div><div class="card-label">Pengeluaran</div><p class="money">${rupiah(expense)}</p><div class="metric-footer">${esc(monthName(month))}</div></div></section></div>`;
}
function chart() {
  let months = [];
  for (let i = 5; i >= 0; i--) {
    let d = new Date(month + "-02T12:00:00");
    d.setMonth(d.getMonth() - i);
    let key = iso(d).slice(0, 7),
      tx = state.transactions.filter((t) => t.date.startsWith(key));
    months.push({
      key,
      name: d.toLocaleDateString("id-ID", { month: "short" }),
      income: total(tx, "income"),
      expense: total(tx, "expense"),
    });
  }
  let peak = Math.max(...months.flatMap((m) => [m.income, m.expense]), 1000);
  let step = 10 ** Math.floor(Math.log10(peak)),
    ceiling = Math.ceil((peak * 1.1) / step) * step;
  const compact = (n) =>
    n >= 1000000
      ? (n / 1000000).toLocaleString("id-ID") + " jt"
      : n >= 1000
        ? (n / 1000).toLocaleString("id-ID") + " rb"
        : String(n);
  return `<div class="chart"><div class="chart-grid">${[1, 0.75, 0.5, 0.25, 0].map((v) => `<div><span>${v ? compact(ceiling * v) : "0"}</span></div>`).join("")}</div>${months.map((m) => `<div class="bar-group" role="img" aria-label="${esc(monthName(m.key))}: pemasukan ${rupiah(m.income)}, pengeluaran ${rupiah(m.expense)}"><div class="bar" style="height:${(m.income / ceiling) * 100}%" title="Pemasukan ${rupiah(m.income)}"></div><div class="bar expense" style="height:${(m.expense / ceiling) * 100}%" title="Pengeluaran ${rupiah(m.expense)}"></div><small>${m.name}</small></div>`).join("")}</div>`;
}
function chartCard() {
  return `<section class="card"><div class="section-head"><div><h2>Arus kas tim</h2><p>Perjalanan kas dalam 6 bulan terakhir</p></div><div class="chart-legend"><span><i></i>Masuk</span><span><i class="out"></i>Keluar</span></div></div>${chart()}<div class="chart-tip">${icon("info")} Catatan yang rapi, keputusan tim yang lebih pasti.</div></section>`;
}
function duesCard() {
  let paid = state.members.filter((m) => paidFor(m) >= duesTarget()).length,
    n = state.members.length;
  return `<section class="card dues-card"><div class="section-head"><div><h2>${isWeekly() ? (currentWeek()?.start <= today && currentWeek()?.end >= today ? "Iuran minggu ini" : "Iuran periode terpilih") : "Iuran bulan ini"}</h2><p>${esc(duesLabel())} · ${rupiah(duesTarget())} / anggota</p></div><button class="text-btn" data-page="dues">Lihat iuran ${icon("chevron")}</button></div><div class="dues-total"><strong>${paid}<span> / ${n}</span></strong><span>anggota sudah lunas</span></div><div class="dues-progress"><div class="progress"><i style="width:${n ? (paid / n) * 100 : 0}%"></i></div><div class="progress-label"><span>${n - paid ? `${n - paid} anggota belum lunas` : "Semua iuran sudah beres"}</span><span>${n ? Math.round((paid / n) * 100) : 0}%</span></div></div><div class="bottom-link"><div class="avatar-stack">${state.members
    .slice(0, 4)
    .map((m, i) => avatar(m, i))
    .join(
      "",
    )}</div><button class="text-btn" data-page="dues">${icon("chevron")} ${canEdit() ? "Catat pembayaran" : "Lihat status"}</button></div></section>`;
}
function rows(tx, editable = false) {
  if (!tx.length)
    return `<tr><td colspan="6"><div class="empty">${icon("swap")}<strong>Belum ada transaksi</strong>${canEdit() ? "Catat pemasukan atau pengeluaran pertamamu." : "Belum ada catatan dari bendahara."}</div></td></tr>`;
  return tx
    .map(
      (t) =>
        `<tr><td><div class="transaction-name"><span class="tx-icon ${t.type}">${icon(t.type === "income" ? "down" : "up")}</span><div><strong>${esc(t.title)}</strong><small>${esc(t.note || (t.type === "income" ? "Pemasukan kas" : "Pengeluaran kas"))}</small></div></div></td><td class="muted">${dateName(t.date)}</td><td><span class="category">${esc(t.category)}</span></td><td class="amount ${t.type}">${t.type === "income" ? "+" : "−"}${rupiah(t.amount)}</td>${editable ? `<td><button class="icon-button" data-edit="${esc(t.id)}" aria-label="Edit ${esc(t.title)}">${icon("edit")}</button><button class="icon-button" data-delete="${esc(t.id)}" aria-label="Hapus ${esc(t.title)}">${icon("trash")}</button></td>` : ""}</tr>`,
    )
    .join("");
}
function table(tx, editable = false) {
  return `<div class="table-wrap"><table><thead><tr><th>TRANSAKSI</th><th>TANGGAL</th><th>KATEGORI</th><th style="text-align:right">NOMINAL</th>${editable ? "<th>AKSI</th>" : ""}</tr></thead><tbody>${rows(tx, editable)}</tbody></table></div>`;
}
const sorted = (tx) =>
  [...tx].reverse().sort((a, b) => b.date.localeCompare(a.date));
function overview() {
  return `<div class="home-welcome"><div><p class="eyebrow">FLEXBOX TEAM</p><h1>Halo, tim hebat!</h1><p>Yuk, jaga kas tim tetap sehat.</p></div><div class="welcome-meta desktop-only"><span class="period-caption">PERIODE LAPORAN</span>${monthSelect()}</div><span class="welcome-mark">${icon("box")}</span></div>${personalCard()}${summary()}<div class="home-grid"><div class="desktop-chart desktop-only">${chartCard()}</div><div class="home-tools"><p class="quick-label">AKSES CEPAT</p><div class="quick-actions"><button data-page="dues"><span class="quick-icon">${icon("wallet")}</span>${canEdit() ? "Lihat iuran tim" : "Status iuranku"}</button><button data-page="members"><span class="quick-icon warm">${icon("users")}</span>Anggota tim</button><button data-page="reports"><span class="quick-icon green">${icon("chart")}</span>Lihat laporan</button></div>${canEdit() ? `<button class="expense-prompt" data-add="expense"><span>${icon("up")}</span><span><strong>Habis pakai uang kas?</strong><small>Catat pengeluarannya di sini.</small></span>${icon("arrow")}</button>` : `<div class="viewer-note">${icon("shield")} Pembayaran dan pengeluaran dicatat oleh bendahara.</div>`}</div><div class="home-dues">${duesCard()}</div><div class="home-activity"><div class="section-head home-section-head"><h2>Aktivitas terakhir</h2><button class="text-btn" data-page="transactions">Lihat semua ${icon("chevron")}</button></div><section class="card transactions-card">${table(sorted(selected()).slice(0, 5))}<div class="table-footer"><span>${selected().length} transaksi · ${esc(monthName(month))}</span><span>Kas tercatat ${icon("check")}</span></div></section></div></div>`;
}
function transactions() {
  return (
    heading(
      "Buku kas tim",
      "Setiap transaksi tercatat, setiap rupiah terpantau.",
      `${monthSelect()}${canEdit() ? `<button class="btn primary" data-add="income">${icon("plus")} Catat transaksi</button>` : ""}`,
    ) +
    `<section class="card transactions-card"><div class="toolbar"><div class="search">${icon("search")}<input id="search" placeholder="Cari nama atau catatan transaksi…" aria-label="Cari transaksi" value="${esc(query)}"></div><select class="filter" id="type-filter" aria-label="Filter jenis transaksi"><option value="all">Semua transaksi</option><option value="income" ${filter === "income" ? "selected" : ""}>Pemasukan</option><option value="expense" ${filter === "expense" ? "selected" : ""}>Pengeluaran</option></select><button class="btn" id="export-tx">${icon("download")} Ekspor CSV</button></div><div id="filtered-table">${filteredTable()}</div></section>`
  );
}
function filteredTable() {
  let tx = sorted(selected()).filter(
    (t) =>
      (filter === "all" || t.type === filter) &&
      (t.title + " " + t.note + " " + t.category)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    table(tx, canEdit()) +
    `<div class="table-footer"><span>${tx.length} transaksi ditemukan</span><span>Periode ${esc(monthName(month))}</span></div>`
  );
}
function dues() {
  let received = state.members.reduce(
      (a, m) => a + Math.min(paidFor(m), duesTarget()),
      0,
    ),
    target = state.members.length * duesTarget(),
    extra = state.members.reduce(
      (a, m) => a + Math.max(0, paidFor(m) - duesTarget()),
      0,
    );
  return (
    heading(
      "Iuran tim Flexbox",
      isWeekly()
        ? "Setoran setiap Jumat, tercatat per minggu."
        : "Pantau setoran setiap anggota tim.",
      `${duesPicker()}${canEdit() ? `<button class="btn primary" data-bulk-pay="">${icon("wallet")} Bayar 1 bulan / sekaligus</button><button class="btn" id="remind-unpaid" ${currentWeek()?.start > today || !state.members.some((m) => m.name.trim().toLowerCase() !== "fakhri" && paidFor(m) < duesTarget()) ? "disabled" : ""}>${icon("bell")} Ingatkan yang belum lunas</button>` : ""}`,
    ) +
    `<div class="card dues-setting"><div><h3>Iuran ${isWeekly() ? "mingguan" : "bulanan"} · ${rupiah(duesTarget())} / anggota</h3><p>${esc(duesRange())}<br>Tercapai ${rupiah(received)} dari target ${rupiah(target)}${extra ? `<br>Lebih bayar periode ini: ${rupiah(extra)}` : ""}</p></div>${canEdit() ? `<button class="btn" id="edit-dues">${icon("edit")} Atur nominal</button>` : ""}</div><section class="card dues-full"><div class="table-wrap"><table><thead><tr><th>ANGGOTA</th><th>TERBAYAR</th><th>STATUS</th><th>TINDAKAN</th></tr></thead><tbody>${
      state.members
        .map((m, i) => {
          let paid = paidFor(m),
            full = paid >= duesTarget();
          return `<tr><td><div class="transaction-name">${avatar(m, i)}<div><strong>${esc(m.name)}</strong><small>${esc(m.role)}</small></div></div></td><td>${rupiah(paid)}${paid < duesTarget() ? `<small>Sisa ${rupiah(duesTarget() - paid)}</small>` : paid > duesTarget() ? `<small>Lebih ${rupiah(paid - duesTarget())}</small>` : ""}</td><td><span class="badge ${full ? "" : "red"}">${paid > duesTarget() ? "Lebih bayar" : full ? "Lunas" : paid ? "Sebagian" : "Belum bayar"}</span></td><td><div class="dues-actions">${full ? `<span class="muted">${icon("check")} Tercatat di periode ini</span>` : canEdit() ? `<button class="btn" data-pay="${esc(m.id)}">${icon("plus")} Catat bayar</button>` : `<span class="muted">Menunggu catatan bendahara</span>`}${canEdit() ? `<button class="btn" data-bulk-pay="${esc(m.id)}">Bayar sekaligus</button>` : ""}${memberReminderActions(m, full)}</div></td></tr>`;
        })
        .join("") ||
      '<tr><td colspan="4"><div class="empty">Tambahkan anggota terlebih dahulu.</div></td></tr>'
    }</tbody></table></div><div class="table-footer"><span>${state.members.filter((m) => paidFor(m) >= duesTarget()).length} dari ${state.members.length} anggota lunas</span><span>${esc(duesLabel())}</span></div></section><p class="subtitle">Cicilan dijumlahkan pada periode yang sama. Lebih bayar tetap di minggu asal; tidak otomatis dipindahkan ke minggu berikutnya. Tanggal bayar tetap mengikuti transaksi asli. Untuk membayar di muka atau melunasi beberapa minggu, pilih Bayar 1 bulan / sekaligus.</p>`
  );
}
function reportModeControl() {
  return `<div class="report-mode" role="group" aria-label="Jenis laporan"><button data-report-mode="month" class="${reportMode === "month" ? "active" : ""}" aria-pressed="${reportMode === "month"}">Bulanan</button><button data-report-mode="year" class="${reportMode === "year" ? "active" : ""}" aria-pressed="${reportMode === "year"}">Tahunan</button></div>`;
}
function reports() {
  if (reportMode === "year")
    return annualReportView(state, reportYear, {
      esc,
      rupiah,
      heading,
      icon,
      table,
      sorted,
      monthName,
      modeControl: reportModeControl(),
    });
  const tx = selected(),
    inc = total(tx, "income"),
    out = total(tx, "expense"),
    net = inc - out,
    categories = {};
  tx.filter((t) => t.type === "expense").forEach(
    (t) => (categories[t.category] = (categories[t.category] || 0) + t.amount),
  );
  return (
    heading(
      "Laporan yang bicara.",
      "Pahami ke mana kas tim bergerak, bulan demi bulan.",
      `${reportModeControl()}${monthSelect()}<button class="btn" id="print">${icon("print")} Cetak</button><button class="btn primary" id="export-report">${icon("download")} Ekspor CSV</button>`,
    ) +
    `<div class="stat-grid"><div class="card"><p>Total pemasukan</p><strong style="color:var(--green)">${rupiah(inc)}</strong></div><div class="card"><p>Total pengeluaran</p><strong style="color:var(--red)">${rupiah(out)}</strong></div><div class="card"><p>Selisih kas bulan ini</p><strong>${net < 0 ? "−" : "+"}${rupiah(net)}</strong></div></div><div class="report-grid">${chartCard()}<section class="card"><div class="section-head"><div><h2>Pengeluaran per kategori</h2><p>${esc(monthName(month))} · ${tx.filter((t) => t.type === "expense").length} transaksi</p></div></div>${
      Object.entries(categories)
        .sort((a, b) => b[1] - a[1])
        .map(
          ([name, value]) =>
            `<div class="category-row"><div><span>${esc(name)}</span><b>${rupiah(value)}</b></div><div class="progress"><i style="width:${(value / out) * 100}%"></i></div></div>`,
        )
        .join("") ||
      '<div class="empty">Belum ada pengeluaran pada bulan ini.</div>'
    }<div class="report-note">${icon("info")} Laporan dihitung dari transaksi pada bulan terpilih. Saldo total juga mencakup transaksi di bulan-bulan lainnya.</div></section></div><section class="card transactions-card"><div class="section-head"><h2>Rincian transaksi · ${esc(monthName(month))}</h2></div>${table(sorted(tx))}</section>`
  );
}
function members() {
  return (
    heading(
      "Tim Flexbox",
      "Lima akun, dengan hak akses sesuai tanggung jawab.",
    ) +
    `<div class="member-grid">${state.members.map((m, i) => `<section class="card member-card"><div class="member-card-top">${avatar(m, i)}<div><h3>${esc(m.name)}</h3><p>${esc(m.role)}</p></div><span class="badge access-badge">${m.name.toLowerCase() === "fakhri" ? "Admin" : "Lihat saja"}</span></div><div class="member-stat"><span>Iuran ${esc(duesLabel())}</span><span class="badge ${paidFor(m) >= duesTarget() ? "" : "red"}">${paidFor(m) >= duesTarget() ? "Lunas" : "Belum lunas"}</span></div></section>`).join("")}</div><p class="subtitle">Hanya Fakhri yang dapat mencatat atau mengubah kas. Anggota lain melihat catatan dan status iuran.</p>`
  );
}
function render() {
  if (!runtime.profile) {
    renderAuth();
    return;
  }
  const previousScreen = captureScreen();
  document.title = `${titles[page]} — FlexKas`;
  $("#app").innerHTML =
    `<aside class="desktop-sidebar"><button class="sidebar-logo" data-page="overview" aria-label="FlexKas — kembali ke beranda"><img src="/assets/flexkas-logo.svg" alt="FlexKas — kas tim Flexbox"></button><div class="sidebar-workspace"><span>${icon("box")}</span><div><strong>Flexbox Team</strong><small>Ruang keuangan tim</small></div></div><p class="sidebar-label">WORKSPACE</p><nav class="desktop-nav" aria-label="Navigasi desktop">${nav()}</nav><div class="sidebar-bottom"><div class="sidebar-note">${icon("shield")}<strong>Kas yang transparan.</strong><p>Catat setiap transaksi.<br>Pantau iuran bersama tim.</p></div><button class="sidebar-team" id="side-settings"><span class="avatar">${esc(initials(runtime.profile.display_name))}</span><span><strong>${esc(runtime.profile.display_name)}</strong><small>${canEdit() ? "Admin · Bendahara" : "Akses lihat saja"}</small></span>${icon("chevron")}</button></div></aside><div class="layout"><header class="topbar"><div class="desktop-breadcrumb"><span>Workspace</span>${icon("chevron")}<strong>${titles[page]}</strong></div><a href="#" class="mobile-brand" id="home-logo" aria-label="FlexKas — Beranda"><img src="/assets/flexkas-logo.svg" alt="FlexKas — satu tim, satu kas"></a><div class="top-right"><span class="desktop-date">${icon("calendar")}${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</span><button class="install-icon" id="install-app" aria-label="Pasang FlexKas di layar utama">${icon("download")}<span>Pasang aplikasi</span></button><button class="team-button" id="team-settings" aria-label="Akun FlexKas"><span>${esc(initials(runtime.profile.display_name))}</span></button></div></header><main class="page-${page}">${{ overview, transactions, dues, reports, notifications, members }[page]()}${syncNote()}<footer class="page-footer">Satu tim. Satu kas. <b>Flexbox.</b></footer></main><nav class="bottom-nav" aria-label="Navigasi utama">${nav()}</nav></div>`;
  bind();
  $("#home-logo").onclick = (e) => {
    e.preventDefault();
    page = "overview";
    month = today.slice(0, 7);
    render();
    window.scrollTo(0, 0);
  };
  $("#side-settings").onclick = teamSettings;
  $("#team-settings").onclick = teamSettings;
  $("#install-app").onclick = installApp;
  installExperience?.refreshButtons();
  animateScreen(previousScreen, page);
}
function bind() {
  bindNotificationControls();
  bindReminderControls();
  document.querySelectorAll("[data-report-mode]").forEach(
    (button) =>
      (button.onclick = () => {
        reportMode = button.dataset.reportMode;
        render();
      }),
  );
  $("#report-year")?.addEventListener("change", (event) => {
    reportYear = event.target.value;
    render();
  });
  $("#export-annual")?.addEventListener("click", () =>
    download(
      annualReportCsv(annualReportData(state, reportYear)),
      "FlexKas-Rekap-" + reportYear + ".csv",
      "text/csv;charset=utf-8",
    ),
  );
  document
    .querySelectorAll("[data-bulk-pay]")
    .forEach(
      (button) =>
        (button.onclick = () => bulkDuesModal(button.dataset.bulkPay)),
    );
  $("#refresh-cloud")?.addEventListener("click", () => refreshCloud(true));
  $("#open-import")?.addEventListener("click", importCashSheet);
  $("#dues-period")?.addEventListener("change", (e) => {
    duesWeek = e.target.value;
    render();
  });
  document.querySelectorAll("[data-page]").forEach(
    (b) =>
      (b.onclick = async () => {
        page = b.dataset.page;
        query = "";
        filter = "all";
        render();
        if (page === "notifications") refreshNotifications(true);
        window.scrollTo({ top: 0, behavior: "instant" });
      }),
  );
  $("#month")?.addEventListener("change", (e) => {
    if (/^\d{4}-\d{2}$/.test(e.target.value)) {
      month = e.target.value;
      render();
    }
  });
  document
    .querySelectorAll("[data-add]")
    .forEach((b) => (b.onclick = async () => transactionModal(b.dataset.add)));
  document
    .querySelectorAll("[data-pay]")
    .forEach(
      (b) =>
        (b.onclick = async () =>
          transactionModal("income", null, b.dataset.pay)),
    );
  bindRows();
  $("#search")?.addEventListener("input", (e) => {
    query = e.target.value;
    $("#filtered-table").innerHTML = filteredTable();
    bindRows();
  });
  $("#type-filter")?.addEventListener("change", (e) => {
    filter = e.target.value;
    $("#filtered-table").innerHTML = filteredTable();
    bindRows();
  });
  $("#export-tx")?.addEventListener("click", exportCSV);
  $("#export-report")?.addEventListener("click", exportCSV);
  $("#print")?.addEventListener("click", () => window.print());
  $("#add-member")?.addEventListener("click", () => memberModal());
  document
    .querySelectorAll("[data-member]")
    .forEach((b) => (b.onclick = async () => memberModal(b.dataset.member)));
  $("#edit-dues")?.addEventListener("click", duesModal);
  if ($("#start-empty"))
    $("#start-empty").onclick = async () =>
      confirmModal(
        "Mulai kas tim kamu",
        "Data contoh dan perubahannya akan dihapus dari browser ini. Kas baru dimulai dari saldo nol dengan lima anggota Flexbox. Pastikan data yang dibutuhkan sudah diekspor.",
        async () => {
          if (await save(initialTeam())) {
            closeModal();
            render();
            toast("Kas Flexbox siap. Impor Excel untuk memuat catatan kas.");
          }
        },
        "Mulai kas kosong",
      );
  $("#backup")?.addEventListener("click", () =>
    download(
      JSON.stringify(state, null, 2),
      "flexkas-backup-" + today + ".json",
      "application/json",
    ),
  );
}
function bindRows() {
  if (!canEdit()) return;
  document
    .querySelectorAll("[data-edit]")
    .forEach(
      (b) => (b.onclick = async () => transactionModal(null, b.dataset.edit)),
    );
  document.querySelectorAll("[data-delete]").forEach(
    (b) =>
      (b.onclick = async () => {
        let t = state.transactions.find((t) => t.id === b.dataset.delete);
        if (t.type === "income" && balance() - t.amount < 0) {
          toast(
            "Hapus atau koreksi pengeluaran terkait agar saldo tidak negatif.",
          );
          return;
        }
        confirmModal(
          "Hapus transaksi?",
          `${t.title} sebesar ${rupiah(t.amount)} akan dihapus. Saldo dan status iuran ikut dihitung ulang.`,
          async () => {
            if (
              await save({
                ...state,
                transactions: state.transactions.filter((x) => x.id !== t.id),
              })
            ) {
              closeModal();
              render();
              toast("Transaksi dihapus.");
            }
          },
          "Hapus transaksi",
        );
      }),
  );
}
let lastFocus;
function openModal(title, subtitle, body) {
  lastFocus = document.activeElement;
  $("#modal-root").innerHTML =
    `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 id="modal-title">${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="icon-button" id="close-modal" aria-label="Tutup dialog">${icon("close")}</button></div><div class="modal-body">${body}</div></section></div>`;
  document.body.style.overflow = "hidden";
  $("#close-modal").onclick = closeModal;
  $(".modal-backdrop").onclick = (e) => {
    if (e.target === e.currentTarget) closeModal();
  };
  $("#cancel-modal")?.addEventListener("click", closeModal);
  openPanel($(".modal-backdrop"));
  requestAnimationFrame(() =>
    $(".modal input,.modal select,.modal button")?.focus(),
  );
}
function closeModal() {
  const backdrop = $("#modal-root .modal-backdrop");
  if (!backdrop) return;
  document.body.style.overflow = "";
  lastFocus?.focus();
  closePanel(backdrop, () => {
    if (!$("#modal-root").firstElementChild)
      queueMicrotask(() => installExperience?.maybeOffer());
  });
}
document.addEventListener("keydown", (e) => {
  const m = $(".modal");
  if (!m || m.closest("[data-closing]")) return;
  if (e.key === "Escape") closeModal();
  if (e.key === "Tab") {
    const focus = [
        ...m.querySelectorAll('button,input,select,textarea,[tabindex="0"]'),
      ].filter((x) => !x.disabled),
      first = focus[0],
      last = focus.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  }
});
function confirmModal(title, text, action, label = "Lanjutkan") {
  openModal(
    title,
    "Pastikan sebelum melanjutkan.",
    `<p class="confirm-text">${esc(text)}</p><div class="modal-actions"><button class="btn" id="cancel-modal">Batal</button><button class="btn danger" id="confirm">${esc(label)}</button></div>`,
  );
  $("#confirm").onclick = action;
}
const categories = {
  income: ["Proyek", "Iuran", "Donasi", "Lainnya"],
  expense: ["Operasional", "Peralatan", "Konsumsi", "Transportasi", "Lainnya"],
};
function transactionModal(type = "income", txId = null, memberId = null) {
  if (!ensureAdmin()) return;
  let t = state.transactions.find((t) => t.id === txId),
    m = state.members.find((m) => m.id === memberId);
  editing = t?.id || null;
  modalType = t?.type || type || "income";
  openModal(
    t ? "Edit transaksi" : m ? "Catat pembayaran iuran" : "Catat transaksi",
    "Catatan kecil untuk kas yang lebih teratur.",
    `<form id="tx-form"><div class="type-toggle"><button type="button" data-type="income">${icon("down")} Pemasukan</button><button type="button" data-type="expense">${icon("up")} Pengeluaran</button></div><div id="form-error" role="alert"></div><label class="field">Nama transaksi<input name="title" required maxlength="100" placeholder="Contoh: Konsumsi rapat tim" value="${esc(t?.title || (m ? "Iuran " + m.name.split(" ")[0] : ""))}"></label><div class="form-row"><label class="field">Nominal (Rp)<input name="amount" type="number" min="1" max="100000000000" step="1" inputmode="numeric" required placeholder="50000" value="${t?.amount || (m ? Math.max(1, duesTarget() - paidFor(m)) : "")}"></label><label class="field">Tanggal<input name="date" type="date" required min="2000-01-01" max="2100-12-31" value="${t?.date || today}"></label></div><label class="field">Kategori<select name="category" id="category"></select></label><div id="dues-fields" hidden><div class="form-row"><label class="field">Anggota<select name="memberId"><option value="">Pilih anggota</option>${state.members.map((m) => `<option value="${esc(m.id)}" ${m.id === (memberId || t?.memberId) ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select></label>${transactionPeriodField(t)}</div></div><label class="field">Catatan <span class="muted">(opsional)</span><textarea name="note" rows="2" maxlength="300" placeholder="Keterangan tambahan…">${esc(t?.note || "")}</textarea></label><p class="form-hint">Pemasukan menambah saldo, pengeluaran mengurangi saldo. Transaksi iuran juga memperbarui status anggota.</p><div class="modal-actions"><button type="button" class="btn" id="cancel-modal">Batal</button><button class="btn primary" type="submit">${icon("check")} Simpan transaksi</button></div></form>`,
  );
  function updateType(category) {
    document
      .querySelectorAll("[data-type]")
      .forEach((b) =>
        b.classList.toggle("active", b.dataset.type === modalType),
      );
    $("#category").innerHTML = categories[modalType]
      .map((c) => `<option ${c === category ? "selected" : ""}>${c}</option>`)
      .join("");
    duesFields();
  }
  function duesFields() {
    $("#dues-fields").hidden = !(
      $("#category").value === "Iuran" && modalType === "income"
    );
  }
  updateType(t?.category || (m ? "Iuran" : null));
  document.querySelectorAll("[data-type]").forEach(
    (b) =>
      (b.onclick = async () => {
        modalType = b.dataset.type;
        updateType();
      }),
  );
  $("#category").onchange = duesFields;
  $("#tx-form").onsubmit = async (e) => {
    e.preventDefault();
    let f = new FormData(e.target),
      amount = Number(f.get("amount")),
      isDues = modalType === "income" && f.get("category") === "Iuran";
    function error(msg) {
      $("#form-error").innerHTML = `<p class="error">${esc(msg)}</p>`;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e11)
      return error("Masukkan nominal bulat antara Rp1 dan Rp100 miliar.");
    if (!String(f.get("title")).trim())
      return error("Nama transaksi harus diisi.");
    if (
      isDues &&
      (!f.get("memberId") ||
        !(isWeekly() ? f.get("duesPeriod") : f.get("duesMonth")))
    )
      return error("Pilih anggota dan periode untuk pembayaran iuran.");
    let remaining =
      balance() - (t ? (t.type === "income" ? t.amount : -t.amount) : 0);
    if (modalType === "expense" && amount > remaining)
      return error(
        "Saldo tidak mencukupi. Maksimal pengeluaran " +
          rupiah(Math.max(0, remaining)) +
          ".",
      );
    if (
      t?.type === "income" &&
      balance() - t.amount + (modalType === "income" ? amount : -amount) < 0
    )
      return error(
        "Perubahan ini membuat saldo negatif. Periksa transaksi terkait dahulu.",
      );
    let record = {
      id: editing || id(),
      type: modalType,
      title: String(f.get("title")).trim(),
      amount,
      date: String(f.get("date")),
      category: String(f.get("category")),
      note: String(f.get("note")).trim(),
      ...(isDues
        ? {
            memberId: String(f.get("memberId")),
            ...(isWeekly()
              ? { duesPeriod: String(f.get("duesPeriod")) }
              : { duesMonth: String(f.get("duesMonth")) }),
          }
        : {}),
    };
    if (
      await save({
        ...state,
        transactions: t
          ? state.transactions.map((x) => (x.id === editing ? record : x))
          : [...state.transactions, record],
      })
    ) {
      closeModal();
      render();
      toast("Transaksi berhasil disimpan.");
    }
  };
}
function memberModal() {
  toast("Akun tim dikelola pengelola. Peran tidak dapat diubah dari browser.");
}
function duesModal() {
  if (!ensureAdmin()) return;
  openModal(
    `Atur iuran ${isWeekly() ? "mingguan" : "bulanan"}`,
    "Nominal berlaku sebagai target untuk semua anggota.",
    `<form id="dues-form"><label class="field">Nominal per anggota (Rp)<input type="number" name="amount" required min="1" max="1000000000" step="1" value="${duesTarget()}"></label><p class="form-hint">Pengaturan ini digunakan untuk semua periode. Pembayaran asli tetap tersimpan dan status lunas dihitung ulang. ${isWeekly() ? "Jadwal minggu mengikuti workbook yang diimpor." : ""}</p><div class="modal-actions"><button type="button" class="btn" id="cancel-modal">Batal</button><button class="btn primary" type="submit">Simpan nominal</button></div></form>`,
  );
  $("#dues-form").onsubmit = async (e) => {
    e.preventDefault();
    let value = Number(new FormData(e.target).get("amount"));
    if (!Number.isSafeInteger(value) || value <= 0) return;
    if (
      await save({
        ...state,
        ...(isWeekly() ? { weeklyDues: value } : { monthlyDues: value }),
      })
    ) {
      closeModal();
      render();
      toast("Nominal iuran diperbarui.");
    }
  };
}
function download(content, name, type) {
  let blob = new Blob([content], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("File siap diunduh.");
}
function exportCSV() {
  let cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  let tx = sorted(
    page === "reports" && reportMode === "year"
      ? annualReportData(state, reportYear).transactions
      : selected(),
  ).filter(
    (t) =>
      page !== "transactions" ||
      ((filter === "all" || t.type === filter) &&
        (t.title + " " + t.note + " " + t.category)
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  let lines = [
    [
      "Tanggal",
      "Transaksi",
      "Jenis",
      "Kategori",
      "Nominal (Rp)",
      "Anggota",
      "Periode Iuran",
      "Pencatat Pengeluaran",
      "Catatan",
    ],
    ...tx.map((t) => [
      t.date,
      t.title,
      t.type === "income" ? "Pemasukan" : "Pengeluaran",
      t.category,
      t.amount,
      state.members.find((m) => m.id === t.memberId)?.name || "",
      t.duesPeriod || t.duesMonth || "",
      t.recordedBy || "",
      t.note,
    ]),
  ];
  download(
    "\uFEFF" + lines.map((r) => r.map(cell).join(";")).join("\r\n"),
    "FlexKas-" +
      (page === "reports" && reportMode === "year" ? reportYear : month) +
      ".csv",
    "text/csv;charset=utf-8",
  );
}

function teamSettings() {
  const profile = runtime.profile;
  openModal(
    "Akun FlexKas",
    runtime.session?.user.email || profile.login_email,
    `<div class="account-identity">${avatar({ name: profile.display_name })}<div><strong>${esc(profile.display_name)}</strong><span>${esc(profile.display_role)} · ${canEdit() ? "Admin" : "Lihat saja"}</span></div></div><div class="account-sync"><span>Kas bersama</span><strong>Terhubung ke Supabase</strong></div><div class="account-actions"><button class="btn" id="account-password">Ganti password</button><button class="btn" id="account-refresh">Muat ulang kas</button><button class="btn" id="account-install">Pasang di layar utama</button>${canEdit() ? '<button class="btn" id="account-backup">Unduh cadangan kas JSON</button><button class="btn" id="account-reminders">Pengingat anggota di Iuran Tim</button>' : '<button class="btn" id="account-notifications">Buka Notifikasi</button>'}</div><p class="form-hint reminder-account-note">${canEdit() ? "Kirim pengingat atau tes per orang melalui Iuran Tim. Tes tetap bisa diterima ketika sudah lunas." : "Pengingat diatur dan dikirim Fakhri. Kamu hanya menerima pesan di menu Notifikasi dan mengizinkan perangkatmu sendiri."}</p>${canEdit() && localArchive && !localArchive.demo && localArchive.transactions?.length ? `<button class="btn" id="import-local">Tinjau ${localArchive.transactions.length} transaksi dari perangkat ini</button>` : ""}<button class="btn danger account-logout" id="account-logout">Keluar dari akun</button>`,
  );
  $("#account-backup")?.addEventListener("click", () =>
    download(
      JSON.stringify(state, null, 2),
      "flexkas-backup-" + today + ".json",
      "application/json",
    ),
  );
  $("#account-password").onclick = passwordModal;
  $("#account-refresh").onclick = async () => {
    closeModal();
    await refreshCloud(true);
  };
  $("#account-install").onclick = () => {
    closeModal();
    installApp();
  };
  $("#account-logout").onclick = logoutAccount;
  $("#account-reminders")?.addEventListener("click", () => {
    closeModal();
    page = "dues";
    render();
    window.scrollTo(0, 0);
  });
  $("#account-notifications")?.addEventListener("click", () => {
    closeModal();
    openNotifications();
  });
  $("#import-local")?.addEventListener("click", localImportModal);
}
function installApp() {
  installExperience?.open();
}
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (import.meta.env.DEV && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      const own = registrations.filter(
        (r) => r.active?.scriptURL === location.origin + "/sw.js",
      );
      if (!own.length) return;
      await Promise.all(own.map((r) => r.unregister()));
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("flexkas-"))
          .map((k) => caches.delete(k)),
      );
      if (
        navigator.serviceWorker.controller?.scriptURL ===
        location.origin + "/sw.js"
      )
        location.reload();
    })
    .catch(() => {});
}
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

function isWeekly() {
  return state.duesFrequency === "weekly";
}
function duesTarget() {
  return weeklyTarget(state);
}
function currentWeek() {
  return state.duesPeriods?.find((p) => p.id === duesWeek);
}
function duesLabel() {
  const p = currentWeek();
  return isWeekly()
    ? p
      ? `Minggu ${p.week} · ${p.year}`
      : "Pilih minggu"
    : monthName(month);
}
function duesRange() {
  const p = currentWeek();
  return isWeekly() && p
    ? `${dateName(p.start)} – ${dateName(p.end)}`
    : monthName(month);
}
function periodOptions(value) {
  return (state.duesPeriods || [])
    .map(
      (p) =>
        `<option value="${esc(p.id)}" ${p.id === value ? "selected" : ""}>${esc(p.year)} · Minggu ${esc(p.week)} (${dateName(p.start)} – ${dateName(p.end)})</option>`,
    )
    .join("");
}
function duesPicker() {
  return isWeekly()
    ? `<select id="dues-period" class="month-picker week-picker" aria-label="Pilih minggu iuran">${periodOptions(duesWeek)}</select>`
    : monthSelect();
}
function transactionPeriodField(t) {
  return isWeekly()
    ? `<label class="field">Minggu iuran<select name="duesPeriod" aria-label="Minggu iuran">${periodOptions(t?.duesPeriod || duesWeek)}</select></label>`
    : `<label class="field">Periode iuran<input name="duesMonth" type="month" min="2000-01" max="2100-12" value="${t?.duesMonth || month}"></label>`;
}
function importCashSheet() {
  if (!ensureAdmin()) return;
  openModal(
    "Impor Excel kas",
    "File dibaca di perangkat, lalu hasil disimpan ke kas bersama.",
    `<div class="import-intro"><p class="confirm-text">Pilih Excel dengan tab <strong>Kas Tim</strong> dan <strong>Catatan Pembayaran</strong>. Anggota, iuran mingguan, tanggal bayar, dan pengeluaran dibaca dari file.</p><p class="form-hint">Pratinjau ditampilkan sebelum disimpan. Mengimpor ulang mengganti seluruh data kas bersama, sehingga transaksi tidak terduplikasi. Cadangan sebelum impor disimpan otomatis.</p><input id="cash-file" type="file" accept=".xlsx" hidden><button class="btn primary" id="pick-cash-file">${icon("download")} Pilih file .xlsx</button><div id="import-result" aria-live="polite"></div><button class="text-btn" id="restore-import">Pulihkan data sebelum impor terakhir</button></div>`,
  );
  $("#pick-cash-file").onclick = async () => $("#cash-file").click();
  $("#restore-import").onclick = restoreBeforeImport;
  $("#cash-file").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const button = $("#pick-cash-file"),
      result = $("#import-result");
    button.disabled = true;
    result.innerHTML =
      '<p class="form-hint">Membaca dan mencocokkan total Excel…</p>';
    try {
      if (!file.name.toLowerCase().endsWith(".xlsx"))
        throw new Error("Pilih file Excel dengan ekstensi .xlsx.");
      if (file.size > 5 * 1024 * 1024)
        throw new Error("Ukuran Excel maksimal 5 MB.");
      const imported = await readCashWorkbook(await file.arrayBuffer());
      if (!result.isConnected) return;
      result.innerHTML = `<div class="import-summary"><strong>${esc(file.name)}</strong><dl><div><dt>Anggota</dt><dd>${imported.members.length} orang</dd></div><div><dt>Transaksi</dt><dd>${imported.transactions.length} catatan</dd></div><div><dt>Iuran Jumat</dt><dd>${rupiah(imported.weeklyDues)} / orang</dd></div><div><dt>Saldo awal</dt><dd>${rupiah(imported.openingBalance)}</dd></div><div><dt>Total pemasukan</dt><dd>${rupiah(imported.importSummary.income)}</dd></div><div><dt>Total pengeluaran</dt><dd>${rupiah(imported.importSummary.expense)}</dd></div><div><dt>Saldo akhir</dt><dd>${rupiah(imported.importSummary.balance)}</dd></div></dl><p class="form-hint">Total sudah cocok dengan ringkasan di Excel. Seluruh data kas saat ini akan diganti oleh isi file ini.</p><button class="btn primary" id="confirm-import">Gunakan data Excel ini</button></div>`;
      $("#confirm-import").onclick = async () => {
        try {
          localStorage.setItem("flexkas:before-import", JSON.stringify(state));
        } catch {
          toast("Cadangan gagal disimpan. Impor dibatalkan.");
          return;
        }
        if (await save({ ...imported, sourceFile: file.name })) {
          duesWeek = chooseWeek(state, today);
          page = "overview";
          month = today.slice(0, 7);
          closeModal();
          render();
          window.scrollTo(0, 0);
          toast(`${imported.transactions.length} transaksi berhasil diimpor.`);
        }
      };
    } catch (error) {
      if (result.isConnected)
        result.innerHTML = `<p class="error">${esc(error.message || "File belum bisa dibaca.")}</p>`;
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  };
}
function restoreBeforeImport() {
  if (!ensureAdmin()) return;
  let previous;
  try {
    previous = JSON.parse(localStorage.getItem("flexkas:before-import"));
  } catch {}
  if (
    !previous ||
    !Array.isArray(previous.transactions) ||
    !Array.isArray(previous.members)
  ) {
    toast("Belum ada cadangan sebelum impor.");
    return;
  }
  confirmModal(
    "Pulihkan data sebelum impor?",
    "Data kas bersama akan diganti oleh cadangan sebelum impor terakhir.",
    async () => {
      if (await save(previous)) {
        duesWeek = chooseWeek(state, today);
        closeModal();
        render();
        toast("Data sebelum impor dipulihkan.");
      }
    },
    "Pulihkan cadangan",
  );
}
installExperience = createInstallExperience({
  onMessage: toast,
  isBusy: () =>
    runtime.loading ||
    !!document.querySelector("#modal-root .modal") ||
    document.activeElement?.matches("input,textarea,select"),
});
bootAccounts();

function canEdit() {
  return canManage(runtime.profile);
}
function ensureAdmin() {
  if (canEdit()) return true;
  toast("Akunmu hanya dapat melihat. Perubahan kas dilakukan Fakhri.");
  return false;
}
function applySnapshot(snapshot) {
  runtime.profile = {
    ...snapshot.profile,
    display_role: teamRole(snapshot.profile.member_key),
  };
  runtime.revision = Number(snapshot.revision);
  runtime.updatedAt = snapshot.updated_at;
  state = applyTeamRoles(snapshot.state);
  duesWeek = chooseWeek(state, today);
  if (inbox.userId !== runtime.profile.user_id) {
    inbox.userId = runtime.profile.user_id;
    inbox.rows = [];
    inbox.error = "";
    inbox.loading = false;
    inbox.prefs = notificationStore(inbox.userId);
  }
  clearPaidAlerts();
}
function renderAuth() {
  if (runtime.loading) {
    showLoading($("#app"));
    return;
  }
  showLogin($("#app"), {
    configured: cloudConfigured,
    error: runtime.error,
    onInstall: installApp,
    onRetry: cloudConfigured ? () => bootAccounts() : null,
    onSubmit: async (email, password) => {
      try {
        const session = await signIn(email, password);
        await connectSession(session);
      } catch (error) {
        throw new Error(authMessage(error));
      }
    },
  });
}
async function connectSession(session) {
  if (!session) {
    dismissReminderAlarm();
    runtime.generation++;
    runtime.session = null;
    runtime.profile = null;
    runtime.loading = false;
    state = initialTeam();
    inbox.userId = null;
    inbox.rows = [];
    inbox.prefs = null;
    inbox.error = "";
    inbox.loading = false;
    clearTimeout(toastTimer);
    $("#toast").textContent = "";
    $("#toast").classList.remove("show");
    closeModal();
    render();
    return;
  }
  if (runtime.profile && runtime.session?.user.id === session.user.id) {
    runtime.session = session;
    return;
  }
  dismissReminderAlarm();
  const generation = ++runtime.generation;
  runtime.session = session;
  runtime.profile = null;
  state = initialTeam();
  runtime.loading = true;
  runtime.error = "";
  closeModal();
  render();
  try {
    const snapshot = await readSnapshot();
    if (generation !== runtime.generation) return;
    applySnapshot(snapshot);
    runtime.loading = false;
    render();
    refreshNotifications();
  } catch (error) {
    if (generation !== runtime.generation) return;
    runtime.loading = false;
    runtime.profile = null;
    runtime.error = authMessage(error);
    render();
    throw error;
  }
}
let stopAuthListener = null,
  pollTimer = null;
async function bootAccounts() {
  runtime.loading = true;
  runtime.error = "";
  render();
  if (!cloud) {
    runtime.loading = false;
    render();
    return;
  }
  try {
    const { data, error } = await cloud.auth.getSession();
    if (error) throw error;
    await connectSession(data.session);
  } catch (error) {
    runtime.loading = false;
    runtime.error = authMessage(error);
    render();
  }
  if (!stopAuthListener) {
    const { data } = cloud.auth.onAuthStateChange((event, session) => {
      queueMicrotask(() => connectSession(session).catch(() => {}));
    });
    stopAuthListener = () => data.subscription.unsubscribe();
  }
  if (!pollTimer)
    pollTimer = setInterval(() => {
      if (document.visibilityState === "visible") refreshCloud();
    }, 60000);
  if (!inbox.timer)
    inbox.timer = setInterval(() => {
      if (document.visibilityState === "visible") refreshNotifications();
    }, 15000);
}
async function refreshCloud(force = false) {
  if (
    !runtime.profile ||
    runtime.busy ||
    (!force && document.querySelector(".modal"))
  )
    return;
  const generation = runtime.generation;
  try {
    const snapshot = await readSnapshot();
    if (generation !== runtime.generation || runtime.busy) return;
    applySnapshot(snapshot);
    if (!document.querySelector(".modal")) render();
    await refreshNotifications();
    if (force) toast("Kas sudah diperbarui dari server.");
  } catch (error) {
    if (force) toast(authMessage(error));
  }
}
async function logoutAccount() {
  dismissReminderAlarm();
  try {
    await disablePush(cloud);
  } catch {}
  const { error } = await cloud.auth.signOut();
  if (error) {
    toast(authMessage(error));
    return;
  }
  await connectSession(null);
}
function syncNote() {
  return `<div class="demo-note cloud-note"><span>${icon("shield")} Kas bersama · ${canEdit() ? "Fakhri dapat mengelola catatan" : "Akunmu hanya dapat melihat"}${runtime.updatedAt ? ` · Diperbarui ${new Date(runtime.updatedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}` : ""}</span><button id="refresh-cloud">Muat ulang</button>${canEdit() ? '<button id="open-import">Impor Excel</button>' : ""}</div>`;
}
function personalCard() {
  if (canEdit()) return "";
  const due = memberDues(state, runtime.profile);
  if (!due)
    return '<div class="personal-dues"><strong>Belum ada jadwal iuran aktif.</strong><p>Hubungi bendahara jika jadwal perlu diperbarui.</p></div>';
  return `<div class="personal-dues ${due.remaining ? "unpaid" : "paid"}"><div><span>IURANMU · MINGGU ${due.period.week}</span><strong>${due.remaining ? `Belum lunas · sisa ${rupiah(due.remaining)}` : "Sudah lunas, terima kasih!"}</strong><p>${due.remaining ? "Pembayaran dicatat oleh Fakhri. Pengingatnya tersedia di menu Notifikasi." : "Pembayaranmu sudah tercatat oleh bendahara."}</p></div><button class="btn" id="personal-notify">Lihat notifikasi</button></div>`;
}
document.addEventListener("click", (e) => {
  if (e.target.closest("#personal-notify")) openNotifications();
});
document.addEventListener(
  "pointerdown",
  () => {
    if (runtime.profile) unlockReminderSound(runtime.profile);
  },
  { passive: true },
);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshCloud();
});
navigator.serviceWorker?.addEventListener("message", (event) => {
  if (
    event.data?.type === "FLEXKAS_REMINDER" &&
    event.data.userId === runtime.profile?.user_id
  ) {
    refreshCloud();
  }
});
function passwordModal() {
  openModal(
    "Ganti password",
    "Gunakan password yang hanya diketahui olehmu.",
    `<form id="password-form"><label class="field">Password sekarang<input name="current" type="password" required autocomplete="current-password"></label><label class="field">Password baru<input name="password" type="password" required minlength="12" autocomplete="new-password"></label><label class="field">Ulangi password baru<input name="confirmation" type="password" required minlength="12" autocomplete="new-password"></label><p id="password-error" role="alert"></p><div class="modal-actions"><button type="button" class="btn" id="cancel-modal">Batal</button><button type="submit" class="btn primary">Simpan password</button></div></form>`,
  );
  $("#password-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target),
      button = e.target.querySelector("[type=submit]");
    button.disabled = true;
    try {
      await changePassword(
        runtime.session.user.email,
        String(f.get("current")),
        String(f.get("password")),
        String(f.get("confirmation")),
      );
      closeModal();
      toast("Password berhasil diganti.");
    } catch (error) {
      $("#password-error").className = "error";
      $("#password-error").textContent = authMessage(error);
      button.disabled = false;
    }
  };
}
function localImportModal() {
  if (!ensureAdmin()) return;
  const data = localArchive;
  openModal(
    "Muat kas dari perangkat",
    "Tinjau sebelum mengganti data kas bersama.",
    `<p class="confirm-text">Terdapat ${data.transactions.length} transaksi dengan saldo ${rupiah(cashBalance(data))} di perangkat ini. Memuatnya akan mengganti seluruh kas bersama yang dilihat tim. Ekspor kas bersama dahulu jika perlu.</p><div class="modal-actions"><button class="btn" id="cancel-modal">Batal</button><button class="btn primary" id="upload-local">Gunakan data ini</button></div>`,
  );
  $("#upload-local").onclick = async () => {
    if (await save(data)) {
      closeModal();
      render();
      toast("Data perangkat berhasil dimuat ke kas bersama.");
    }
  };
}

function bulkDuesModal(memberId = "") {
  if (!ensureAdmin()) return;
  openDuesPayment({
    getState: () => state,
    memberId,
    periodId: duesWeek,
    today,
    esc,
    rupiah,
    dateName,
    openModal,
    closeModal,
    save,
    onSaved: (payment) => {
      render();
      toast(
        `${payment.plan.payable.length} minggu dilunasi · total ${rupiah(payment.plan.total)}.`,
      );
    },
  });
}

function memberReminderActions(member, full) {
  if (!canEdit() || member.name.trim().toLowerCase() === "fakhri") return "";
  const key = member.name.trim().toLowerCase(),
    future = currentWeek()?.start > today;
  return `<div class="member-reminder-actions">${!full ? `<button class="btn reminder-primary" data-remind-member="${esc(key)}" aria-label="Ingatkan ${esc(member.name)}" ${future ? "disabled" : ""}>${icon("bell")} Ingatkan</button>` : ""}<button class="btn reminder-test" data-test-member="${esc(key)}" aria-label="Tes pengingat untuk ${esc(member.name)}">${icon("sound")} Tes pengingat</button><small>${full ? "Sudah lunas · tes tetap tersedia" : future ? "Pengingat biasa tersedia setelah jatuh tempo" : "Pesan biasa hanya untuk iuran belum lunas"}</small></div>`;
}
function bindReminderControls() {
  async function send(button, memberKey, isTest) {
    if (!ensureAdmin()) return;
    const original = button.innerHTML;
    button.disabled = true;
    button.textContent = "Mengirim…";
    try {
      const result = isTest
        ? await testPush(memberKey)
        : await sendReminders(memberKey, duesWeek);
      if (!isTest && !result.notified) {
        toast(
          result.eligible
            ? "Pengingat periode ini sudah dikirim hari ini."
            : "Tidak ada penerima yang belum lunas pada minggu ini.",
        );
        return;
      }
      const devices = isTest ? result.sent : result.devices;
      toast(
        devices
          ? `Tersimpan di Notifikasi dan dikirim ke ${devices} perangkat HP.`
          : result.failed
            ? "Pesan tersedia di Notifikasi. Pengiriman ke HP belum berhasil."
            : "Pesan tersedia di Notifikasi. HP penerima belum terdaftar.",
      );
    } catch (error) {
      toast(error.message);
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.innerHTML = original;
      }
    }
  }
  document
    .querySelectorAll("[data-remind-member]")
    .forEach(
      (button) =>
        (button.onclick = () =>
          send(button, button.dataset.remindMember, false)),
    );
  document
    .querySelectorAll("[data-test-member]")
    .forEach(
      (button) =>
        (button.onclick = () => send(button, button.dataset.testMember, true)),
    );
  $("#remind-unpaid")?.addEventListener("click", (event) =>
    send(event.currentTarget, null, false),
  );
}
function currentNotifications() {
  return runtime.profile
    ? visibleNotifications(inbox.rows, state, runtime.profile)
    : [];
}
function unreadNotifications() {
  return currentNotifications().filter((row) => !inbox.prefs?.isRead(row.id))
    .length;
}
function updateNotificationBadge() {
  const count = unreadNotifications();
  document.querySelectorAll("[data-inbox-badge]").forEach((badge) => {
    badge.textContent = count;
    badge.hidden = !count;
  });
}
function notifications() {
  return notificationView({
    heading,
    esc,
    icon,
    rows: currentNotifications(),
    isRead: (id) => inbox.prefs?.isRead(id),
    pushEnabled: pushState(runtime.profile),
    isAdmin: canEdit(),
    error: inbox.error,
    loading: inbox.loading,
  });
}
function openNotifications() {
  page = "notifications";
  render();
  window.scrollTo(0, 0);
  refreshNotifications(true);
}
async function refreshNotifications(force = false) {
  if (!runtime.profile || inbox.loading) return;
  const generation = runtime.generation,
    userId = runtime.profile.user_id;
  inbox.loading = true;
  if (force && page === "notifications" && !document.querySelector(".modal"))
    render();
  try {
    const result = await apiRequest("/api/notifications", "GET");
    if (
      generation !== runtime.generation ||
      userId !== runtime.profile?.user_id
    )
      return;
    if (!Array.isArray(result.notifications))
      throw new Error("Kotak notifikasi belum tersedia.");
    const rows = visibleNotifications(
        result.notifications,
        state,
        runtime.profile,
      ),
      changed =
        JSON.stringify(rows) !== JSON.stringify(inbox.rows) || !!inbox.error;
    inbox.rows = rows;
    inbox.error = "";
    inbox.loading = false;
    const newRows = inbox.prefs.newUnread(rows);
    reconcileReminderAlarm(rows, runtime.profile);
    const now = Date.parse(result.serverTime) || Date.now(),
      transactionRows = newRows.filter((row) =>
        ["income", "expense"].includes(row.kind),
      ),
      fresh = recentAlarmRows(
        newRows.filter((row) => !["income", "expense"].includes(row.kind)),
        now,
      ),
      oldIds = newRows
        .filter((row) => !fresh.includes(row))
        .map((row) => row.id);
    if (recentAlarmRows(transactionRows, now).length)
      toast(
        "Ada catatan pemasukan atau pengeluaran baru. Buka Notifikasi untuk melihatnya.",
      );
    inbox.prefs.markAnnounced(oldIds);
    if (
      fresh.length &&
      showReminderAlarm(
        fresh,
        runtime.profile,
        () => {
          closeModal();
          openNotifications();
        },
        { now },
      )
    )
      inbox.prefs.markAnnounced(fresh.map((row) => row.id));
    if (
      (changed || force) &&
      page === "notifications" &&
      !document.querySelector(".modal")
    )
      render();
    else updateNotificationBadge();
  } catch (error) {
    if (
      generation !== runtime.generation ||
      userId !== runtime.profile?.user_id
    )
      return;
    inbox.loading = false;
    inbox.error = error.message;
    if (page === "notifications" && !document.querySelector(".modal")) render();
  }
}
function bindNotificationControls() {
  $("#refresh-notifications")?.addEventListener("click", () =>
    refreshNotifications(true),
  );
  $("#read-all-notifications")?.addEventListener("click", () => {
    inbox.prefs?.markRead(currentNotifications().map((row) => row.id));
    render();
  });
  document.querySelectorAll("[data-read-notification]").forEach(
    (button) =>
      (button.onclick = () => {
        inbox.prefs?.markRead([button.dataset.readNotification]);
        render();
      }),
  );
  $("#admin-notifications-dues")?.addEventListener("click", () => {
    page = "dues";
    render();
    window.scrollTo(0, 0);
  });
  $("#allow-device-notifications")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await enablePush(cloud, runtime.profile);
      toast("Perangkat ini siap menerima notifikasi dari Fakhri.");
      render();
    } catch (error) {
      toast(error.message);
      button.disabled = false;
    }
  });
}
function clearPaidAlerts() {
  reconcileReminderAlarm(currentNotifications(), runtime.profile);
  if (!runtime.profile || !navigator.serviceWorker?.controller) return;
  const periodIds = (state.duesPeriods || [])
    .filter(
      (period) =>
        duesForPeriod(state, runtime.profile, period.id)?.remaining === 0,
    )
    .map((period) => period.id);
  if (periodIds.length)
    navigator.serviceWorker.controller.postMessage({
      type: "FLEXKAS_CLEAR_PAID",
      userId: runtime.profile.user_id,
      periodIds,
    });
}
