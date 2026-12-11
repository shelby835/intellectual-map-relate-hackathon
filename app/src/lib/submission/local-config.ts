export const LOCAL_OWNER="00000000-0000-4000-8000-000000000002";
export function localSubmissionEnabled(){return process.env.LOCAL_SUBMISSION_ENABLED==="true";}
export function validateLocalConfig(){
 const token=process.env.LOCAL_SERVICE_TOKEN,url=process.env.LOCAL_SERVICE_URL;
 if(!token||token.length<32||!url)throw new Error("Local service is not configured.");
 const parsed=new URL(url);if(parsed.protocol!=="http:"||!["127.0.0.1","localhost","[::1]"].includes(parsed.hostname)||parsed.username||parsed.password)throw new Error("Local service must use loopback HTTP.");
 return {url,token};
}
