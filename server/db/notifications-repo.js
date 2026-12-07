export function createNotificationRepo(pool) {
  return {
    async walletState() {
      const result = await pool.query(
        "select state from public.flex_wallet where singleton",
      );
      if (!result.rows.length) throw new Error("Kas tim belum tersedia.");
      return result.rows[0].state;
    },

    async profiles() {
      const result = await pool.query(
        `select u.id as user_id, m.member_key
           from public.app_users u
           join public.flex_members m using (member_key)
          where u.status in ('active', 'password_reset_required')
          order by m.member_key`,
      );
      return result.rows;
    },

    async userByMemberKey(memberKey) {
      const result = await pool.query(
        `select u.id as user_id, m.member_key
           from public.app_users u
           join public.flex_members m using (member_key)
          where m.member_key = $1`,
        [memberKey],
      );
      return result.rows[0] || null;
    },

    async remindersFor(userId, limit = 100) {
      const result = await pool.query(
        `select user_id, period_id, day_jakarta, status, updated_at
           from public.flex_reminder_deliveries
          where user_id = $1 and status = 'sent'
          order by updated_at desc
          limit $2`,
        [userId, limit],
      );
      return result.rows;
    },

    async testLimitFor(userId) {
      const result = await pool.query(
        `select user_id, last_test_at
           from public.flex_push_test_limits
          where user_id = $1`,
        [userId],
      );
      return result.rows[0] || null;
    },

    async transactionEvents({ since = null, limit = 100 } = {}) {
      const result = since
        ? await pool.query(
            `select id, kind, transaction_ids, created_at
               from public.flex_transaction_events
              where created_at >= $1
              order by created_at asc
              limit $2`,
            [since, limit],
          )
        : await pool.query(
            `select id, kind, transaction_ids, created_at
               from public.flex_transaction_events
              order by created_at desc
              limit $1`,
            [limit],
          );
      return result.rows;
    },

    async pushSubscriptions(userId) {
      const result = await pool.query(
        `select id, endpoint, p256dh, auth
           from public.flex_push_subscriptions
          where user_id = $1
          order by created_at desc`,
        [userId],
      );
      return result.rows;
    },

    async deletePushSubscription(id) {
      await pool.query(
        "delete from public.flex_push_subscriptions where id = $1",
        [id],
      );
    },

    async claimReminder(userId, periodId, day) {
      const result = await pool.query(
        "select public.flex_claim_reminder($1, $2, $3::date) as claimed",
        [userId, periodId, day],
      );
      return Boolean(result.rows[0]?.claimed);
    },

    async markReminderSent(userId, periodId, day) {
      await pool.query(
        `update public.flex_reminder_deliveries
            set status = 'sent', updated_at = now()
          where user_id = $1 and period_id = $2 and day_jakarta = $3::date`,
        [userId, periodId, day],
      );
    },

    async claimPushTest(userId) {
      const result = await pool.query(
        "select public.flex_claim_push_test($1) as claimed",
        [userId],
      );
      return Boolean(result.rows[0]?.claimed);
    },

    async claimTransactionNotice(eventId, userId) {
      const result = await pool.query(
        "select public.flex_claim_transaction_notice($1, $2) as claimed",
        [eventId, userId],
      );
      return Boolean(result.rows[0]?.claimed);
    },

    async updateTransactionDelivery(eventId, userId, status) {
      await pool.query(
        `update public.flex_transaction_deliveries
            set status = $3, updated_at = now()
          where event_id = $1 and user_id = $2`,
        [eventId, userId, status],
      );
    },

    async upsertPushSubscription(userId, { endpoint, p256dh, auth }) {
      const result = await pool.query(
        `insert into public.flex_push_subscriptions(user_id, endpoint, p256dh, auth)
         values ($1, $2, $3, $4)
         on conflict (endpoint) do update
           set user_id = excluded.user_id,
               p256dh = excluded.p256dh,
               auth = excluded.auth,
               updated_at = now()
         returning id`,
        [userId, endpoint, p256dh, auth],
      );
      return result.rows[0].id;
    },

    async deletePushSubscriptionByEndpoint(userId, endpoint) {
      await pool.query(
        `delete from public.flex_push_subscriptions
          where user_id = $1 and endpoint = $2`,
        [userId, endpoint],
      );
    },
  };
}