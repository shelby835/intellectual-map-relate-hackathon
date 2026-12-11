import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { submissionConfig } from "./config";
let cached: {identity:string;expiresAt:number;client:SupabaseClient}|undefined;
let pending: {identity:string;promise:Promise<SupabaseClient>}|undefined;
// Server-only callers. Authenticate a real restricted user; never forge getUser or use service-role data access.
export async function submissionClient() {
 const config=submissionConfig();if(!config)throw new Error("Submission demo is disabled.");
 const identity=JSON.stringify([config.url,config.key,config.owner,config.email,config.password]);
 if(cached?.identity===identity&&cached.expiresAt>Date.now()+60000)return cached.client;
 if(pending?.identity===identity)return pending.promise;
 const promise=(async()=>{
  const client=createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await client.auth.signInWithPassword({email:config.email,password:config.password});const user=data.user;
  if(error||!data.session||!user||user.id!==config.owner||user.app_metadata?.submission_demo!==true||user.app_metadata?.dataset!==config.dataset||user.app_metadata?.project_ref!==config.project)throw new Error("Submission demo authentication failed.");
  cached={identity,client,expiresAt:(data.session.expires_at??0)*1000};return client;
 })();pending={identity,promise};try{return await promise}finally{if(pending?.promise===promise)pending=undefined}
}
