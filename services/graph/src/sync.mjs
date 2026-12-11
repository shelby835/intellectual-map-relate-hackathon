export class GraphSync {
  constructor(ownerId, source, engine, intervalMs = 1000) {
    this.ownerId = ownerId; this.source = source; this.engine = engine; this.intervalMs = intervalMs;
    this.running = false; this.stopped = false; this.state = { mode: 'c2', status: 'initializing', appliedRevision: null, observedRevision: null, observedAt: null, lastSyncedAt: null };
  }
  async poll() {
    if (this.running || this.stopped) return false;
    this.running = true; let lease;
    try {
      lease = await this.source.claim(this.ownerId);
      if (!lease) { if (!['unavailable','paused'].includes(this.state.status)) this.state.status = 'waiting'; return false; }
      if (lease.paused) { lease = null; this.state.status = 'paused'; return false; }
      const metadata = await this.engine.request('metadata');
      const batch = await this.source.capture(this.ownerId, lease, metadata);
      this.observedEpoch = batch.epoch;
      this.state.observedRevision = batch.targetRevision; this.state.observedAt = new Date().toISOString();
      this.state.status = 'lagging';
      const result = await this.engine.request('apply', batch, 30000);
      this.state.appliedRevision = result.syncRevision;
      if (!await this.source.ack(this.ownerId, lease, batch)) throw Object.assign(new Error('Lease lost.'), { code: 'lease_lost' });
      this.state.status = 'current'; this.state.lastSyncedAt = new Date().toISOString();
      return true;
    } catch (error) {
      const busy = error.code === 'busy'; this.state.status = busy ? 'waiting' : 'unavailable';
      const safeCodes = ['invalid_input','invalid_batch','projection_base_mismatch','bootstrap_required','missing_endpoint','engine_unavailable','timeout','lease_lost'];
      const code = busy ? 'busy' : safeCodes.includes(error.code) ? error.code : error.message === 'source_revision_regressed' ? 'source_revision_regressed' : 'sync_failed';
      if (lease) { try { await this.source.fail(this.ownerId, lease, code, busy); } catch { /* lease expires; no ack or event deletion */ } }
      return false;
    } finally { this.running = false; }
  }
  start() {
    const tick = async () => { await this.poll(); if (!this.stopped) this.timer = setTimeout(tick, this.intervalMs); };
    this.timer = setTimeout(tick, this.intervalMs);
  }
  status(metadata) {
    const state = { ...this.state };
    if (metadata) {
      state.appliedRevision = metadata.syncRevision;
      if (state.status === 'current' && (this.observedEpoch !== metadata.sourceEpoch || state.observedRevision !== metadata.syncRevision)) state.status = 'lagging';
    }
    return state;
  }
  async stop() { this.stopped = true; clearTimeout(this.timer); while (this.running) await new Promise((done) => setTimeout(done, 20)); await this.source.close?.(); }
}
