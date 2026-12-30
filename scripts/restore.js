// Usage (bot stopped): npm run restore -- tickets-<date>.db
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

try { process.loadEnvFile(path.join(__dirname, '../.env')); } catch {}
const target = path.resolve(__dirname, '..', process.env.DB_PATH || 'database/tickets.db');
const name = path.basename(process.argv[2] || '');
const source = path.join(path.dirname(target), 'backups', name);
if (!name || !fs.existsSync(source)) {
  console.error('Backup not found. Pass a file name from database/backups.');
  process.exit(1);
}
const check = new DatabaseSync(source, { readOnly: true });
const ok = check.prepare('PRAGMA integrity_check').get().integrity_check === 'ok';
check.close();
if (!ok) { console.error('Backup is damaged, nothing changed.'); process.exit(1); }
if (fs.existsSync(target)) fs.copyFileSync(target, `${target}.before-restore`);
for (const extra of ['-wal', '-shm']) fs.rmSync(target + extra, { force: true });
fs.copyFileSync(source, target);
console.log('Restored. Start the bot again.');
