// Private sampler input is intentionally reduced to role-level numbers on output.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const roles = ['desktop', 'gateway', 'worker', 'connector', 'audio', 'detector', 'inference'];
const owned = new Set([...roles, 'webview']);
const valid = (n) => Number.isFinite(n) && n >= 0;
const lifetime = (p) => p.pid + '/' + p.started;

function index(frame) {
  if (!valid(frame.elapsed) || !valid(frame.busy)) throw Error('Invalid clock');
  const processes = new Map();
  for (const p of frame.processes) {
    if (
      !Number.isSafeInteger(p.pid) ||
      p.pid <= 0 ||
      !Number.isSafeInteger(p.started) ||
      p.started <= 0 ||
      processes.has(p.pid)
    )
      throw Error('Missing process identity or duplicate PID');
    processes.set(p.pid, p);
  }
  return processes;
}

function bind(roots, processes) {
  const identities = new Map();
  for (const [role, pids] of Object.entries(roots)) {
    if (![...roles, 'sampler', 'shared'].includes(role) || !Array.isArray(pids) || !pids.length)
      throw Error('Invalid role or empty PID list');
    for (const pid of pids) {
      const process = processes.get(pid);
      if (!process || identities.has(lifetime(process))) throw Error('Missing or repeated root');
      identities.set(lifetime(process), role);
    }
  }
  return identities;
}

// Persist previously observed ownership across a parent exit. Never attach an old
// child to a new process that happens to inherit its parent's PID.
function classify(processes, previous) {
  const result = new Map();
  const visiting = new Set();
  function find(p) {
    const id = lifetime(p);
    if (result.has(id)) return result.get(id);
    if (visiting.has(id)) return 'other';
    visiting.add(id);
    let role = previous.get(id);
    if (!role) {
      const parent = processes.get(p.parent);
      role = parent && parent.started <= p.started ? find(parent) : 'other';
      if (role === 'desktop' && p.webview) role = 'webview';
    }
    visiting.delete(id);
    result.set(id, role);
    return role;
  }
  for (const p of processes.values()) find(p);
  return result;
}

function sum(rows, select) {
  const values = rows.map(select);
  return values.length && values.every(valid) ? values.reduce((a, b) => a + b, 0) : null;
}

function busiest(rows) {
  const engines = new Map();
  for (const row of rows) {
    if (!row.gpu?.engines) continue;
    for (const [id, pct] of Object.entries(row.gpu.engines)) {
      if (!valid(pct)) return null;
      engines.set(id, (engines.get(id) ?? 0) + pct);
    }
  }
  return engines.size ? Math.max(...engines.values()) : null;
}

function interval(prev, next, before, after, owners, bindings) {
  const seconds = next.elapsed - prev.elapsed;
  if (seconds <= 0 || next.busy < prev.busy) throw Error('Non-monotonic clock');
  const busyCores = (next.busy - prev.busy) / seconds;
  const byRole = new Map();
  let arrivals = 0,
    missingCpu = 0,
    observed = 0;
  for (const p of after.values()) {
    const role = owners.get(lifetime(p));
    if (!byRole.has(role)) byRole.set(role, []);
    const rows = byRole.get(role);
    const old = before.get(p.pid);
    let cores = null;
    // Memory/GPU snapshots precede the process inventory and lack birth times.
    // Charge them only to lifetimes confirmed on both sides of that read.
    if (old?.started !== p.started) {
      arrivals++;
      rows.push({ cores, privateBytes: null, gpu: null });
      continue;
    }
    if (!valid(old.cpu) || !valid(p.cpu) || p.cpu < old.cpu) missingCpu++;
    else {
      cores = (p.cpu - old.cpu) / seconds;
      observed += cores;
    }
    rows.push({ ...p, cores });
  }
  const groups = {};
  const assigned = [];
  for (const [role, rows] of byRole) {
    const cpu = rows.filter((r) => r.cores !== null);
    const gpu = rows.filter((r) => valid(r.gpu?.dedicated) && valid(r.gpu?.shared));
    groups[role] = {
      count: rows.length,
      cpuProcesses: cpu.length,
      cores: sum(cpu, (r) => r.cores),
      privateProcesses: rows.filter((r) => valid(r.privateBytes)).length,
      privateBytes: sum(rows, (r) => r.privateBytes),
      gpuMemoryProcesses: gpu.length,
      gpuEngineProcesses: rows.filter((r) => Object.keys(r.gpu?.engines ?? {}).length).length,
      dedicatedBytes: sum(gpu, (r) => r.gpu.dedicated),
      sharedBytes: sum(gpu, (r) => r.gpu.shared),
      busiestEnginePct: busiest(rows),
    };
    if (owned.has(role)) assigned.push(...rows);
  }
  return {
    seconds,
    groups,
    busyCores,
    residualCores: busyCores - observed,
    ownedCores: sum(
      assigned.filter((r) => r.cores !== null),
      (r) => r.cores,
    ),
    ownedPrivateBytes: sum(assigned, (r) => r.privateBytes),
    ownedBusiestEnginePct: busiest(assigned),
    arrivals,
    departures: before.size - after.size + arrivals,
    missingCpu,
    missingRoots: [...bindings.keys()].filter((id) => !owners.has(id)).length,
    missingIdentities: (prev.skipped ?? 0) + (next.skipped ?? 0),
  };
}

export function attribute(roots, frames) {
  if (frames.length < 2) throw Error('Need at least two snapshots');
  let current = index(frames[0]);
  const bindings = bind(roots, current);
  let owners = classify(current, bindings);
  const intervals = [];
  for (let i = 1; i < frames.length; i++) {
    const next = index(frames[i]);
    owners = classify(next, owners);
    intervals.push(interval(frames[i - 1], frames[i], current, next, owners, bindings));
    current = next;
  }
  const samples = intervals.map((i) => i.ownedCores);
  const seconds = sum(intervals, (i) => i.seconds);
  return {
    seconds,
    unassigned: roles.filter((role) => !Object.hasOwn(roots, role)),
    ownedCores: samples.every(valid)
      ? {
          mean: sum(intervals, (i) => i.ownedCores * i.seconds) / seconds,
          min: Math.min(...samples),
          max: Math.max(...samples),
        }
      : null,
    intervals,
    limitation:
      'Observed lifetimes only. Verify short-lived helpers, missing counters and residuals with a private trace. No release verdict.',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [request, ...frames] = readFileSync(0, 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));
    if (frames.length !== request.intervals + 1) throw Error('Incomplete collection');
    console.log(JSON.stringify(attribute(request.roots, frames), null, 2));
  } catch {
    console.error(
      'Attribution failed. Check sampler output, root assignments, unique PIDs and monotonic counters.',
    );
    process.exitCode = 1;
  }
}
