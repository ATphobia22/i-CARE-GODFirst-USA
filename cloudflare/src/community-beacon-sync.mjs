export async function flushCommunityBeaconOutbox(env = {}, fetcher = fetch, now = new Date()) {
  const db = env.GRANTS_DB;
  const base = String(env.NATIONAL_PROVIDER_API_URL || "").trim();
  const token = env.COMMUNITY_BEACON_SYNC_TOKEN;
  if (!db || typeof db.prepare !== "function" || !base || typeof token !== "string" || token.length < 32) {
    return { status: "NOT_CONFIGURED", delivered: 0, pending: null };
  }
  let endpoint;
  try {
    endpoint = new URL("/v1/internal/community/beacons", base);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) throw new Error("HTTPS endpoint required");
  } catch {
    return { status: "INVALID_CONFIGURATION", delivered: 0, pending: null };
  }
  const rows = await db.prepare(
    "SELECT id,workflow_item_id,payload_json,attempts FROM community_beacon_sync_outbox WHERE status='PENDING' AND next_attempt_at<=? ORDER BY created_at LIMIT 10"
  ).bind(now.toISOString()).all();
  let delivered = 0;
  for (const row of rows.results || []) {
    let payload;
    try { payload = JSON.parse(row.payload_json); } catch {
      await db.prepare("UPDATE community_beacon_sync_outbox SET status='FAILED',last_error='Invalid outbox JSON' WHERE id=?").bind(row.id).run();
      continue;
    }
    try {
      const response = await fetcher(endpoint.href, {
        method: "POST",
        headers: { "content-type": "application/json", "x-community-beacon-sync-token": token },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        await db.prepare("UPDATE community_beacon_sync_outbox SET status='SENT',delivered_at=?,last_error=NULL WHERE id=? AND status='PENDING'")
          .bind(now.toISOString(), row.id).run();
        delivered += 1;
      } else if (response.status === 410 || response.status === 422) {
        await db.prepare("UPDATE community_beacon_sync_outbox SET status='EXPIRED',attempts=attempts+1,last_error=? WHERE id=? AND status='PENDING'")
          .bind("National provider API rejected expired or invalid publication (" + response.status + ")", row.id).run();
      } else {
        const attempts = Number(row.attempts || 0) + 1;
        const delayMinutes = Math.min(1440, 2 ** Math.min(attempts, 10));
        await db.prepare("UPDATE community_beacon_sync_outbox SET attempts=?,next_attempt_at=?,last_error=? WHERE id=? AND status='PENDING'")
          .bind(attempts, new Date(now.getTime() + delayMinutes * 60000).toISOString(),
            "National provider API returned HTTP " + response.status, row.id).run();
      }
    } catch (error) {
      const attempts = Number(row.attempts || 0) + 1;
      const delayMinutes = Math.min(1440, 2 ** Math.min(attempts, 10));
      await db.prepare("UPDATE community_beacon_sync_outbox SET attempts=?,next_attempt_at=?,last_error=? WHERE id=? AND status='PENDING'")
        .bind(attempts, new Date(now.getTime() + delayMinutes * 60000).toISOString(),
          "National provider API request failed: " + (error?.name || "Error"), row.id).run();
    }
  }
  const pending = await db.prepare("SELECT count(*) AS count FROM community_beacon_sync_outbox WHERE status='PENDING'").first();
  return { status: "OBSERVED", delivered, pending: Number(pending?.count || 0) };
}
