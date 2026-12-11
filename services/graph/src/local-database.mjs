import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
export const LOCAL_OWNER = '00000000-0000-4000-8000-000000000002';
export async function openLocalDatabase(directory) {
 const db = await PGlite.create(directory);
 const exists = await db.query("select to_regclass('public.local_submission_version') as name");
 if (!exists.rows[0].name) {
  await db.exec(`begin;
   create role anon; create role authenticated; create role service_role;
   create schema auth; create table auth.users(id uuid primary key);
   create table sources(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,title text not null,type text not null default 'note',url text,storage_path text,created_at timestamptz not null default now());
   create table notes(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,source_id uuid not null references sources on delete cascade,content text not null,created_at timestamptz not null default now());
   create table extraction_jobs(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,source_id uuid not null references sources on delete cascade,status text not null,result jsonb,completed_at timestamptz);
   create table nodes(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,name text not null,description text,status text not null,unique(user_id,name));
   create table edges(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,from_node_id uuid not null references nodes on delete cascade,to_node_id uuid not null references nodes on delete cascade,relation_type text not null,evidence text,status text not null,check(from_node_id<>to_node_id));
   create table node_categories(node_id uuid primary key references nodes on delete cascade,user_id uuid not null references auth.users on delete cascade,major_name text not null,minor_name text not null);
   create table source_nodes(source_id uuid references sources on delete cascade,node_id uuid references nodes on delete cascade,user_id uuid not null references auth.users on delete cascade,primary key(source_id,node_id));
   create table source_edges(source_id uuid references sources on delete cascade,edge_id uuid references edges on delete cascade,user_id uuid not null references auth.users on delete cascade,primary key(source_id,edge_id));
   create table local_submission_version(version integer not null);
   insert into local_submission_version values(1); commit;`);
  try { await db.exec(await readFile(new URL('../../../app/supabase/migrations/0010_graph_projection_outbox.sql',import.meta.url),'utf8')); }
  catch(error){ await db.close(); throw error; }
 }
 const version = await db.query('select version from local_submission_version');
 if(version.rows[0]?.version!==1)throw new Error('Unsupported local schema version');
 // Fail closed if initialization was interrupted before the C2 migration completed.
 if(!(await db.query("select to_regclass('public.graph_projection_state') as name")).rows[0].name)throw new Error('Local initialization incomplete; preserve the directory and use a new LOCAL_DATA_DIR.');
 await db.query('insert into auth.users(id) values($1) on conflict do nothing',[LOCAL_OWNER]);
 return db;
}
const rows = async(db,sql,args=[]) => (await db.query(sql,args)).rows;
export async function localOperation(db,operation,input={}) {
 const owner=LOCAL_OWNER;
 if(operation==='dashboard')return {userId:owner,initialSources:await rows(db,'select id,title,type,created_at from sources where user_id=$1 order by created_at desc',[owner]),initialNodes:await rows(db,"select id,name,description from nodes where user_id=$1 and status='approved'",[owner]),initialEdges:await rows(db,"select id,from_node_id,to_node_id,relation_type,evidence from edges where user_id=$1 and status='approved'",[owner]),initialCategories:[],sourceNodes:await rows(db,'select node_id,source_id from source_nodes where user_id=$1',[owner])};
 if(operation==='source-add')return db.transaction(async tx=>{
  const source=(await rows(tx,'insert into sources(user_id,title) values($1,$2) returning *',[owner,input.title]))[0];
  await tx.query('insert into notes(user_id,source_id,content) values($1,$2,$3)',[owner,source.id,input.content]);return {source};
 });
 if(operation==='source'){
  const source=(await rows(db,'select * from sources where id=$1 and user_id=$2',[input.id,owner]))[0];if(!source)throw Object.assign(new Error('not_found'),{status:404});
  const notes=await rows(db,'select content from notes where source_id=$1 and user_id=$2 order by created_at',[input.id,owner]);
  const nodes=await rows(db,'select n.id,n.name,n.description from source_nodes l join nodes n on l.node_id=n.id where l.source_id=$1 and n.user_id=$2',[input.id,owner]);
  const edges=await rows(db,'select e.*,a.name as from_name,b.name as to_name from source_edges l join edges e on l.edge_id=e.id join nodes a on a.id=e.from_node_id join nodes b on b.id=e.to_node_id where l.source_id=$1 and e.user_id=$2',[input.id,owner]);
  const jobs=await rows(db,"select result from extraction_jobs where source_id=$1 and user_id=$2 and status='approved' order by completed_at desc limit 1",[input.id,owner]);return {source,notes,nodes,edges,imageUrl:null,fallback:jobs[0]?.result??null};
 }
 if(operation==='job-start')return {job:(await rows(db,"insert into extraction_jobs(user_id,source_id,status) select $1,id,'processing' from sources where id=$2 and user_id=$1 returning *",[owner,input.sourceId]))[0]};
 if(operation==='job-finish'){await db.query("update extraction_jobs set status=$1,result=$2,completed_at=now() where id=$3 and user_id=$4 and status='processing'",[input.status,JSON.stringify(input.result),input.jobId,owner]);return {ok:true};}
 if(operation==='job')return {job:(await rows(db,'select * from extraction_jobs where id=$1 and user_id=$2',[input.jobId,owner]))[0]};
 if(operation==='approve')return db.transaction(async tx=>{
  const job=(await rows(tx,'select * from extraction_jobs where id=$1 and user_id=$2 for update',[input.jobId,owner]))[0];
  if(!job||job.status!=='completed')throw Object.assign(new Error('invalid_job'),{status:409});
  const original=job.result,candidate=input.result;
  if(!candidate||candidate.summary!==original.summary||!candidate.nodes.every(n=>original.nodes.some(o=>isDeepStrictEqual(o,n)))||!candidate.edges.every(e=>original.edges.some(o=>isDeepStrictEqual(o,e))))throw Object.assign(new Error('invalid_approval'),{status:400});
  const ids=new Map();
  for(const n of candidate.nodes){const saved=(await rows(tx,"insert into nodes(user_id,name,description,status) values($1,$2,$3,'approved') on conflict(user_id,name) do update set description=excluded.description,status='approved' returning id",[owner,n.name,n.description]))[0];ids.set(n.name,saved.id);await tx.query('insert into source_nodes values($1,$2,$3) on conflict do nothing',[job.source_id,saved.id,owner]);}
  for(const e of candidate.edges){const from=ids.get(e.from),to=ids.get(e.to);if(!from||!to||from===to)continue;const id=randomUUID();await tx.query("insert into edges values($1,$2,$3,$4,$5,$6,'approved')",[id,owner,from,to,e.relation,e.evidence]);await tx.query('insert into source_edges values($1,$2,$3)',[job.source_id,id,owner]);}
  await tx.query("update extraction_jobs set status='approved' where id=$1",[job.id]);return {ok:true};
 });
 throw Object.assign(new Error('unsupported_operation'),{status:404});
}
