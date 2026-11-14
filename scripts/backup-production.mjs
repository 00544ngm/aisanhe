import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const urlText = process.env.DATABASE_URL;
if (!urlText) throw new Error('DATABASE_URL is required');
const url = new URL(urlText);
const database = url.pathname.replace(/^\//, '');
if (!database) throw new Error('DATABASE_URL must include a database name');

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupRoot = path.join(ROOT, 'var', 'backups', 'production');
const target = path.join(backupRoot, `production-${stamp}`);
fs.mkdirSync(target, { recursive: true });
let completed = false;
process.on('exit', () => {
  if (!completed) fs.rmSync(target, { recursive: true, force: true });
});

function run(command, args, env = process.env, cwd = ROOT) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    child.on('error', reject);
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`${path.basename(command)} exited ${code}: ${stderr}`)));
  });
}

const pgBin = process.env.PG_BIN || 'D:\\wangpai\\.tools\\postgresql-17.11\\pgsql\\bin';
const pgDump = path.join(pgBin, process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump');
const pgRestore = path.join(pgBin, process.platform === 'win32' ? 'pg_restore.exe' : 'pg_restore');
const databaseEnv = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || '5432',
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: database,
};
const dumpFile = path.join(target, 'database.dump');
await run(pgDump, ['--format=custom', '--no-owner', '--file', dumpFile], databaseEnv);
await run(pgRestore, ['--list', dumpFile], databaseEnv);

const mediaArchive = path.join(target, 'media.tar.gz');
const mediaRoot = path.join(ROOT, 'apps', 'var');
const mediaArgs = ['--force-local', '-czf', mediaArchive];
for (const name of ['uploads', 'media-cache']) {
  if (fs.existsSync(path.join(mediaRoot, name))) mediaArgs.push(name);
}
if (mediaArgs.length > 3) await run('tar', mediaArgs, process.env, mediaRoot);
await run('tar', ['--force-local', '-tzf', mediaArchive], process.env, mediaRoot);

const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const manifest = {
  createdAt: new Date().toISOString(),
  database: { file: 'database.dump', bytes: fs.statSync(dumpFile).size, sha256: hash(dumpFile), verified: true },
  media: { file: 'media.tar.gz', bytes: fs.statSync(mediaArchive).size, sha256: hash(mediaArchive), verified: true },
};
fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(manifest, null, 2));

const generations = fs.readdirSync(backupRoot)
  .filter((name) => /^production-/.test(name))
  .sort()
  .reverse();
for (const stale of generations.slice(7)) fs.rmSync(path.join(backupRoot, stale), { recursive: true, force: true });
completed = true;
console.log(`Production backup verified: ${target}`);
