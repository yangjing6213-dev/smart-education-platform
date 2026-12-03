import assert from 'node:assert/strict';
import { mkdtemp, realpath, lstat, rm } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createConnection } from 'node:net';

const children = new WeakMap(), profiles = new WeakMap();
const failure = (code, message) => Object.assign(new Error(message), { code });
const running = child => child.exitCode === null && child.signalCode === null;
async function bounded(promise, ms, code) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(failure(code, code)), ms);
    })]);
  } finally { clearTimeout(timer); }
}

// Register immediately after spawn, before readiness work can observe an exit.
// Only this exact object is retained; this helper never accepts a PID.
export function watchOwnedChild(child, label) {
  assert(child && typeof child.on === 'function' && typeof child.kill === 'function', 'An original ChildProcess object is required.');
  const stdout=child.stdout,stderr=child.stderr,stdio=child.stdio;
  const initialIpc=child.connected===true&&child.channel!==null&&typeof child.channel==='object';
  const outputs=[{fd:1,original:stdout,endObserved:false,closeObserved:false},{fd:2,original:stderr,endObserved:false,closeObserved:false}];
  const layoutEligible=initialIpc&&Array.isArray(stdio)&&stdio.length===4&&child.stdin===null&&stdio[0]===null&&stdio[3]===null&&stdout&&stderr&&stdout!==stderr&&stdio[1]===stdout&&stdio[2]===stderr&&outputs.every(row=>typeof row.original.once==='function'&&typeof row.original.on==='function');
  const state = { child, label, closed: false, resourceClosed:false, exitCode: null, signalCode: null, exitObserved:false, disconnectObserved:false, errors:[], proof:null };
  let resolveResource;
  state.completion = new Promise(resolveClosed => { resolveResource=resolveClosed; });
  function publicComposite() {
    if(state.resourceClosed||!layoutEligible||state.errors.length||!state.exitObserved||!state.disconnectObserved)return;
    const code=state.exitCode,signal=state.signalCode;
    if(!((Number.isInteger(code)&&signal===null)||(code===null&&typeof signal==='string'&&signal.length>0))||child.exitCode!==code||child.signalCode!==signal||child.connected!==false)return;
    const absence=child.channel===null?'NULL':child.channel===undefined?'UNDEFINED':null;
    const current=child.stdio;
    if(!absence||!Array.isArray(current)||current.length!==4||child.stdin!==null||current[0]!==null||current[3]!==null||child.stdout!==stdout||child.stderr!==stderr||current[1]!==stdout||current[2]!==stderr)return;
    if(!outputs.every(row=>row.endObserved&&row.closeObserved&&row.original.readableEnded===true&&row.original.closed===true&&row.original.destroyed===true))return;
    state.proof=Object.freeze({
      kind:'PUBLIC_IPC_COMPOSITE',closeEventObserved:false,
      publicLayout:Object.freeze({noParentStdinPipe:true,stdioSlots:4,distinctOriginalOutputPipes:true,originalOutputReferencesUnchanged:true,initialIpcChannelObjectObserved:true}),
      exit:Object.freeze({eventObserved:true,code,signal,publicFieldsMatch:true}),
      ipc:Object.freeze({disconnectEventObserved:true,connected:false,channelAbsence:absence}),
      stdio:Object.freeze(outputs.map(row=>Object.freeze({fd:row.fd,endEventObserved:true,closeEventObserved:true,readableEnded:true,closed:true,destroyed:true}))),
      errorCount:0,
    });
    state.resourceClosed=true;resolveResource();
  }
  child.on('error',error=>{state.errors.push(error);});
  child.once('exit',(code,signal)=>{state.exitObserved=true;state.exitCode=code;state.signalCode=signal;publicComposite();});
  child.once('disconnect',()=>{state.disconnectObserved=true;publicComposite();});
  for(const row of outputs)if(row.original&&typeof row.original.once==='function'&&typeof row.original.on==='function'){
    row.original.once('end',()=>{row.endObserved=true;publicComposite();});
    row.original.once('close',()=>{row.closeObserved=true;publicComposite();});
    row.original.on('error',error=>{state.errors.push(error);});
  }
  child.once('close', (code, signal) => {
    state.closed=true;state.resourceClosed=true;state.exitCode=code;state.signalCode=signal;
    state.proof=Object.freeze({kind:'CHILD_PROCESS_CLOSE_EVENT',closeEventObserved:true});resolveResource();
  });
  const owned = Object.freeze({
    get child() { return state.child; }, get closed() { return state.closed; },
    get exitCode() { return state.exitCode; }, get signalCode() { return state.signalCode; },
    get resourceClosed() { return state.resourceClosed; }, get closureProof() { return state.proof; },
  });
  children.set(owned, state);
  return owned;
}

export async function stopOwnedChild(owned, { graceMs = 4000, forceMs = 2000, disconnect = false } = {}) {
  if (owned === undefined || owned === null) return { status: 'NOT_CREATED' };
  assert(children.has(owned), 'Only a registered original child may be stopped.');
  const state = children.get(owned), { child } = state, errors = [];
  if (!state.resourceClosed) {
    if (running(child)) {
      try { if (disconnect && child.connected) child.disconnect(); else child.kill('SIGTERM'); }
      catch (error) { errors.push(error); }
    }
    try { await bounded(state.completion, graceMs, 'OWNED_CHILD_CLOSE_TIMEOUT'); }
    catch {
      // Never signal an object whose exit was already observed; stdio may still drain.
      if (running(child)) {
        try { child.kill('SIGKILL'); } catch (error) { errors.push(error); }
      }
      try { await bounded(state.completion, forceMs, 'OWNED_CHILD_CLOSE_TIMEOUT'); }
      catch (error) { errors.push(error); }
    }
  }
  for(const error of state.errors)if(!errors.includes(error))errors.push(error);
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Original child cleanup failed.');
  assert(state.resourceClosed, 'Original child resource closure was not proven.');
  return Object.freeze({ status: 'CLOSED', label: state.label, exitCode: state.exitCode, signalCode: state.signalCode,resourceClosed:true,closeEventObserved:state.closed,closureProof:state.proof });
}

export async function closePublicResource(resource, label, timeoutMs = 12000) {
  if (!resource) return { status: 'NOT_CREATED', label };
  assert.equal(typeof resource.close, 'function', 'A retained public close interface is required.');
  await bounded(Promise.resolve().then(() => resource.close()), timeoutMs, 'OWNED_PUBLIC_CLOSE_TIMEOUT');
  return { status: 'CLOSED', label };
}

const portIsClosed = port => new Promise((resolveClosed, reject) => {
  const socket = createConnection({ host: '127.0.0.1', port });
  socket.setTimeout(500);
  socket.once('connect', () => { socket.destroy(); resolveClosed(false); });
  socket.once('timeout', () => { socket.destroy(); reject(failure('OWNED_PORT_UNKNOWN', 'Owned port state timed out.')); });
  socket.once('error', error => { socket.destroy(); if (error.code === 'ECONNREFUSED') resolveClosed(true); else reject(error); });
});
export async function assertLoopbackClosed(origin, probe = portIsClosed, sleep = delay) {
  const url = new URL(origin);
  assert(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.origin === origin && url.port && !url.username && !url.password, 'Only an exact owned loopback origin may be checked.');
  for (let attempt = 0; attempt < 10; attempt++) {
    if (await probe(Number(url.port))) return;
    if (attempt < 9) await sleep(100);
  }
  throw failure('OWNED_PORT_REMAINS', 'Owned loopback port remains reachable.');
}

// Continue closing independent owned resources and retain every error, including
// an earlier test-body failure passed by a try/finally caller.
export async function cleanupOwned(steps, primaryError) {
  const errors = primaryError ? [primaryError] : [];
  for (const step of steps) { try { await step(); } catch (error) { errors.push(error); } }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Test body and/or owned cleanup failed.', { cause: primaryError });
}

export async function createOwnedProfile(root, prefix, io = { mkdtemp, realpath, lstat, rm, delay }) {
  assert(isAbsolute(root) && prefix && basename(prefix) === prefix, 'An absolute profile root and a single prefix are required.');
  const parent = await io.realpath(resolve(root));
  const path = await io.mkdtemp(join(parent, prefix));
  assert(isAbsolute(path) && dirname(path) === parent && basename(path).startsWith(prefix) && basename(path).length > prefix.length, 'Unexpected created profile directory.');
  const owned = Object.freeze({ path }); profiles.set(owned, { parent, path, io }); return owned;
}

export async function removeOwnedProfile(owned, closeProven) {
  assert(profiles.has(owned), 'Only a registered profile may be removed.');
  assert.equal(closeProven, true, 'The profile owner is not proven closed.');
  const { parent, path, io } = profiles.get(owned);
  assert.equal(await io.realpath(parent), parent, 'Profile parent changed.');
  for (let attempt = 0; attempt <= 3; attempt++) {
    try {
      let info;
      try { info = await io.lstat(path); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
      assert(info.isDirectory() && !info.isSymbolicLink(), 'The created profile directory was replaced.');
      assert.equal(await io.realpath(path), path, 'The profile directory moved.');
      await io.rm(path, { recursive: true, force: false, maxRetries: 0 });
      break;
    } catch (error) {
      if (!['EBUSY', 'EPERM', 'ENOTEMPTY'].includes(error.code) || attempt === 3) throw error;
      await io.delay(200 * (attempt + 1));
    }
  }
  try { await io.lstat(path); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
  throw failure('OWNED_PROFILE_REMAINS', 'The exact created profile remains after cleanup.');
}
