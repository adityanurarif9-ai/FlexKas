export function notificationView({
  heading,
  esc,
  icon,
  rows,
  isRead,
  pushEnabled,
  isAdmin,
  error,
  loading,
}) {
  const unread = rows.filter((row) => !isRead(row.id)).length;
  return (
    heading(
      "Notifikasi",
      "Pemasukan, pengeluaran, dan pengingat iuran tim dalam satu tempat.",
      `<button class="btn" id="refresh-notifications">${icon("refresh")} Muat ulang</button>${unread ? '<button class="btn" id="read-all-notifications">Tandai semua dibaca</button>' : ""}`,
    ) +
    `
    <section class="card notification-device"><div class="notification-device-icon">${icon("bell")}</div><div><h2>${pushEnabled ? "Notifikasi HP sudah diizinkan" : "Terima notifikasi di HP"}</h2><p>${pushEnabled ? "Pesan tetap tersedia di sini. Suara saat aplikasi tertutup mengikuti pengaturan HP." : "Izinkan perangkat ini satu kali agar catatan kas baru dan pengingat dapat tampil saat aplikasi tertutup. Jadwal dan pengiriman diatur Fakhri."}</p></div>${!pushEnabled ? '<button class="btn primary" id="allow-device-notifications">Izinkan notifikasi HP</button>' : ""}${isAdmin ? '<button class="btn" id="admin-notifications-dues">Buka Iuran Tim</button>' : ""}</section>
    <p class="notification-guidance">${icon("info")} Pengingat biasa disembunyikan setelah iuran minggu terkait lunas. Pesan berlabel Tes tetap tampil untuk pengecekan. Alarm pengingat baru dapat berbunyi hingga 12 detik setelah ada interaksi. Pesan lama tidak membunyikan alarm ulang.</p>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
    <div class="notification-list">${rows.map((row) => `<article class="card notification-item ${isRead(row.id) ? "" : "unread"}"><div class="notification-item-icon ${row.kind === "test" ? "test" : ""}">${icon(row.kind === "test" ? "sound" : row.kind === "income" ? "down" : row.kind === "expense" ? "up" : "bell")}</div><div class="notification-content"><div class="notification-meta"><span class="badge ${row.kind === "test" ? "notification-test-badge" : ""}">${row.kind === "test" ? "Tes pengingat" : row.kind === "income" ? "Pemasukan" : row.kind === "expense" ? "Pengeluaran" : "Iuran belum lunas"}</span><time datetime="${esc(row.createdAt)}">${esc(new Date(row.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</time></div><h2>${esc(row.title)}</h2><p>${esc(row.body)}</p><div class="notification-item-actions">${["income", "expense"].includes(row.kind) ? '<button class="text-btn" data-page="transactions">Buka buku kas</button>' : ""}${row.kind === "dues" ? '<button class="text-btn" data-page="dues">Lihat status iuran</button>' : ""}${!isRead(row.id) ? `<button class="text-btn" data-read-notification="${esc(row.id)}">Tandai dibaca</button>` : '<span class="notification-read">Sudah dibaca</span>'}</div></div></article>`).join("") || `<section class="card notification-empty">${icon("bell")}<h2>${loading ? "Memuat notifikasi…" : "Belum ada notifikasi"}</h2><p>${loading ? "Mengambil pesan akunmu dari server." : "Pemasukan dan pengeluaran baru, pengingat iuran, serta tes dari Fakhri akan muncul di sini."}</p></section>`}</div>`
  );
}
