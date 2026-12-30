const fs = require('node:fs');
const path = require('node:path');
const { db, DB_PATH, config } = require('../database/db');

const DIR = path.join(path.dirname(DB_PATH), 'backups');
const list = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.db')).sort().reverse() : []);

function create() {
  fs.mkdirSync(DIR, { recursive: true });
  const name = `tickets-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
  db.prepare('VACUUM INTO ?').run(path.join(DIR, name));
  for (const old of list().slice(config.limits.backupsToKeep)) fs.unlinkSync(path.join(DIR, old));
  return name;
}

module.exports = { create, list, DIR };
