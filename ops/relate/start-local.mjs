import {readFile,mkdir,open,unlink} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createLocalServices} from '../../services/graph/src/local-service.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
let services,child,lock,lockPath;let stopping=false;
async function stop(code=0){if(stopping)return;stopping=true;if(child)await new Promise(done=>{child.once('exit',done);child.kill();});if(services)await services.close();if(lock){await lock.close();await unlink(lockPath);}process.exit(code);}
try{
 const settings=parseEnv(await readFile(resolve(root,'.env.judge.local'),'utf8'));
 if(!['gemini','openai','anthropic','openai-compatible'].includes(settings.LLM_PROVIDER)||!settings.LLM_MODEL||!settings.LLM_API_KEY||settings.LLM_API_KEY==='YOUR_PROVIDER_API_KEY')throw new Error('Configure LLM_PROVIDER, LLM_MODEL, LLM_API_KEY in .env.judge.local.');
 if(settings.LLM_PROVIDER==='openai-compatible'&&!settings.LLM_BASE_URL)throw new Error('Set LLM_BASE_URL for openai-compatible.');
 const directory=resolve(root,settings.LOCAL_DATA_DIR||'data/local-submission');await mkdir(directory,{recursive:true});
 lockPath=resolve(directory,'launcher.lock');
 try{lock=await open(lockPath,'wx');await lock.writeFile(String(process.pid));}catch{throw new Error('Local data is already locked. Stop the other launcher. After an unclean exit, verify no launcher is running before removing launcher.lock.');}
 const token=randomBytes(32).toString('hex');
 const appPort=Number(settings.LOCAL_APP_PORT||3000),graphPort=Number(settings.LOCAL_GRAPH_PORT||7488),apiPort=Number(settings.LOCAL_API_PORT||7489);
 if(new Set([appPort,graphPort,apiPort]).size!==3||[appPort,graphPort,apiPort].some(p=>!Number.isInteger(p)||p<1024||p>65535))throw new Error('Choose three different local ports, 1024–65535.');
 services=await createLocalServices({directory,token});
 for(const [server,port] of [[services.api,apiPort],[services.graph,graphPort]])await new Promise((done,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',done);});
 const env={...process.env};for(const key of Object.keys(env))if(/^(LLM_|GRAPH_|LOCAL_|SUBMISSION_|SUPABASE_|NEXT_PUBLIC_SUPABASE_|GEMINI_API_KEY$)/.test(key))delete env[key];
 Object.assign(env,Object.fromEntries(Object.entries(settings).filter(([k])=>k.startsWith('LLM_'))),{LOCAL_SUBMISSION_ENABLED:'true',SUBMISSION_DEMO_ENABLED:'false',LOCAL_SERVICE_URL:`http://127.0.0.1:${apiPort}`,LOCAL_SERVICE_TOKEN:token,GRAPH_EXPLORER_ENABLED:'true',GRAPH_SERVICE_URL:`http://127.0.0.1:${graphPort}`,GRAPH_SERVICE_TOKEN:token});
 child=spawn(process.execPath,[resolve(root,'app/node_modules/next/dist/bin/next'),'start','--hostname','127.0.0.1','--port',String(appPort)],{cwd:resolve(root,'app'),env,stdio:'inherit',windowsHide:true});
 child.once('error',()=>void stop(1));child.once('exit',code=>{child=null;void stop(code||0);});
 console.log(`Local submission mode: http://127.0.0.1:${appPort}/submission (provider: ${settings.LLM_PROVIDER}). No Supabase account is required.`);
 process.on('SIGINT',()=>void stop());process.on('SIGTERM',()=>void stop());
}catch(error){console.error(error.code==='ENOENT'?'Copy .env.judge.example to .env.judge.local and configure your provider.':error.code==='EADDRINUSE'?'A local port is already in use. Change LOCAL_*_PORT or stop the existing app.':error.message);await stop(1);}
