import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const here=dirname(fileURLToPath(import.meta.url));
const file=n=>resolve(here,n);
const candidate=resolve(here,'../../../..');
const root=resolve(candidate,'../..');
const hash=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const json=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const save=(name,data)=>writeFileSync(file(name),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const git=(...args)=>execFileSync('git',['-C',candidate,...args],{encoding:'utf8'}).trim();
const product='830f5f4acd49547d10d0af01bc197d92a8f48160';
const commit='3925f9207d23391280cf9924e73f0aceb1440470';
const action=process.argv[2]??'check';
assert(['check','seal','preflight','stage','activate','recover','status','rollback'].includes(action));
const script=readFileSync(file('site_cutover.py'));
const pack=json(file('pack-success.json'));
const helper=resolve(root,'artifacts/rc-a1579/deploy-web/transfer.mjs');
assert.equal(hash(readFileSync(helper)),'25EADBC8899BA1220CF1ABF2D4BA617AD6AC2E0CF839708769D3204C4018E394');
assert.equal(pack.status,'PASS_VERIFIED_LINUX_ARCHIVES');
assert.equal(pack.productCommit,product);

function gate(){
  const evidence=json(resolve(here,'../hallmark-result.json'));
  assert.equal(evidence.hallmark.status,'PASS');
  assert.equal(evidence.hallmark.responsive.status,'PASS');
  assert(evidence.webChecks.every(row=>row.status.startsWith('PASS')));
  assert.equal(evidence.linuxPackageIntegrity.status,'PASS');
  assert.equal(evidence.linuxRuntimeSmoke.status,'PASS');
  assert.equal(evidence.releaseMatrix.status,'PASS_REUSED_UNCHANGED_MINI_ARTIFACT');
  const matrix=resolve(root,evidence.releaseMatrix.evidence);
  assert.equal(hash(readFileSync(matrix)),evidence.releaseMatrix.sha256);
  assert.equal(git('merge-base',product,commit),product);
  assert.equal(git('diff','--name-only',product,'HEAD','--','apps','packages','package.json','pnpm-lock.yaml'),'');
  assert.equal(git('diff','--name-only','HEAD','--','apps','packages','package.json','pnpm-lock.yaml'),'');
  assert.equal(git('remote','get-url','origin'),'https://github.com/yangjing6213-dev/smart-education-platform.git');
  const branch=json(file('remote-branch.json'));
  assert.equal(branch.status,'PASS_REMOTE_BRANCH_VERIFIED');
  assert.equal(branch.sha,commit);
  assert.equal(branch.repository,'yangjing6213-dev/smart-education-platform');
  assert.equal(branch.branch,'feature/phase-1b-task-19-final-delivery-acceptance');
  assert(Date.now()-Date.parse(branch.at)<3600_000,'Refresh remote branch evidence');
  const tests=json(file('local-tests.json'));
  assert.equal(tests.status,'PASS');
  assert.equal(tests.scriptSha256,hash(script));
  const source=json(file('source-identity.json'));
  assert.equal(source.status,'PASS');assert.equal(source.productCommit,product);
  for(const [role,item] of Object.entries(pack.sites)){
    const prior=evidence.linuxPackages.find(row=>row.app===role+'-web');
    assert.equal(item.manifestSha256,prior.manifestSha256.toUpperCase());
    assert.equal(item.treeSha256,prior.treeSha256.toUpperCase());
  }
}

if(['check','seal','stage','activate','recover'].includes(action)){
  gate();
  for(const item of Object.values(pack.sites)){
    const h=createHash('sha256');let count=0;
    for await(const block of createReadStream(file(item.file))){h.update(block);count+=block.length;}
    assert.equal(h.digest('hex').toUpperCase(),item.sha256);assert.equal(count,item.bytes);
  }
}
const spec={commit,productCommit:product,apiChange:false,sites:pack.sites,scriptSha256:hash(script)};
if(action==='check'){
  console.log(JSON.stringify({status:'PASS_LOCAL_RELEASE_CHECK',...spec}));
}else if(action==='seal'){
  const raw=Buffer.from(JSON.stringify(spec)+'\n');
  assert(!existsSync(file('release-spec.json')),'Release already sealed');
  writeFileSync(file('release-spec.json'),raw,{flag:'wx'});
  console.log(JSON.stringify({status:'SEALED',seal:hash(raw)}));
}else{
  const raw=readFileSync(file('release-spec.json')),seal=hash(raw);
  assert.deepEqual(JSON.parse(raw),spec,'Sealed identity changed');
  assert.equal(process.argv[3],seal,'Expected sealed release digest');
  if(action==='recover'){
    const observed=json(file('status-success.json'));
    assert.equal(observed.receipt.status,'ROLLED_BACK');assert.equal(observed.seal,seal);
    const recoveryTests=json(file('recovery-local-tests.json'));
    assert.equal(recoveryTests.status,'PASS');
    assert.equal(recoveryTests.scriptSha256,hash(readFileSync(file('recovery.py'))));
    save('recover-started.json',{action,seal,recoverySha256:recoveryTests.scriptSha256,at:new Date().toISOString()});
  }
  if(action==='stage'||action==='activate'){
    const prior=json(file((action==='stage'?'preflight':'stage')+'-success.json'));
    assert.equal(prior.status,action==='stage'?'PASS_HOST_PREFLIGHT':'STAGED');
    assert.equal(prior.seal,seal);
    save(action+'-started.json',{action,seal,at:new Date().toISOString()});
  }
  const recovery=action==='recover'?readFileSync(file('recovery.py')):null;
  const invocation=action==='recover'?[
    ' import os,fcntl,stat',
    ' repair=sys.stdin.buffer.read('+recovery.length+')',
    ' assert hashlib.sha256(repair).hexdigest().upper()=='+JSON.stringify(hash(recovery)),
    ' repairns={"__name__":"a1641_recovery"};exec(compile(repair,"A1.641-web-recovery","exec"),repairns)',
    ' fd=os.open(ns["LOCK"],os.O_WRONLY|os.O_NOFOLLOW)',
    ' with os.fdopen(fd,"w") as lock:',
    '  st=os.fstat(lock.fileno());assert stat.S_ISREG(st.st_mode) and st.st_uid==0 and st.st_nlink==1',
    '  fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)',
    '  repairns["run"](ns,json.loads(raw),'+JSON.stringify(seal)+')',
  ]:[' ns["dispatch"]('+JSON.stringify(action)+',raw,'+JSON.stringify(seal)+')'];
  const bootstrap=[
    'import sys,json,hashlib,base64',
    'script=sys.stdin.buffer.read('+script.length+')',
    'assert hashlib.sha256(script).hexdigest().upper()=='+JSON.stringify(hash(script)),
    'ns={"__name__":"a1641_host"};exec(compile(script,"A1.641-web-release","exec"),ns)',
    'raw=base64.b64decode('+JSON.stringify(raw.toString('base64'))+')',
    'try:',
    ...invocation,
    'except Exception as e:',
    ' print(json.dumps({"status":"FAIL","type":type(e).__name__,"diagnosis":str(e)[:220] if isinstance(e,(ValueError,RuntimeError)) else None}),flush=True);sys.exit(1)',
  ].join('\n');
  const {connection}=await import(pathToFileURL(helper));
  const transport=connection(bootstrap);
  const child=spawn(transport.executable,transport.args,{windowsHide:true,stdio:['pipe','pipe','pipe']});
  const closed=new Promise((ok,fail)=>{child.once('error',fail);child.once('close',(code,signal)=>ok({code,signal}));});
  let output='',stderrBytes=0;
  child.stdout.on('data',b=>{output+=b.toString();if(output.length>65536)child.kill();});
  child.stderr.on('data',b=>{stderrBytes+=b.length;});
  const timer=setTimeout(()=>child.kill(),15*60_000);
  async function* chunks(){yield script;if(recovery)yield recovery;if(action==='stage')for(const item of Object.values(spec.sites))yield* createReadStream(file(item.file));}
  let pipeFailure=false;
  try{await pipeline(Readable.from(chunks()),child.stdin);}catch{pipeFailure=true;}
  const {code,signal}=await closed;clearTimeout(timer);
  const rows=output.trim().split('\n').filter(Boolean).map(line=>{try{return JSON.parse(line);}catch{return {status:'UNKNOWN_REMOTE_RESULT'};}});
  const last=rows.at(-1)??{status:'UNKNOWN_REMOTE_RESULT'};
  const expected={preflight:'PASS_HOST_PREFLIGHT',stage:'STAGED',activate:'ACTIVE_VERIFIED',recover:'ACTIVE_VERIFIED',rollback:'ROLLED_BACK'}[action];
  const pass=code===0&&!signal&&!pipeFailure&&last.seal===seal&&(action==='status'||last.status===expected);
  const receipt={...last,phases:rows,action,seal,code,signal,stderrBytes,pipeFailure,at:new Date().toISOString()};
  let receiptName=action+'-'+(pass?'success':'result-'+Date.now())+'.json';
  if((action==='status'||action==='preflight')&&existsSync(file(receiptName)))receiptName=action+'-success-'+Date.now()+'.json';
  save(receiptName,receipt);
  console.log(JSON.stringify(receipt));if(!pass)process.exitCode=1;
}
