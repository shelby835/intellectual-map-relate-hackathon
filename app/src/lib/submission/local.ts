import { NextResponse } from "next/server";
import { extractionResultSchema } from "@/lib/ai/extraction-schema";
import { extractKnowledge } from "@/lib/ai/provider";
import { isSubmissionSource } from "./fixtures";
export { LOCAL_OWNER, localSubmissionEnabled } from "./local-config";
import { validateLocalConfig } from "./local-config";
export type LocalDashboard={userId:string;initialSources:{id:string;title:string;type:string;created_at:string}[];initialNodes:{id:string;name:string;description:string|null}[];initialEdges:{id:string;from_node_id:string;to_node_id:string;relation_type:string;evidence:string|null}[];initialCategories:[];sourceNodes:{node_id:string;source_id:string}[]};
export async function localCall<T>(operation:string,input:unknown={}):Promise<T>{
 const config=validateLocalConfig();
 const response=await fetch(new URL("/operation",config.url),{method:"POST",headers:{"content-type":"application/json",authorization:`Bearer ${config.token}`},body:JSON.stringify({operation,input}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error(`Local data operation failed (HTTP ${response.status}).`);
 return response.json();
}
export async function localSourcePost(request:Request){
 const f=await request.formData();const title=String(f.get("title")||"").trim(),content=String(f.get("content")||"").trim();const file=f.get("file");
 if(!isSubmissionSource(title,content)||f.get("url")||(file instanceof File&&file.size))return NextResponse.json({error:"提出用モードでは付属の架空資料だけを登録できます。"},{status:400});
 return NextResponse.json(await localCall("source-add",{title,content}));
}
export async function localExtract(request:Request){
 const {sourceId}=await request.json();let jobId:string|undefined;
 try{
  const detail=await localCall<{source:{title:string};notes:{content:string}[]}>("source",{id:sourceId});const content=detail.notes.map(n=>n.content).join("\n\n").trim();
  if(!isSubmissionSource(detail.source.title,content))throw new Error("Fictional source required.");
  const {job}=await localCall<{job:{id:string}}>("job-start",{sourceId});jobId=job.id;
  const result=await extractKnowledge(content,"note");await localCall("job-finish",{jobId,status:"completed",result});return NextResponse.json({jobId,result});
 }catch(error){const message=error instanceof Error?error.message:"AI extraction failed.";if(jobId)await localCall("job-finish",{jobId,status:"failed",result:{error:message}});return NextResponse.json({error:message},{status:422});}
}
export async function localApprove(request:Request){
 const body=await request.json();const parsed=extractionResultSchema.safeParse(body.result);if(!parsed.success)return NextResponse.json({error:"Invalid approval."},{status:400});
 try{return NextResponse.json(await localCall("approve",{jobId:body.jobId,result:parsed.data}));}catch{return NextResponse.json({error:"提出用モードでは今回のAI候補を選択して承認してください。"},{status:400});}
}
