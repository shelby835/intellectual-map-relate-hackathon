import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalServices} from '../src/local-service.mjs';
import {localOperation,LOCAL_OWNER} from '../src/local-database.mjs';
const token='test-only-local-service-token-of-32-characters';
const result={summary:'test fixture',nodes:['A','B','C','D'].map(name=>({name,description:'fixture',evidence:'fixture'})),edges:[['A','B'],['B','C'],['C','D']].map(([from,to])=>({from,to,relation:'fixture',evidence:'fixture'}))};
test('local persistent PostgreSQL + real C2 SQL + Relate survive restart; approval is atomic and not replayable',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'im-local-'));let s=await createLocalServices({directory,token});
 try{
  const {source}=await localOperation(s.db,'source-add',{title:'test',content:'fixture'});
  const {job}=await localOperation(s.db,'job-start',{sourceId:source.id});
  await localOperation(s.db,'job-finish',{jobId:job.id,status:'completed',result});
  await assert.rejects(localOperation(s.db,'approve',{jobId:job.id,result:{...result,summary:'injected'}}));
  assert.equal((await localOperation(s.db,'dashboard')).initialNodes.length,0);
  await localOperation(s.db,'approve',{jobId:job.id,result});
  await assert.rejects(localOperation(s.db,'approve',{jobId:job.id,result}));
  for(let pass=0;pass<2;pass++){
   if(pass){await s.close();s=await createLocalServices({directory,token});}
   await new Promise(done=>s.graph.listen(0,'127.0.0.1',done));
   const base='http://127.0.0.1:'+s.graph.address().port,headers={authorization:`Bearer ${token}`,'x-graph-user-id':LOCAL_OWNER,'content-type':'application/json'};
   let status;for(let i=0;i<50;i++){status=await (await fetch(base+'/sync-status',{headers})).json();if(status.status==='current'&&Number(status.appliedRevision)>0)break;await new Promise(r=>setTimeout(r,100));}
   assert.equal(status.status,'current');const dashboard=await localOperation(s.db,'dashboard');assert.equal(dashboard.initialNodes.length,4);assert.equal(dashboard.initialSources.length,1);
   for(const maxHops of [5,2]){const response=await fetch(base+'/explore',{method:'POST',headers,body:JSON.stringify({startId:dashboard.initialNodes.find(n=>n.name==='A').id,endId:dashboard.initialNodes.find(n=>n.name==='D').id,maxHops,direction:'out'})});assert.equal(response.status,200);const data=await response.json();assert.equal(data.status,maxHops===5?'found':'not_found_within_hops');if(maxHops===5)assert.equal(data.distance,3);}
  }
 }finally{await s.close();}
});
test('local API requires its private token, rejects browser origins, and restricts source fixtures',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'im-local-access-'));const s=await createLocalServices({directory,token});
 try{await new Promise(done=>s.api.listen(0,'127.0.0.1',done));const url='http://127.0.0.1:'+s.api.address().port+'/operation';
  assert.equal((await fetch(url,{method:'POST',body:'{}'})).status,401);
  assert.equal((await fetch(url,{method:'POST',headers:{authorization:`Bearer ${token}`,origin:'http://localhost'},body:'{}'})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{authorization:`Bearer ${token}`},body:JSON.stringify({operation:'source-add',input:{title:'private',content:'private'}})})).status,400);
 }finally{await s.close();}
});
