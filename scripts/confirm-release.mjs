import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { resolve,dirname,join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
// After a publish: the public tarball must be the one we tested, and a clean npx must run it. Reads only.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(readFileSync(resolve(root,'release/manifest.json'),'utf8')),version=manifest.package.slice('@dupes/cli@'.length);
const url='https://registry.npmjs.org/@dupes/cli/-/cli-'+version+'.tgz',minutes=Number(process.env.CONFIRM_MINUTES||12);
let bytes;
for(const end=Date.now()+minutes*60000;;){
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)}).catch(()=>null);
  if(response?.ok){bytes=Buffer.from(await response.arrayBuffer());break;}
  if(Date.now()>end)throw Error('npm still answers '+(response?.status??'nothing')+' for '+url+'. It may only be slow: check the version on npm before publishing again.');
  await new Promise(done=>setTimeout(done,10000));
}
if(createHash('sha256').update(bytes).digest('hex')!==manifest.sha256)throw Error('The public tarball is not the one that was tested.');
const clean=mkdtempSync(join(tmpdir(),'dupes-npx-'));
try{
  // The registry index can lag behind the tarball, so give npx a few tries, each with its own empty cache.
  for(let i=1;;i++){
    const r=spawnSync('npx',['--yes','--package',manifest.package,'dupe','list'],{cwd:clean,encoding:'utf8',env:{...process.env,npm_config_cache:join(clean,'cache'+i),npm_config_userconfig:join(clean,'user'),npm_config_globalconfig:join(clean,'global')}});
    if(r.status===0&&/^feedback .*\nforms /m.test(r.stdout))break;
    if(i===6)throw Error('npx could not run '+manifest.package+':\n'+r.stderr);
    await new Promise(done=>setTimeout(done,15000));
  }
}finally{rmSync(clean,{recursive:true,force:true});}
console.log(manifest.package+' is public, matches the tested archive and runs with npx.');
