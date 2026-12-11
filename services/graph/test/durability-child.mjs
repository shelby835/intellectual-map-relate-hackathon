import { Database } from '@relate/relate';
const [, , mode, store] = process.argv;
const connection = Database.open(store, { readOnly: mode === 'read' }).connect();
if (mode === 'read') {
  console.log(JSON.stringify(connection.query('MATCH (n:DurabilityProof) RETURN count(n) AS count').rows[0]));
  process.exit(0);
} else {
  connection.query('CREATE (:DurabilityProof {message: $message})', { message: 'acknowledged before termination' });
  process.send({ acknowledged: true });
  setInterval(() => {}, 1000);
}
