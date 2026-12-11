import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
if(!process.env.npm_execpath)throw new Error('Run npm run setup:submission from the repository root.');
for(const [folder,args] of [['services/graph',['ci','--ignore-scripts']],['app',['ci','--ignore-scripts']],['app',['run','build']]]){
 const code=await new Promise(done=>{const p=spawn(process.execPath,[process.env.npm_execpath,...args],{cwd:root+folder,stdio:'inherit',windowsHide:true});p.on('error',()=>done(1));p.on('exit',done);});if(code!==0)process.exit(code||1);
}
console.log('Installed and built. Configure .env.judge.local, then npm run start:local.');
