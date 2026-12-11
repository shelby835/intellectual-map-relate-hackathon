import { Database } from '@relate/relate';
import { projectionMetadata, applySyncBatch } from './sync-store.mjs';
import { parseRequest, GraphError } from './contracts.mjs';
import { explore } from './explore.mjs';

let database, connection, owner;
// Do not leave a writer holding the store lock if the parent service dies.
process.once('disconnect', () => process.exit(0));
process.on('message', ({ id, action, payload }) => {
  try {
    let result;
    if (action === 'init') {
      if (database) throw new Error('Already initialized.');
      owner = payload.owner; database = Database.open(payload.storePath);
      const c = connection = database.connect();
      const foreign = c.query('MATCH (n) WHERE n.user_id IS NULL OR n.user_id <> $owner RETURN count(n) AS count', { owner }).rows[0].count;
      if (foreign !== 0) throw new GraphError('foreign_store', 'Store contains another owner.', 503);
      c.query('CREATE CONSTRAINT concept_id IF NOT EXISTS FOR (n:Concept) REQUIRE n.id IS UNIQUE');
      result = projectionMetadata(c, owner);
    } else if (!database) throw new Error('Not initialized.');
    // The SDK has no public disconnect; reuse exactly one connection in this
    // serialized process instead of allocating a handle on every poll/query.
    else if (action === 'metadata') result = projectionMetadata(connection, owner);
    else if (action === 'apply') result = applySyncBatch(database, owner, payload, connection);
    else if (action === 'checkpoint') { database.checkpoint(); result = true; }
    else if (action === 'explore') {
      const c = connection; c.setStatementTimeout(1500);
      const metadata = projectionMetadata(c, owner);
      if (!metadata?.sourceEpoch) throw new GraphError('sync_initializing', 'Initial sync has not completed.', 503);
      result = explore(c, metadata, owner, parseRequest(payload));
    } else throw new Error('Unknown operation.');
    process.send({ id, result });
  } catch (error) { process.send({ id, error: { code: error.code ?? 'engine_error', status: error.status ?? 503 } }); }
});
