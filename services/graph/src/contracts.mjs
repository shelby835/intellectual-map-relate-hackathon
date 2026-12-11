const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class GraphError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const fail = (message) => { throw new GraphError('invalid_input', message); };
export const isUuid = (value) => typeof value === 'string' && UUID.test(value);
function text(value, max, optional = false) {
  if (optional && (value === null || value === undefined)) return null;
  if (typeof value !== 'string' || (!optional && !value.trim()) || value.length > max) fail('Invalid text field.');
  return value;
}
export function parseRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Expected an object.');
  const allowed = ['operation', 'startId', 'endId', 'direction', 'maxHops', 'relationTypes'];
  if (Object.keys(input).some((key) => !allowed.includes(key))) fail('Unknown field.');
  const { operation = 'path', startId, endId, direction = 'out', maxHops = 5, relationTypes = [] } = input;
  if (!['neighbors', 'reachable', 'path'].includes(operation) || !isUuid(startId)) fail('Invalid operation or start ID.');
  if (operation === 'path' && !isUuid(endId)) fail('End ID is required.');
  if (!['out', 'in', 'both'].includes(direction) || !Number.isInteger(maxHops) || maxHops < 1 || maxHops > 5) fail('Invalid traversal bounds.');
  if (!Array.isArray(relationTypes) || relationTypes.length > 12 || relationTypes.some((s) => typeof s !== 'string' || s.length < 1 || s.length > 120)) fail('Invalid relation filter.');
  return { operation, startId, ...(operation === 'path' ? { endId } : {}), direction, maxHops: operation === 'neighbors' ? 1 : maxHops, relationTypes: [...new Set(relationTypes)] };
}
export function parseSnapshot(input) {
  if (!input || input.version !== 1 || !isUuid(input.userId)) fail('Invalid snapshot version or owner.');
  if (typeof input.asOf !== 'string' || !Number.isFinite(Date.parse(input.asOf))) fail('Invalid snapshot timestamp.');
  if (!Array.isArray(input.nodes) || !Array.isArray(input.edges) || input.nodes.length > 100000 || input.edges.length > 500000) fail('Invalid snapshot size.');
  const ids = new Set();
  const nodes = input.nodes.map((node) => {
    if (!isUuid(node.id) || node.user_id !== input.userId || node.status !== 'approved' || ids.has(node.id)) fail('Invalid, duplicate or foreign node.');
    ids.add(node.id);
    return { id: node.id, user_id: node.user_id, name: text(node.name, 500), description: text(node.description, 10000, true), major_name: text(node.major_name, 500, true), minor_name: text(node.minor_name, 500, true) };
  });
  const edgeIds = new Set();
  const edges = input.edges.map((edge) => {
    if (!isUuid(edge.id) || edge.user_id !== input.userId || edge.status !== 'approved' || edgeIds.has(edge.id) || !ids.has(edge.from_node_id) || !ids.has(edge.to_node_id) || edge.from_node_id === edge.to_node_id) fail('Invalid, duplicate or foreign edge.');
    edgeIds.add(edge.id);
    return { id: edge.id, user_id: edge.user_id, from_node_id: edge.from_node_id, to_node_id: edge.to_node_id, relation_type: text(edge.relation_type, 120), evidence: text(edge.evidence, 20000, true) };
  });
  nodes.sort((a, b) => a.id.localeCompare(b.id)); edges.sort((a, b) => a.id.localeCompare(b.id));
  return { version: 1, userId: input.userId, asOf: new Date(input.asOf).toISOString(), nodes, edges };
}
