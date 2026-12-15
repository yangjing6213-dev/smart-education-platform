/* global AbortSignal, queueMicrotask */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { resolve, join } from 'node:path';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { watchOwnedChild, stopOwnedChild, closePublicResource, cleanupOwned, createOwnedProfile, removeOwnedProfile, assertLoopbackClosed } from './owned-local-lifecycle.mjs';

function child() {
  const value = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null, signals: [] });
  value.kill = signal => { value.signals.push(signal); return true; };
  value.finish = (code = null, signal = 'SIGTERM') => {
    value.exitCode = code; value.signalCode = signal;
    value.emit('exit', code, signal); value.emit('close', code, signal);
  };
  return value;
}

test('close observed before teardown is retained without a later signal', async () => {
  const original = child(), owned = watchOwnedChild(original, 'early');
  original.finish(0, null);
  assert.equal((await stopOwnedChild(owned)).status, 'CLOSED');
  assert.deepEqual(original.signals, []);
});
test('signalCode prevents signalling an exited original while its close drains', async () => {
  const original = child(), owned = watchOwnedChild(original, 'signalled');
  original.signalCode = 'SIGTERM'; original.emit('exit', null, 'SIGTERM');
  queueMicrotask(() => original.emit('close', null, 'SIGTERM'));
  assert.equal((await stopOwnedChild(owned)).signalCode, 'SIGTERM');
  assert.deepEqual(original.signals, []);
});
test('exit without actual close fails and never signals the exited object', async () => {
  const original = child(), owned = watchOwnedChild(original, 'stdio');
  original.signalCode = 'SIGTERM'; original.emit('exit', null, 'SIGTERM');
  await assert.rejects(stopOwnedChild(owned, { graceMs: 1, forceMs: 1 }), { code: 'OWNED_CHILD_CLOSE_TIMEOUT' });
  assert.deepEqual(original.signals, []);
});
test('timeout only signals the retained object and still fails without close', async () => {
  const original = child(), unrelated = child(), owned = watchOwnedChild(original, 'timeout');
  await assert.rejects(stopOwnedChild(owned, { graceMs: 1, forceMs: 1 }), { code: 'OWNED_CHILD_CLOSE_TIMEOUT' });
  assert.deepEqual(original.signals, ['SIGTERM', 'SIGKILL']);
  assert.deepEqual(unrelated.signals, []);
});
test('a successful signal request is not proof of process close', async () => {
  const original = child(), owned = watchOwnedChild(original, 'signal-only');
  original.kill = signal => { original.signals.push(signal); original.signalCode = signal; return true; };
  await assert.rejects(stopOwnedChild(owned, { graceMs: 1, forceMs: 1 }), { code: 'OWNED_CHILD_CLOSE_TIMEOUT' });
});
test('plain PIDs and unregistered replacements cannot be stopped', async () => {
  await assert.rejects(stopOwnedChild(1234), /registered original child/);
  await assert.rejects(stopOwnedChild({ child: child() }), /registered original child/);
});
test('a registered wrapper cannot replace its original child or forge close proof', async () => {
  const original = child(), replacement = child(), owned = watchOwnedChild(original, 'immutable');
  assert.throws(() => { owned.child = replacement; }, TypeError);
  assert.throws(() => { owned.closed = true; }, TypeError);
  original.kill = signal => { original.signals.push(signal); queueMicrotask(() => original.finish(null, signal)); return true; };
  await stopOwnedChild(owned);
  assert.deepEqual(original.signals, ['SIGTERM']); assert.deepEqual(replacement.signals, []);
});
test('normal original-object stop waits for close and is idempotent', async () => {
  const original = child(), owned = watchOwnedChild(original, 'normal');
  original.kill = signal => { original.signals.push(signal); queueMicrotask(() => original.finish(null, signal)); return true; };
  assert.equal((await stopOwnedChild(owned)).status, 'CLOSED');
  await stopOwnedChild(owned);
  assert.deepEqual(original.signals, ['SIGTERM']);
});
test('original child error is retained even when a failed signal is followed by close', async () => {
  const original = child(), owned = watchOwnedChild(original, 'error-after-signal');
  const failure = Object.assign(new Error('retained original error'), { code: 'EPERM' });
  original.kill = () => { original.emit('error', failure); queueMicrotask(() => original.finish(1, null)); return false; };
  await assert.rejects(stopOwnedChild(owned), error => error === failure);
});
test('public close retains receiver and a rejecting or stalled close remains failure', async () => {
  const browser = { count: 0, async close() { this.count++; } };
  await closePublicResource(browser, 'browser'); assert.equal(browser.count, 1);
  await assert.rejects(closePublicResource({ close: async () => { throw new Error('CDP_CLOSED'); } }, 'browser'), /CDP_CLOSED/);
  await assert.rejects(closePublicResource({ close: () => new Promise(() => {}) }, 'browser', 1), { code: 'OWNED_PUBLIC_CLOSE_TIMEOUT' });
});
test('body failure and every cleanup error are preserved while all steps run', async () => {
  const body = new Error('BODY'), first = new Error('FIRST'), last = new Error('LAST'), visits = [];
  await assert.rejects(cleanupOwned([
    async () => { visits.push(1); throw first; }, async () => { visits.push(2); }, async () => { visits.push(3); throw last; },
  ], body), error => error instanceof AggregateError && error.errors[0] === body && error.errors[1] === first && error.errors[2] === last);
  assert.deepEqual(visits, [1, 2, 3]);
  await assert.rejects(cleanupOwned([], body), error => error === body);
});

function profileIo({ busy = 0, symlink = false } = {}) {
  const root = resolve('C:/synthetic-owned-profile'), path = join(root, 'case-unique');
  let exists = true; const removes = [], delays = [];
  return { root, path, removes, delays, io: {
    mkdtemp: async prefix => { assert.equal(prefix, join(root, 'case-')); return path; },
    realpath: async value => value,
    lstat: async () => { if (!exists) throw Object.assign(new Error('absent'), { code: 'ENOENT' }); return { isDirectory: () => true, isSymbolicLink: () => symlink }; },
    rm: async (value, options) => { removes.push({ value, options }); if (busy-- > 0) throw Object.assign(new Error('locked'), { code: 'EBUSY' }); exists = false; },
    delay: async ms => { delays.push(ms); },
  } };
}
test('profile deletion requires exact created ownership and completed close', async () => {
  const fake = profileIo(), profile = await createOwnedProfile(fake.root, 'case-', fake.io);
  await assert.rejects(removeOwnedProfile(profile, false), /not proven closed/);
  await assert.rejects(removeOwnedProfile({ path: fake.path }, true), /registered profile/);
  assert.equal(fake.removes.length, 0);
  await removeOwnedProfile(profile, true); assert.equal(fake.removes[0].value, fake.path);
});
test('transient EBUSY has bounded retries and verifies actual removal', async () => {
  const fake = profileIo({ busy: 2 }), profile = await createOwnedProfile(fake.root, 'case-', fake.io);
  await removeOwnedProfile(profile, true);
  assert.equal(fake.removes.length, 3); assert.deepEqual(fake.delays, [200, 400]);
});
test('persistent EBUSY remains a failure after three bounded retries', async () => {
  const fake = profileIo({ busy: 10 }), profile = await createOwnedProfile(fake.root, 'case-', fake.io);
  await assert.rejects(removeOwnedProfile(profile, true), { code: 'EBUSY' });
  assert.equal(fake.removes.length, 4); assert.deepEqual(fake.delays, [200, 400, 600]);
});
test('a replaced symlink profile is never recursively removed', async () => {
  const fake = profileIo({ symlink: true }), profile = await createOwnedProfile(fake.root, 'case-', fake.io);
  await assert.rejects(removeOwnedProfile(profile, true), /profile directory/);
  assert.equal(fake.removes.length, 0);
});
test('port evidence rejects unknown errors, live listeners, and non-loopback origins', async () => {
  await assertLoopbackClosed('http://127.0.0.1:58001', async () => true);
  await assert.rejects(assertLoopbackClosed('http://127.0.0.1:58001', async () => false, async () => {}), { code: 'OWNED_PORT_REMAINS' });
  await assert.rejects(assertLoopbackClosed('http://127.0.0.1:58001', async () => { throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); }), { code: 'ETIMEDOUT' });
  await assert.rejects(assertLoopbackClosed('http://example.test:58001', async () => true), /loopback/);
});
test('actual workbench startup registers teardown before readiness and retains its error', async () => {
  const source = await readFile(new URL('../user-web-next-staff-workbench.spec.mjs', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('async function startBrowser('), source.indexOf('\nasync function enterCredentials('));
  const original = child(); original.stdout = new EventEmitter(); original.stderr = new EventEmitter();
  original.kill = signal => { original.signals.push(signal); queueMicrotask(() => original.finish(null, signal)); return true; };
  const readinessError = new Error('READINESS_FAILED'), hooks = [], ports = [];
  const startOrganizationFixture = async (t, options) => {
    assert.equal(typeof t.after, 'function');
    assert.deepEqual(options, { memberApi: 'http://127.0.0.1:58012', features: ['core', 'attendance'] });
    return { origin: 'http://127.0.0.1:58013' };
  };
  const dependencies = { startOrganizationFixture, resolve, join, access: async () => {}, repositoryRoot: resolve('C:/synthetic-owned-workspace'), process: { execPath: 'node', env: { USER_WEB_BROWSER: 'synthetic-browser' } }, freePort: async () => 58011, spawn: () => original, watchOwnedChild, stopOwnedChild, closePublicResource, cleanupOwned, createOwnedProfile, removeOwnedProfile, assertLoopbackClosed: async origin => { ports.push(origin); }, tmpdir: () => resolve('C:/synthetic-owned-profile'), waitForHttp: async () => { assert.equal(hooks.length, 1); throw readinessError; }, assert };
  const start = Function(...Object.keys(dependencies), body + '\nreturn startBrowser;')(...Object.values(dependencies));
  await assert.rejects(start({ after: callback => hooks.push(callback) }, 'http://127.0.0.1:58012'), error => error === readinessError);
  await hooks[0]();
  assert.deepEqual(original.signals, ['SIGTERM']); assert.deepEqual(ports, ['http://127.0.0.1:58011']);
});
test('actual IPC wrapper closes its own worker and reports service cleanup failure', async () => {
  const source = await readFile(new URL('../../../scripts/start-next-admin-local.mjs', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export async function startNextAdminLocal('), source.indexOf('\nasync function main()')).replace('export ', '').replaceAll('import.meta.url', JSON.stringify(pathToFileURL(resolve('C:/synthetic-owned-workspace/scripts/start-next-admin-local.mjs')).href));
  const original = child(); original.stdout = { resume() {} }; original.stderr = { resume() {} }; original.connected = true;
  let disconnected = 0;
  original.disconnect = () => { disconnected++; original.connected = false; queueMicrotask(() => original.finish(0, null)); };
  const serviceError = new Error('SERVICE_CLOSE_FAILED');
  const server = () => Object.assign(new EventEmitter(), { listen() { queueMicrotask(() => this.emit('listening')); }, address: () => ({ port: 58021 }), close: callback => callback() });
  const dependencies = { createServer: server, once, resolve, root: resolve('C:/synthetic-owned-workspace'), servicePort: 4319, process: { execPath: 'node', env: {}, exitCode: undefined }, pathToFileURL, fileURLToPath, spawn: () => original, watchOwnedChild, stopOwnedChild, assertLoopbackClosed: async () => {}, cleanupOwned, fetch: async () => ({ ok: true, body: { cancel: async () => {} } }), AbortSignal, delay: async () => {}, validateOrigin: () => {} };
  const start = Function(...Object.keys(dependencies), body + '\nreturn startNextAdminLocal;')(...Object.values(dependencies));
  const app = await start({ buildLocalSyntheticServer: async () => ({ start: async () => 'http://127.0.0.1:4319', close: async () => { throw serviceError; } }) });
  await assert.rejects(app.close(), error => error === serviceError);
  assert.equal((await app.closed).status, 'FAIL');
  assert.equal(disconnected, 1); assert.deepEqual(original.signals, []);
});
test('actual public worker accepts only its two canonical app roots', async () => {
  const source = await readFile(new URL('../../../scripts/start-next-admin-local.mjs', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export async function ownedNextWorkerCli('), source.indexOf('\nexport async function startNextAdminLocal(')).replace('export ', '');
  const root = resolve('C:/synthetic-owned-workspace');
  const worker = Function('resolve', 'root', 'realpath', body + '\nreturn ownedNextWorkerCli;')(resolve, root, async value => value);
  for (const relative of ['apps/admin-web', 'artifacts/rc-a1652/run/web-workspace/apps/admin-web'])
    assert.equal(await worker(resolve(root, relative)), resolve(root, relative, 'node_modules/next/dist/bin/next'));
  await assert.rejects(worker(resolve(root, 'apps/user-web')), /two declared/);
  await assert.rejects(worker(resolve(root, '../other/apps/admin-web')), /two declared/);
  await assert.rejects(worker(resolve(root, 'apps/admin-web'), async value => value === root ? root : resolve('C:/redirected')), /redirected ancestor/);
});

// Minimum public-event projection of the immutable single-child diagnostic.
// Source SHA e3e58c22b3b5759c9b6c4b32bbb287dd78c2ef30cffaa3e95385a96b5703bb89.
// The old trace has channelPresent:false, not an exact null/undefined value.
// Both exact absence values below are explicit fixture assumptions, not raw data.
const ipcPublicTrace = [
  ['parent-ipc-disconnect',91.6815,null,false,false,false,false,false,false],
  ['stdout-end',101.7502,null,true,false,false,false,false,false],
  ['stdout-close',102.4135,null,true,true,true,false,false,false],
  ['stderr-end',103.1185,null,true,true,true,true,false,false],
  ['stderr-close',103.5152,null,true,true,true,true,true,true],
  ['child-exit',104.8925,0,true,true,true,true,true,true],
];
function ipcFixture(configure = () => {}, channelAfter) {
  if(arguments.length<2)channelAfter=null;
  const original=child();
  const pipe=()=>Object.assign(new EventEmitter(),{readableEnded:false,closed:false,destroyed:false});
  const stdout=pipe(),stderr=pipe(),channel={};
  Object.assign(original,{stdin:null,stdout,stderr,stdio:[null,stdout,stderr,null],connected:true,channel});
  configure(original);
  const owned=watchOwnedChild(original,'public-ipc-composite');
  let aggregateEvents=0;original.on('close',()=>aggregateEvents++);
  return {original,owned,stdout,stderr,get aggregateEvents(){return aggregateEvents;},
    replay({skip=new Set(),patch=()=>{}}={}){
      for(const[kind,,code,outEnd,outClose,outDestroyed,errEnd,errClose,errDestroyed]of ipcPublicTrace){
        original.exitCode=code;original.signalCode=null;original.connected=false;original.channel=channelAfter;
        Object.assign(stdout,{readableEnded:outEnd,closed:outClose,destroyed:outDestroyed});
        Object.assign(stderr,{readableEnded:errEnd,closed:errClose,destroyed:errDestroyed});patch(this,kind);
        if(skip.has(kind))continue;
        if(kind==='parent-ipc-disconnect')original.emit('disconnect');
        else if(kind==='child-exit')original.emit('exit',0,null);
        else (kind.startsWith('stdout')?stdout:stderr).emit(kind.endsWith('-end')?'end':'close');
      }
    },
  };
}
for(const[absence,value]of [['NULL',null],['UNDEFINED',undefined]])test(`actual public trace completes only resource proof with ${absence} IPC absence`,async()=>{
  const fixture=ipcFixture(undefined,value);fixture.replay();
  const result=await stopOwnedChild(fixture.owned,{graceMs:1,forceMs:1});
  assert.equal(result.status,'CLOSED');assert.equal(result.resourceClosed,true);
  assert.equal(fixture.owned.resourceClosed,true);assert.equal(fixture.owned.closed,false);
  assert.equal(result.closeEventObserved,false);assert.equal(result.closureProof.kind,'PUBLIC_IPC_COMPOSITE');
  assert.equal(result.closureProof.ipc.channelAbsence,absence);
  assert.equal(fixture.aggregateEvents,0);assert.deepEqual(fixture.original.signals,[]);
  assert(Object.isFrozen(result.closureProof)&&Object.isFrozen(result.closureProof.stdio)&&result.closureProof.stdio.every(Object.isFrozen));
  assert.throws(()=>{fixture.owned.resourceClosed=true;},TypeError);
  assert.throws(()=>{result.closureProof.ipc.channelAbsence='FORGED';},TypeError);
  const plain=JSON.stringify(result.closureProof);assert(!plain.includes('EventEmitter'));
  const checkPlain=value=>{if(value===null||typeof value!=='object'){assert.notEqual(typeof value,'function');return;}assert(value!==fixture.original&&value!==fixture.stdout&&value!==fixture.stderr);assert(Array.isArray(value)||Object.getPrototypeOf(value)===Object.prototype);for(const field of Object.values(value))checkPlain(field);};checkPlain(result.closureProof);
});
for(const missing of ['child-exit','parent-ipc-disconnect','stdout-end','stdout-close','stderr-end','stderr-close'])test(`IPC composite rejects missing actual ${missing} event even with closed public fields`,async()=>{
  const fixture=ipcFixture();fixture.replay({skip:new Set([missing])});
  await assert.rejects(stopOwnedChild(fixture.owned,{graceMs:1,forceMs:1}),{code:'OWNED_CHILD_CLOSE_TIMEOUT'});
  assert.notEqual(fixture.owned.resourceClosed,true);
});
for(const[name,configure,patch]of[
  ['no initial IPC object',value=>{value.channel=undefined;},()=>{}],
  ['IPC was not connected when registered',value=>{value.connected=false;},()=>{}],
  ['initial IPC is falsey instead of an object',value=>{value.channel=0;},()=>{}],
  ['original stdio layout is not four slots',value=>{value.stdio.pop();},()=>{}],
  ['parent-owned stdin pipe',value=>{value.stdin=new EventEmitter();value.stdio[0]=value.stdin;},()=>{}],
  ['stdout and stderr are the same original object',value=>{value.stderr=value.stdout;value.stdio[2]=value.stdout;},()=>{}],
  ['exit fields differ from the actual exit event',()=>{},fixture=>{fixture.original.exitCode=7;}],
  ['IPC remains connected',()=>{},fixture=>{fixture.original.connected=true;}],
  ['channel false is not null or undefined',()=>{},fixture=>{fixture.original.channel=false;}],
  ['channel zero is not null or undefined',()=>{},fixture=>{fixture.original.channel=0;}],
  ['empty channel string is not null or undefined',()=>{},fixture=>{fixture.original.channel='';}],
  ['original stdout is not publicly closed',()=>{},fixture=>{fixture.stdout.closed=false;}],
  ['original stderr is not publicly ended',()=>{},fixture=>{fixture.stderr.readableEnded=false;}],
  ['original stderr is not destroyed',()=>{},fixture=>{fixture.stderr.destroyed=false;}],
])test(`IPC composite rejects ${name}`,async()=>{
  const fixture=ipcFixture(configure);fixture.replay({patch});
  await assert.rejects(stopOwnedChild(fixture.owned,{graceMs:1,forceMs:1}),{code:'OWNED_CHILD_CLOSE_TIMEOUT'});
});
test('IPC composite rejects replacing an original public pipe reference',async()=>{
  const fixture=ipcFixture();fixture.original.stdout=new EventEmitter();fixture.replay();
  await assert.rejects(stopOwnedChild(fixture.owned,{graceMs:1,forceMs:1}),{code:'OWNED_CHILD_CLOSE_TIMEOUT'});
});
for(const source of ['child','stdout','stderr'])test(`IPC composite preserves every ${source} error instead of accepting a resource proof`,async()=>{
  const fixture=ipcFixture(),failure=new Error('ORIGINAL_'+source+'_ERROR');
  (source==='child'?fixture.original:fixture[source]).emit('error',failure);fixture.replay();
  await assert.rejects(stopOwnedChild(fixture.owned,{graceMs:1,forceMs:1}),error=>error===failure||error.errors?.includes(failure));
  assert.notEqual(fixture.owned.resourceClosed,true);
});
test('a later real aggregate event does not rewrite the earlier frozen composite proof',async()=>{
  const fixture=ipcFixture();fixture.replay();const first=await stopOwnedChild(fixture.owned,{graceMs:1,forceMs:1});
  assert.equal(fixture.aggregateEvents,0);assert.equal(fixture.owned.closed,false);
  fixture.original.emit('close',0,null);
  const later=await stopOwnedChild(fixture.owned);
  assert.equal(fixture.aggregateEvents,1);assert.equal(fixture.owned.closed,true);
  assert.equal(later.closureProof.kind,'CHILD_PROCESS_CLOSE_EVENT');assert.equal(later.closeEventObserved,true);
  assert.equal(first.closureProof.kind,'PUBLIC_IPC_COMPOSITE');assert.equal(first.closureProof.closeEventObserved,false);
});
