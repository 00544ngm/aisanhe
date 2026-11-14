const bases = (process.env.LOAD_BASES || 'http://127.0.0.1:3200').split(',').map((value) => value.trim()).filter(Boolean);
const total = Math.max(1, Number(process.env.LOAD_TOTAL || 200));
const concurrency = Math.max(1, Number(process.env.LOAD_CONCURRENCY || 20));
let next = 0;
const durations = [];
const failures = [];
const startedAt = performance.now();

async function worker() {
  while (true) {
    const index = next++;
    if (index >= total) return;
    const base = bases[index % bases.length];
    const path = index % 2 ? '/api/health' : '/api/ready';
    const started = performance.now();
    try {
      const response = await fetch(base + path, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) failures.push({ base, path, status: response.status });
      await response.arrayBuffer();
    } catch (error) {
      failures.push({ base, path, error: error?.message || String(error) });
    }
    durations.push(performance.now() - started);
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));
durations.sort((a, b) => a - b);
const elapsed = performance.now() - startedAt;
const percentile = (ratio) => durations[Math.min(durations.length - 1, Math.floor(durations.length * ratio))] || 0;
const result = {
  ok: failures.length === 0,
  total,
  concurrency,
  instances: bases.length,
  elapsedMs: Math.round(elapsed),
  requestsPerSecond: Math.round(total / (elapsed / 1000)),
  p50Ms: Math.round(percentile(0.5)),
  p95Ms: Math.round(percentile(0.95)),
  p99Ms: Math.round(percentile(0.99)),
  failures,
};
console.log(JSON.stringify(result));
if (failures.length) process.exitCode = 1;
