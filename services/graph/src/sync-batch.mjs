import { parseSnapshot, isUuid, GraphError } from './contracts.mjs';

const revision = (value, initial = false) => {
  if (initial && value === '-1') return value;
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(value) || BigInt(value) > 9223372036854775807n) throw new GraphError('invalid_batch', 'Invalid revision.');
  return value;
};
export function parseSyncBatch(input, owner) {
  if (!input || input.userId !== owner || !isUuid(owner) || !isUuid(input.epoch) || (input.fromEpoch !== null && !isUuid(input.fromEpoch))) throw new GraphError('invalid_batch', 'Invalid batch owner or epoch.');
  if (typeof input.full !== 'boolean' || typeof input.ownerDeleted !== 'boolean') throw new GraphError('invalid_batch', 'Invalid batch flags.');
  const fromRevision = revision(input.fromRevision, true), targetRevision = revision(input.targetRevision);
  if (input.epoch === input.fromEpoch && BigInt(targetRevision) < BigInt(fromRevision)) throw new GraphError('invalid_batch', 'Revision regressed.');
  const ids = (values, max) => {
    if (!Array.isArray(values) || values.length > max || values.some((id) => !isUuid(id))) throw new GraphError('invalid_batch', 'Invalid changed IDs.');
    return [...new Set(values)];
  };
  const affectedNodeIds = ids(input.affectedNodeIds, 100000), affectedEdgeIds = ids(input.affectedEdgeIds, 500000);
  const snapshot = parseSnapshot({ version: 1, userId: owner, asOf: input.asOf, nodes: input.nodes, edges: input.edges });
  if (input.ownerDeleted && (!input.full || snapshot.nodes.length || snapshot.edges.length)) throw new GraphError('invalid_batch', 'Deleted owner must have an empty full projection.');
  return { ...snapshot, epoch: input.epoch, fromEpoch: input.fromEpoch, fromRevision, targetRevision, full: input.full, ownerDeleted: input.ownerDeleted, affectedNodeIds, affectedEdgeIds };
}
