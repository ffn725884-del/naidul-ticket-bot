const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../../config/default');

const ROOT = path.join(__dirname, '../..');
const DB_PATH = path.resolve(ROOT, process.env.DB_PATH || 'database/tickets.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS guilds (
  guild_id TEXT PRIMARY KEY, log_channel TEXT, parent_category TEXT, staff_role TEXT,
  max_open INTEGER, cooldown INTEGER, inactive_hours INTEGER, counter INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS teams (
  guild_id TEXT, name TEXT, role_id TEXT NOT NULL, PRIMARY KEY (guild_id, name));
CREATE TABLE IF NOT EXISTS categories (
  guild_id TEXT, key TEXT, label TEXT NOT NULL, emoji TEXT, questions TEXT NOT NULL,
  team TEXT, welcome TEXT, enabled INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (guild_id, key));
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY, guild_id TEXT NOT NULL, number INTEGER NOT NULL, channel_id TEXT UNIQUE,
  owner_id TEXT NOT NULL, category TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal', claimed_by TEXT, answers TEXT,
  created_at INTEGER NOT NULL, closed_at INTEGER, first_response_at INTEGER,
  last_activity INTEGER NOT NULL, reminded_at INTEGER, transcript TEXT, rating INTEGER,
  UNIQUE (guild_id, number));
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY, ticket_id INTEGER REFERENCES tickets(id), author_id TEXT, body TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY, ticket_id INTEGER REFERENCES tickets(id), actor_id TEXT, action TEXT,
  detail TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS staff_messages (
  ticket_id INTEGER REFERENCES tickets(id), staff_id TEXT, count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ticket_id, staff_id));
CREATE TABLE IF NOT EXISTS blacklist (
  guild_id TEXT, user_id TEXT, reason TEXT, by_id TEXT, created_at INTEGER, PRIMARY KEY (guild_id, user_id));
CREATE TABLE IF NOT EXISTS appeals (
  id INTEGER PRIMARY KEY, guild_id TEXT, user_id TEXT, body TEXT,
  status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER);
`);

module.exports = { db, DB_PATH, ROOT, config };
