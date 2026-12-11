const [engine, path] = process.argv.slice(2);
if (engine === 'sqlite') {
  const { DatabaseSync } = await import('node:sqlite');
  const database = new DatabaseSync(path, { readOnly: true });
  console.log(database.prepare('SELECT count(*) AS count FROM nodes').get().count); database.close();
} else {
  const { Database } = await import('../../services/graph/node_modules/@relate/relate/index.js');
  console.log(Database.open(path, { readOnly: true }).connect().query('MATCH (n:Concept) RETURN count(n) AS count').rows[0].count);
}
process.exit(0);
