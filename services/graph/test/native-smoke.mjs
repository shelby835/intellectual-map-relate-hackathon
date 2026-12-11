import { runWorker } from '../src/runner.mjs';
const result = await runWorker('../../data/demo.rl', '00000000-0000-4000-8000-000000000001', {
  operation: 'path', startId: '10000000-0000-4000-8000-000000000001', endId: '10000000-0000-4000-8000-000000000005', maxHops: 5, direction: 'out',
});
if (result.distance !== 3) throw new Error('Unexpected demo path.');
console.log(JSON.stringify({ backend: result.backend, generation: result.generation, distance: result.distance, names: result.nodes.map((n) => n.name) }));
