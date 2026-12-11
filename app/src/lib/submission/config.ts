import { localSubmissionEnabled, validateLocalConfig } from "./local-config";
import { SUBMISSION_DATASET } from "./fixtures";
export function submissionEnabled() { return localSubmissionEnabled() || process.env.SUBMISSION_DEMO_ENABLED === "true"; }
export function submissionConfig() {
 if (!submissionEnabled()) return null;
 if (localSubmissionEnabled()) { validateLocalConfig(); return null; }
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, project=process.env.SUBMISSION_DEMO_PROJECT_REF;
 const owner=process.env.SUBMISSION_DEMO_USER_ID, email=process.env.SUBMISSION_DEMO_EMAIL, password=process.env.SUBMISSION_DEMO_PASSWORD;
 if(!url||!key||!project||!owner||!email||!password||password.length<32)throw new Error("Submission demo configuration is incomplete.");
 const target=new URL(url);
 if(!/^[a-z0-9]{20}$/.test(project)||target.origin!==`https://${project}.supabase.co`||target.pathname!=="/"||target.search||target.hash)throw new Error("Submission demo project mismatch.");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(owner)||!email.endsWith("@example.invalid"))throw new Error("Submission demo account mismatch.");
 return {url:target.origin,key,project,owner,email,password,dataset:SUBMISSION_DATASET};
}
export function submissionMutationAllowed(method: string,path: string) {
 return ["GET","HEAD","OPTIONS"].includes(method)||(method==="POST"&&["/api/sources","/api/extract","/api/approve","/api/graph/explore"].includes(path));
}
