import { appendFileSync,readFileSync } from 'node:fs';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
// --check       verify the prepared release; writes nothing anywhere
// --confirm     verify, push the source over SSH, then publish from this machine
// --ci --confirm  verify, then publish from release-cli.yml, where the source is already on main
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const flag=name=>process.argv.includes(name),env=process.env;
const checkOnly=flag('--check'),ci=flag('--ci');
if(!checkOnly&&!flag('--confirm'))throw Error('Pass --confirm to publish. This script has not published anything.');
const remote=env.DUPES_PUBLIC_GIT_REMOTE;
if(!checkOnly&&!ci&&(!remote||!/^git@github\.com:[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.git$/.test(remote)))throw Error('Set DUPES_PUBLIC_GIT_REMOTE to the repository SSH URL.');
function run(bin,args,options={}){const r=spawnSync(bin,args,{cwd:root,encoding:'utf8',...options});if(r.status!==0)throw Error(bin+' failed; reconcile its remote state before retrying.');return r.stdout?.trim();}
const manifest=JSON.parse(readFileSync(resolve(root,'release/manifest.json'),'utf8'));
if(manifest.commit!==run('git',['rev-parse','HEAD'])||run('git',['status','--porcelain']))throw Error('Prepare a release from the current clean commit first.');
const archive=resolve(root,'release',manifest.file);
if(createHash('sha256').update(readFileSync(archive)).digest('hex')!==manifest.sha256)throw Error('Release archive changed; prepare it again.');
// What npm will read is the package.json inside the archive, so check that one.
const source=readFileSync(resolve(root,'packages/cli/package.json'),'utf8'),pkg=JSON.parse(source);
if(run('tar',['-xzOf',archive,'package/package.json'])!==source.trim())throw Error('The archive holds a different package.json.');
if(pkg.name!=='@dupes/cli'||pkg.publishConfig?.access!=='public'||pkg.repository?.url!=='git+https://github.com/fraylabs/dupes.git')throw Error('Package name, public access or repository URL changed.');
if(manifest.package!==pkg.name+'@'+pkg.version||(env.RELEASE_VERSION&&env.RELEASE_VERSION!==pkg.version))throw Error('Version mismatch: the source says '+pkg.version+'.');
const packed=run('tar',['-tzf',archive]).split('\n').map(f=>f.replace(/^package\//,'')).sort();
if(JSON.stringify(packed)!==JSON.stringify([...manifest.files].sort()))throw Error('The archive and manifest list different files.');
if(checkOnly){
  if(env.GITHUB_OUTPUT)appendFileSync(env.GITHUB_OUTPUT,'sha256='+manifest.sha256+'\n');
  console.log('Checked '+manifest.package+'\nSource commit: '+manifest.commit+'\nSHA-256: '+manifest.sha256+'\nNothing published.');process.exit(0);
}
if(ci){
  // npm's provenance names the commit the workflow ran on, so it has to be the commit that was packaged.
  if(env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_SHA!==manifest.commit||env.RELEASE_COMMIT!==manifest.commit)throw Error('Run the workflow on main with the commit at its tip. Nothing published.');
  if(!env.RELEASE_VERSION||env.RELEASE_SHA256!==manifest.sha256)throw Error('This is not the archive the packaging job tested. Nothing published.');
  if(!env.ACTIONS_ID_TOKEN_REQUEST_URL)throw Error('The job needs id-token: write. Nothing published.');
}else{
  const login=env.DUPES_PUBLISH_GH_LOGIN;
  if(login&&JSON.parse(run('gh',['api','user'])).login!==login)throw Error('GitHub writes must authenticate as '+login+'.');
  // The public repository and npm scope must already exist. Never create accounts.
  run('git',['push',remote,'HEAD:refs/heads/main'],{stdio:'inherit'});
}
run('npm',['publish',archive,'--access','public','--ignore-scripts'],{stdio:'inherit'});
console.log(ci?'Prepared CLI published.':'Source and prepared CLI published.');
