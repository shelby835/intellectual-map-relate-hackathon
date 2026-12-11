import pg from 'pg';

export class PgSyncSource {
  constructor(client) { this.client = client; }
  static connect(url) {
    if (!url) throw new Error('GRAPH_DATABASE_URL is required for sync mode.');
    const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000, query_timeout: 15000, statement_timeout: 10000 });
    pool.on('error', () => { /* poll reports source_unavailable without leaking credentials */ });
    return new PgSyncSource(pool);
  }
  async call(sql, params) { return (await this.client.query(sql, params)).rows[0].result; }
  claim(owner) { return this.call('select public.graph_projection_claim($1::uuid,60) as result', [owner]); }
  capture(owner, lease, metadata) {
    return this.call('select public.graph_projection_capture($1::uuid,$2::uuid,$3::bigint,$4::uuid) as result', [owner, lease.token, metadata?.syncRevision ?? '-1', metadata?.sourceEpoch ?? null]);
  }
  ack(owner, lease, batch) { return this.call('select public.graph_projection_ack($1::uuid,$2::uuid,$3::uuid,$4::bigint) as result', [owner, lease.token, batch.epoch, batch.targetRevision]); }
  fail(owner, lease, code, busy = false) { return this.call('select public.graph_projection_fail($1::uuid,$2::uuid,$3::text,$4::boolean) as result', [owner, lease.token, code, busy]); }
  async close() { if (this.client.end) await this.client.end(); }
}
