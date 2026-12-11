import { openStore } from './store.mjs';
import { explore } from './explore.mjs';
import { parseRequest } from './contracts.mjs';

process.once('message', ({ storePath, owner, request }) => {
  try {
    const { connection, metadata } = openStore(storePath, owner);
    const result = request ? explore(connection, metadata, owner, parseRequest(request)) : metadata;
    process.send({ result }, () => process.exit(0));
  } catch (error) {
    process.send({ error: { code: error.code ?? 'engine_error', status: error.status ?? 503 } }, () => process.exit(1));
  }
});
