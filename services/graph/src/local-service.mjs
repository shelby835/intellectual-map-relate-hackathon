import http from 'node:http';
import { createHash,timingSafeEqual } from 'node:crypto';
import { openLocalDatabase,localOperation,LOCAL_OWNER } from './local-database.mjs';
import { createGraphServer } from './server.mjs';
import { PgSyncSource } from './sync-source.mjs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function createLocalServices({directory,token}){
 if(typeof token!=='string'||token.length<32)throw new Error('Local token is required');
 const db=await openLocalDatabase(resolve(directory,'postgres'));
 const graph=await createGraphServer({storePath:resolve(directory,'graph'),owner:LOCAL_OWNER,token,mode:'sync',syncSource:new PgSyncSource(db)});
 const fixtures=await Promise.all(['en','ja'].map(async lang=>({title:lang==='en'?'Submission demo: fictional workflow':'提出用デモ：架空の作業手順',content:(await readFile(new URL(`../../../examples/relate-demo/app-e2e-source${lang==='en'?'.en':''}.txt`,import.meta.url),'utf8')).trim().replaceAll('\r\n','\n')})));
 const digest=s=>createHash('sha256').update(s).digest();const expected=digest(`Bearer ${token}`);
 const api=http.createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data));};
  if(!timingSafeEqual(expected,digest(req.headers.authorization??'')))return send(401,{error:'unauthorized'});
  if(req.method!=='POST'||req.url!=='/operation'||req.headers.origin)return send(403,{error:'forbidden'});
  try{
   const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>200000)return send(413,{error:'too_large'});chunks.push(chunk);}
   const {operation,input={}}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(operation==='source-add'&&!fixtures.some(f=>f.title===input.title&&f.content===String(input.content).trim().replaceAll('\r\n','\n')))return send(400,{error:'fictional_source_required'});
   return send(200,await localOperation(db,operation,input));
  }catch(error){return send(error.status??400,{error:error.status===404?'not_found':'local_operation_failed'});}
 });
 api.requestTimeout=10000;
 return {db,graph,api,async close(){await new Promise(done=>api.close(done));await new Promise(done=>graph.close(done));await graph.stopGraph();await db.close();}};
}
