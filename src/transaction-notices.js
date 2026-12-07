export function transactionNotices(events, state, profile) {
  const transactions = new Map(
    (state?.transactions || []).map((tx) => [tx.id, tx]),
  );
  return events.flatMap((event) => {
    const rows = event.transaction_ids
      .map((id) => transactions.get(id))
      .filter((tx) => tx && tx.type === event.kind);
    if (!rows.length) return [];
    const label = event.kind === "income" ? "Pemasukan" : "Pengeluaran",
      amount = rows.reduce((sum, tx) => sum + Number(tx.amount), 0);
    const date = (value) =>
      new Date(value + "T12:00:00+07:00").toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    const detail =
      rows.length === 1
        ? `${rows[0].title} · Rp${amount.toLocaleString("id-ID")} · ${date(rows[0].date)}`
        : `${rows.length} catatan ${label.toLowerCase()} dengan total Rp${amount.toLocaleString("id-ID")}. Buka buku kas untuk melihat rinciannya.`;
    return [
      {
        id: "transaction:" + event.id,
        eventId: event.id,
        kind: event.kind,
        userId: profile.user_id,
        title: label + " kas dicatat",
        body: detail,
        createdAt: event.created_at,
      },
    ];
  });
}
