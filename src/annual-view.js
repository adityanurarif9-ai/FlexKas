import { annualReportData } from "./annual-report.js";

export function annualReportView(
  state,
  year,
  { esc, rupiah, heading, icon, table, sorted, monthName, modeControl },
) {
  const report = annualReportData(state, year);
  const years = [
    ...new Set([
      String(new Date().getFullYear()),
      String(year),
      ...state.transactions.map((t) => t.date.slice(0, 4)),
      ...(state.duesPeriods || []).map((p) => String(p.year)),
    ]),
  ]
    .sort()
    .reverse();
  const picker = `<select id="report-year" class="month-picker" aria-label="Tahun rekap">${years.map((y) => `<option value="${esc(y)}" ${y === String(year) ? "selected" : ""}>${esc(y)}</option>`).join("")}</select>`;
  const peak = Math.max(
    1,
    ...report.months.flatMap((m) => [m.income, m.expense]),
  );
  return (
    heading(
      "Rekap tahunan",
      `Perjalanan kas Flexbox selama ${esc(year)}, lengkap per bulan.`,
      `${modeControl}${picker}<button class="btn" id="print">${icon("print")} Cetak</button><button class="btn primary" id="export-annual">${icon("download")} Ekspor rekap CSV</button>`,
    ) +
    `
    <div class="stat-grid annual-metrics">
      <div class="card"><p>Saldo awal tahun</p><strong>${report.opening < 0 ? "−" : ""}${rupiah(report.opening)}</strong></div>
      <div class="card"><p>Pemasukan setahun</p><strong style="color:var(--green)">${rupiah(report.income)}</strong></div>
      <div class="card"><p>Pengeluaran setahun</p><strong style="color:var(--red)">${rupiah(report.expense)}</strong></div>
      <div class="card"><p>Saldo akhir tahun</p><strong>${report.closing < 0 ? "−" : ""}${rupiah(report.closing)}</strong><small>Selisih ${report.net < 0 ? "−" : "+"}${rupiah(report.net)}</small></div>
    </div>
    <section class="card annual-section"><div class="section-head"><div><h2>Arus kas · ${esc(year)}</h2><p>Pemasukan dan pengeluaran Januari–Desember</p></div><div class="chart-legend"><span><i></i>Masuk</span><span><i class="out"></i>Keluar</span></div></div>
      <div class="annual-chart-scroll"><div class="annual-chart">${report.months.map((m) => `<div class="annual-bar-group" role="img" aria-label="${esc(monthName(m.month))}: pemasukan ${rupiah(m.income)}, pengeluaran ${rupiah(m.expense)}"><div class="annual-bar-pair"><i style="height:${(m.income / peak) * 100}%" title="Masuk ${rupiah(m.income)}"></i><i class="out" style="height:${(m.expense / peak) * 100}%" title="Keluar ${rupiah(m.expense)}"></i></div><span>${new Date(m.month + "-02T12:00:00").toLocaleDateString("id-ID", { month: "short" })}</span></div>`).join("")}</div></div>
      <p class="annual-hint">${icon("info")} Arus kas mengikuti tanggal pembayaran asli, termasuk pembayaran iuran di muka.</p>
    </section>
    <section class="card annual-section"><div class="section-head"><div><h2>Ringkasan per bulan</h2><p>${report.transactions.length} catatan dalam tahun ini · geser tabel pada HP</p></div></div><div class="table-wrap"><table class="annual-ledger"><thead><tr><th>BULAN</th><th>SALDO AWAL</th><th>MASUK</th><th>KELUAR</th><th>SALDO AKHIR</th></tr></thead><tbody>${report.months.map((m) => `<tr><td><strong>${esc(monthName(m.month))}</strong><small>${m.count} catatan</small></td><td>${m.opening < 0 ? "−" : ""}${rupiah(m.opening)}</td><td class="annual-income">${rupiah(m.income)}</td><td class="annual-expense">${rupiah(m.expense)}</td><td><strong>${m.closing < 0 ? "−" : ""}${rupiah(m.closing)}</strong></td></tr>`).join("")}</tbody><tfoot><tr><th>TOTAL ${esc(year)}</th><th>${report.opening < 0 ? "−" : ""}${rupiah(report.opening)}</th><th>${rupiah(report.income)}</th><th>${rupiah(report.expense)}</th><th>${report.closing < 0 ? "−" : ""}${rupiah(report.closing)}</th></tr></tfoot></table></div></section>
    <section class="card annual-section"><div class="section-head"><div><h2>Rekap iuran per orang</h2><p>Berdasarkan alokasi minggu pada jadwal tahun ${esc(year)}</p></div></div><div class="table-wrap"><table class="annual-ledger"><thead><tr><th>NAMA</th><th>MINGGU LUNAS</th><th>TARGET TERJADWAL</th><th>TERBAYAR</th><th>SISA TARGET</th><th>LEBIH BAYAR</th></tr></thead><tbody>${report.members.map((row) => `<tr><td><strong>${esc(row.member.name)}</strong><small>${esc(row.member.role)}</small></td><td>${row.paidWeeks} / ${row.weeks}</td><td>${rupiah(row.target)}</td><td class="annual-income">${rupiah(row.paid)}</td><td>${rupiah(row.remaining)}</td><td>${rupiah(row.extra)}</td></tr>`).join("")}</tbody></table></div><p class="annual-hint">Sisa target mencakup minggu mendatang, bukan seluruhnya tunggakan. Pembayaran di muka dihitung pada minggu tujuannya. Lebih bayar tetap pada minggu asal.</p></section>
    <section class="card transactions-card"><div class="section-head"><div><h2>Transaksi setahun</h2><p>Tanggal 1 Januari–31 Desember ${esc(year)}</p></div><button class="text-btn" id="export-report">${icon("download")} Transaksi CSV</button></div>${table(sorted(report.transactions))}</section>`
  );
}
export function annualReportCsv(report) {
  const rows = [
    ["REKAP TAHUNAN FLEXKAS", report.year],
    ["Saldo awal tahun", report.opening],
    ["Pemasukan", report.income],
    ["Pengeluaran", report.expense],
    ["Selisih", report.net],
    ["Saldo akhir tahun", report.closing],
    [],
    [
      "Bulan",
      "Saldo awal",
      "Pemasukan",
      "Pengeluaran",
      "Selisih",
      "Saldo akhir",
      "Jumlah catatan",
    ],
    ...report.months.map((m) => [
      m.month,
      m.opening,
      m.income,
      m.expense,
      m.net,
      m.closing,
      m.count,
    ]),
    [],
    ["IURAN BERDASARKAN ALOKASI MINGGU"],
    [
      "Nama",
      "Jabatan",
      "Minggu lunas",
      "Jumlah minggu",
      "Target terjadwal",
      "Terbayar",
      "Sisa target termasuk minggu mendatang",
      "Lebih bayar",
    ],
    ...report.members.map((m) => [
      m.member.name,
      m.member.role,
      m.paidWeeks,
      m.weeks,
      m.target,
      m.paid,
      m.remaining,
      m.extra,
    ]),
  ];
  const cell = (value) => {
    let text = String(value ?? "");
    if (typeof value !== "number" && /^[=+@\-\t\r]/.test(text))
      text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(";")).join("\r\n");
}
