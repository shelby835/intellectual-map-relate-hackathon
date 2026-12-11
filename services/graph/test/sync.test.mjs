import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createSyncDatabase, seedSyncDatabase } from './sync-fixture.mjs';
import { PgSyncSource } from '../src/sync-source.mjs';
import { SyncOwner } from '../src/sync-owner.mjs';
import { GraphSync } from '../src/sync.mjs';
import { createGraphServer } from '../src/server.mjs';

const fixture = JSON.parse(readFileSync(new URL('../../../examples/relate-demo/knowledge.json',import.meta.url),'utf8'));
const owner = fixture.userId, id = (n) => fixture.nodes[n-1].id;
const newEdge = '20000000-0000-4000-8000-000000000099';
const query = { operation:'path', startId:id(1), endId:id(5), direction:'out', maxHops:5 };

test('C2 actual PostgreSQL SQL and native Relate integration', async (t) => {
  const db = await createSyncDatabase();
  const source = new PgSyncSource(db);
  const store = join(mkdtempSync(join(tmpdir(),'im-c2-integration-')),'graph');
  let engine = new SyncOwner(store,owner);
  const sync = new GraphSync(owner,source,engine);
  t.after(async () => { await sync.stop(); await engine.stop(); await db.close(); });
  await seedSyncDatabase(db,fixture);
  const scalar = async (sql,params=[]) => (await db.query(sql,params)).rows[0].value;
  const unblock = () => db.query('update public.graph_projection_state set next_attempt_at=clock_timestamp() where user_id=$1',[owner]);

  await t.test('triggers roll back with the source transaction and event revisions are contiguous',async () => {
    const before = await scalar('select revision::text as value from public.graph_projection_state where user_id=$1',[owner]);
    await db.exec('begin');
    await db.query('update public.nodes set description=$1 where id=$2',['rolled back',id(1)]);
    await db.exec('rollback');
    assert.equal(await scalar('select revision::text as value from public.graph_projection_state where user_id=$1',[owner]),before);
    assert.equal(await scalar('select count(*)::integer as value from public.graph_projection_outbox where user_id=$1',[owner]),Number(before));
  });

  await t.test('outbox is inaccessible to authenticated callers; leases exclude a second claimant',async () => {
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.graph_projection_outbox'),/permission denied/);
    await assert.rejects(db.query('select public.graph_projection_claim($1::uuid)',[owner]),/permission denied/);
    await db.exec('reset role; set role service_role');
    const lease = await source.claim(owner); assert.ok(lease.token);
    assert.equal(await source.claim(owner),null);
    await assert.rejects(source.capture(owner,{token:null},null),/lease_lost/);
    assert.equal(await source.ack(owner,{token:fixture.nodes[0].id},{epoch:lease.epoch,targetRevision:'0'}),false);
    await source.fail(owner,lease,'busy',true);
    await db.exec('reset role; grant select,update on public.nodes to authenticated; set role authenticated');
    // A normal application write can fire the SECURITY DEFINER trigger even
    // though callers cannot invoke enqueue/worker functions directly.
    await db.query('update public.nodes set description=$1 where id=$2',['ordinary authenticated write',id(1)]);
    await db.exec('reset role');
  });

  await t.test('initial bootstrap copies existing approved data and acknowledges only after native commit',async () => {
    assert.equal(await sync.poll(),true);
    const meta=await engine.request('metadata');
    assert.equal(meta.nodeCount,5); assert.equal(meta.edgeCount,4);
    assert.equal((await engine.request('explore',query)).distance,3);
    assert.equal(await scalar('select count(*)::integer as value from public.graph_projection_outbox where user_id=$1 and processed_at is null',[owner]),0);
    assert.equal(sync.status().status,'current');
    assert.equal(sync.status({...meta,syncRevision:'0'}).status,'lagging');
    assert.equal(sync.status({...meta,sourceEpoch:id(1)}).status,'lagging');
  });

  await t.test('expired leases cannot ack or release the replacement owner lease',async () => {
    const oldLease=await source.claim(owner);
    await db.query("update public.graph_projection_state set lease_until=clock_timestamp()-interval '1 second' where user_id=$1",[owner]);
    const nextLease=await source.claim(owner); assert.notEqual(nextLease.token,oldLease.token);
    const metadata=await engine.request('metadata'), batch=await source.capture(owner,nextLease,metadata);
    assert.equal(await source.ack(owner,oldLease,batch),false);
    assert.equal(await source.fail(owner,oldLease,'obsolete'),false);
    assert.equal(await source.ack(owner,nextLease,batch),true);
  });

  await t.test('incremental updates, shortcut edges and category changes preserve generation and UUID identity',async () => {
    const previous=await engine.request('metadata');
    await db.query('update public.nodes set description=$1 where id=$2',['updated definition',id(1)]);
    await db.query('update public.node_categories set major_name=$1 where node_id=$2',['哲学',id(2)]);
    await db.query('insert into public.edges values($1,$2,$3,$4,$5,$6,$7)',[newEdge,owner,id(1),id(5),'新しい接続','new evidence','approved']);
    assert.equal(await sync.poll(),true);
    const result=await engine.request('explore',query);
    assert.equal(result.distance,1); assert.equal(result.edges[0].id,newEdge); assert.equal(result.nodes[0].description,'updated definition');
    assert.equal(result.generation,previous.generation); assert.notEqual(result.hash,previous.hash);
    assert.equal((await engine.request('explore',{operation:'neighbors',startId:id(2)})).nodes.find((n)=>n.id===id(2)).major_name,'哲学');
  });

  await t.test('edge deletion, node rejection and reapproval refresh adjacent edges',async () => {
    await db.query('delete from public.edges where id=$1',[newEdge]); await sync.poll();
    assert.equal((await engine.request('explore',query)).distance,3);
    await db.query("update public.nodes set status='rejected' where id=$1",[id(3)]); await sync.poll();
    assert.equal((await engine.request('explore',query)).status,'not_found_within_hops');
    await db.query("update public.nodes set status='approved' where id=$1",[id(3)]); await sync.poll();
    assert.equal((await engine.request('explore',query)).distance,3);
  });

  await t.test('source outage preserves the previous projection and retains committed notifications',async () => {
    const before=await engine.request('metadata'), capture=source.capture.bind(source);
    await db.query('update public.nodes set description=$1 where id=$2',['after outage',id(1)]);
    source.capture=async()=>{throw new Error('unavailable source');};
    assert.equal(await sync.poll(),false); assert.equal(sync.status().status,'unavailable');
    assert.equal((await engine.request('metadata')).hash,before.hash);
    assert.ok(await scalar('select count(*)::integer as value from public.graph_projection_outbox where user_id=$1 and processed_at is null',[owner])>0);
    assert.equal(await source.claim(owner),null); // scheduled backoff is honored
    source.capture=capture;await unblock();assert.equal(await sync.poll(),true);
    assert.equal((await engine.request('explore',query)).nodes[0].description,'after outage');
  });

  await t.test('source deletion invalidates provenance without removing approved knowledge',async () => {
    const sourceId='50000000-0000-4000-8000-000000000001';
    await db.query('insert into public.sources values($1,$2,$3)',[sourceId,owner,'synthetic source']);
    await db.query('insert into public.source_nodes values($1,$2,$3)',[sourceId,id(1),owner]);
    await sync.poll(); await db.query('delete from public.sources where id=$1',[sourceId]); await sync.poll();
    assert.equal((await engine.request('metadata')).nodeCount,5);
    assert.equal((await engine.request('explore',query)).distance,3);
  });

  await t.test('ack failure replays safely and older/foreign batches cannot alter the committed graph',async () => {
    await db.query('update public.nodes set description=$1 where id=$2',['commit before ack',id(1)]);
    const ack=source.ack.bind(source); let failOnce=true;
    source.ack=async (...args)=>{if(failOnce){failOnce=false;throw new Error('ack connection dropped');}return ack(...args);};
    assert.equal(await sync.poll(),false);
    const committed=await engine.request('metadata');
    assert.ok(await scalar('select count(*)::integer as value from public.graph_projection_outbox where user_id=$1 and processed_at is null',[owner])>0);
    await unblock(); assert.equal(await sync.poll(),true);
    assert.equal((await engine.request('metadata')).hash,committed.hash);
    source.ack=ack;
    const lease=await source.claim(owner), batch=await source.capture(owner,lease,committed);
    await assert.rejects(engine.request('apply',{...batch,userId:id(1)},30000),(e)=>e.code==='invalid_batch');
    await assert.rejects(engine.request('apply',{...batch,fromRevision:String(BigInt(committed.syncRevision)-1n),targetRevision:String(BigInt(committed.syncRevision)+1n)},30000),(e)=>e.code==='projection_base_mismatch');
    assert.equal((await engine.request('apply',batch,30000)).hash,committed.hash);
    await source.ack(owner,lease,batch);
    assert.equal((await engine.request('metadata')).edgeCount,4);
  });

  await t.test('source revision regression never silently overwrites a newer local checkpoint',async () => {
    const before=await engine.request('metadata');
    await db.query('update public.graph_projection_state set revision=revision-1 where user_id=$1',[owner]);
    assert.equal(await sync.poll(),false); assert.equal((await engine.request('metadata')).hash,before.hash);
    await db.query('update public.graph_projection_state set revision=$2 where user_id=$1',[owner,before.syncRevision]);
    await unblock(); assert.equal(await sync.poll(),true);
  });

  await t.test('poison data is retained and pauses after eight failures, then resumes after correction',async () => {
    await db.query('update public.nodes set name=$1 where id=$2',['x'.repeat(501),id(1)]);
    for(let attempt=0;attempt<8;attempt++){await unblock(); assert.equal(await sync.poll(),false);}
    assert.equal(await scalar('select paused as value from public.graph_projection_state where user_id=$1',[owner]),true);
    assert.equal(await sync.poll(),false); assert.equal(sync.status().status,'paused');
    assert.ok(await scalar('select count(*)::integer as value from public.graph_projection_outbox where user_id=$1 and processed_at is null',[owner])>0);
    await db.query('update public.nodes set name=$1 where id=$2',[fixture.nodes[0].name,id(1)]);
    await db.query('select public.graph_projection_resume($1::uuid)',[owner]);
    assert.equal(await sync.poll(),true);
  });

  await t.test('a missing outbox interval triggers a full rebuild instead of silently skipping changes',async () => {
    const before=await engine.request('metadata');
    await db.query('update public.nodes set description=$1 where id=$2',['gap rebuild',id(2)]);
    await db.query('delete from public.graph_projection_outbox where user_id=$1 and processed_at is null',[owner]);
    assert.equal(await sync.poll(),true);
    assert.notEqual((await engine.request('metadata')).generation,before.generation);
    assert.equal((await engine.request('explore',query)).nodes[1].description,'gap rebuild');
  });

  await t.test('writer termination recovers the durable checkpoint and resumes without event duplication',async () => {
    const previous=await engine.request('metadata'), child=engine.child;
    const exited=once(child,'exit'); child.kill('SIGKILL'); await exited;
    assert.equal((await engine.request('metadata')).syncRevision,previous.syncRevision);
    assert.equal(await sync.poll(),true);
    assert.equal((await engine.request('explore',query)).distance,3);
    const disconnected=once(engine.child,'exit'); engine.child.disconnect(); await disconnected;
    assert.equal((await engine.request('metadata')).syncRevision,previous.syncRevision);
  });

  await t.test('new source epoch rebuilds the projection; administrative TRUNCATE cannot leave stale concepts',async () => {
    const previous=await engine.request('metadata');
    await db.query('delete from public.graph_projection_outbox where user_id=$1',[owner]);
    await db.query('update public.graph_projection_state set epoch=gen_random_uuid(),revision=0,applied_revision=0 where user_id=$1',[owner]);
    assert.equal(await sync.poll(),true);
    const rebuilt=await engine.request('metadata');
    assert.notEqual(rebuilt.sourceEpoch,previous.sourceEpoch); assert.equal(rebuilt.syncRevision,'0');
    await db.exec('truncate public.nodes cascade'); assert.equal(await sync.poll(),true);
    assert.equal((await engine.request('metadata')).nodeCount,0);
    await seedSyncDatabase(db,fixture); assert.equal(await sync.poll(),true);
    assert.equal((await engine.request('explore',query)).distance,3);
  });

  await t.test('foreign endpoints are excluded by SQL capture, not merely filtered in the UI',async () => {
    const other='00000000-0000-4000-8000-000000000002', node='60000000-0000-4000-8000-000000000001';
    await db.query('insert into auth.users values($1)',[other]);
    await db.query('insert into public.nodes values($1,$2,$3,$4,$5)',[node,other,'private concept',null,'approved']);
    await db.query('insert into public.edges values($1,$2,$3,$4,$5,$6,$7)',['20000000-0000-4000-8000-000000000088',owner,id(1),node,'invalid cross-owner edge',null,'approved']);
    assert.equal(await sync.poll(),true);
    assert.equal((await engine.request('metadata')).nodeCount,5);
    assert.equal((await engine.request('metadata')).edgeCount,4);
    const result=await engine.request('explore',{operation:'reachable',startId:id(1)});
    assert.ok(!result.nodes.some((n)=>n.id===node));
  });

  await t.test('owner cascade deletion clears the projection and retains a deletion checkpoint',async () => {
    await db.query('delete from auth.users where id=$1',[owner]);
    assert.equal(await sync.poll(),true);
    const meta=await engine.request('metadata'); assert.equal(meta.nodeCount,0); assert.equal(meta.edgeCount,0);
    assert.ok(BigInt(meta.syncRevision)>0n);
    await assert.rejects(engine.request('explore',query),(e)=>e.code==='node_not_found');
    assert.equal(await scalar('select count(*)::integer as value from public.nodes'),1); // other owner's data remains
  });
});

test('C2 HTTP service automatically catches updates and exposes authenticated sync status', async (t) => {
  const db=await createSyncDatabase(); await seedSyncDatabase(db,fixture);
  const store=join(mkdtempSync(join(tmpdir(),'im-c2-http-')),'graph');
  const token='test-only-c2-http-token-at-least-32-characters';
  const server=await createGraphServer({ storePath:store,owner,token,mode:'sync',syncSource:new PgSyncSource(db),syncIntervalMs:50 });
  await new Promise((done)=>server.listen(0,'127.0.0.1',done));
  t.after(async()=>{await new Promise((done)=>server.close(done));await server.stopGraph();await db.close();});
  const base=`http://127.0.0.1:${server.address().port}`;
  const headers={'Content-Type':'application/json',Authorization:`Bearer ${token}`,'X-Graph-User-Id':owner};
  assert.equal((await fetch(`${base}/sync-status`)).status,401);
  assert.equal((await fetch(`${base}/sync-status`,{headers})).status,200);
  const call=()=>fetch(`${base}/explore`,{method:'POST',headers,body:JSON.stringify(query)});
  let first;
  for(let attempt=0;attempt<20;attempt++){const response=await call();if(response.ok){first=await response.json();break;}await new Promise((done)=>setTimeout(done,25));}
  assert.equal(first.distance,3);assert.equal(first.sync.mode,'c2');
  await db.query('insert into public.edges values($1,$2,$3,$4,$5,$6,$7)',[newEdge,owner,id(1),id(5),'shortcut','evidence','approved']);
  let updated;
  for(let attempt=0;attempt<50;attempt++){const response=await call();if(response.ok){const result=await response.json();if(result.distance===1){updated=result;break;}}await new Promise((done)=>setTimeout(done,30));}
  assert.equal(updated?.distance,1);assert.ok(BigInt(updated.sync.appliedRevision)>BigInt(first.sync.appliedRevision));
  await assert.rejects(createGraphServer({storePath:'unused.rl',owner,token,mode:'sync',demo:true}),/dedicated directory/);
});
