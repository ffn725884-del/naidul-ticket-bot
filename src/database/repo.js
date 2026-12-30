// All SQL lives here and uses bound parameters only.
const { db, config } = require('./db');

const one = (sql, ...a) => db.prepare(sql).get(...a);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const now = () => Date.now();

function guild(guildId) {
  let row = one('SELECT * FROM guilds WHERE guild_id=?', guildId);
  if (!row) {
    run('INSERT INTO guilds (guild_id) VALUES (?)', guildId);
    for (const c of config.categories) saveCategory(guildId, c);
    row = one('SELECT * FROM guilds WHERE guild_id=?', guildId);
  }
  return {
    ...row,
    max_open: row.max_open ?? config.limits.maxOpenPerUser,
    cooldown: row.cooldown ?? config.limits.cooldownSeconds,
    inactive_hours: row.inactive_hours ?? config.limits.inactiveHours,
  };
}

const SETTINGS = ['log_channel', 'parent_category', 'staff_role', 'max_open', 'cooldown', 'inactive_hours'];
function setSetting(guildId, key, value) {
  if (!SETTINGS.includes(key)) throw new Error('Unknown setting');
  guild(guildId);
  run(`UPDATE guilds SET ${key}=? WHERE guild_id=?`, value, guildId);
}

function saveCategory(guildId, c) {
  run(`INSERT INTO categories (guild_id,key,label,emoji,questions,team,welcome,enabled) VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT (guild_id,key) DO UPDATE SET label=excluded.label, emoji=excluded.emoji,
       questions=excluded.questions, team=excluded.team, welcome=excluded.welcome, enabled=excluded.enabled`,
    guildId, c.key, c.label, c.emoji || '🎫', JSON.stringify(c.questions), c.team || null,
    c.welcome || null, c.enabled === false ? 0 : 1);
}
const parse = (c) => c && { ...c, questions: JSON.parse(c.questions) };
const category = (g, key) => parse(one('SELECT * FROM categories WHERE guild_id=? AND key=?', g, key));
const categories = (g, includeOff = false) => {
  guild(g);
  return all('SELECT * FROM categories WHERE guild_id=? AND enabled>=? ORDER BY rowid', g, includeOff ? 0 : 1).map(parse);
};

const teams = (g) => all('SELECT * FROM teams WHERE guild_id=?', g);
const saveTeam = (g, name, roleId) => run(
  'INSERT INTO teams VALUES (?,?,?) ON CONFLICT (guild_id,name) DO UPDATE SET role_id=excluded.role_id', g, name, roleId);

const ticket = (id) => one('SELECT * FROM tickets WHERE id=?', id);
const byChannel = (channelId) => one("SELECT * FROM tickets WHERE channel_id=? AND status!='deleted'", channelId);
const openCount = (g, u) => one("SELECT COUNT(*) n FROM tickets WHERE guild_id=? AND owner_id=? AND status='open'", g, u).n;
const openIn = (g, u, cat) => one("SELECT * FROM tickets WHERE guild_id=? AND owner_id=? AND category=? AND status='open'", g, u, cat);
const lastCreated = (g, u) => one('SELECT MAX(created_at) t FROM tickets WHERE guild_id=? AND owner_id=?', g, u).t || 0;

function createTicket(g, owner, cat, answers) {
  guild(g);
  const number = one('UPDATE guilds SET counter=counter+1 WHERE guild_id=? RETURNING counter', g).counter;
  const t = now();
  const res = run(`INSERT INTO tickets (guild_id,number,owner_id,category,answers,created_at,last_activity)
                   VALUES (?,?,?,?,?,?,?)`, g, number, owner, cat, JSON.stringify(answers), t, t);
  return ticket(res.lastInsertRowid);
}

const FIELDS = ['channel_id', 'status', 'priority', 'claimed_by', 'closed_at', 'first_response_at',
  'last_activity', 'reminded_at', 'transcript', 'rating'];
function update(id, patch) {
  const keys = Object.keys(patch);
  if (!keys.every((k) => FIELDS.includes(k))) throw new Error('Unknown ticket field');
  run(`UPDATE tickets SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`, ...keys.map((k) => patch[k]), id);
  return ticket(id);
}
const removeFailed = (id) => run('DELETE FROM tickets WHERE id=?', id);

const log = (ticketId, actor, action, detail = '') =>
  run('INSERT INTO activity (ticket_id,actor_id,action,detail,created_at) VALUES (?,?,?,?,?)', ticketId, actor, action, detail, now());
const history = (ticketId) => all('SELECT * FROM activity WHERE ticket_id=? ORDER BY id', ticketId);
const addNote = (ticketId, author, body) =>
  run('INSERT INTO notes (ticket_id,author_id,body,created_at) VALUES (?,?,?,?)', ticketId, author, body, now());
const notes = (ticketId) => all('SELECT * FROM notes WHERE ticket_id=? ORDER BY id DESC LIMIT 10', ticketId);

function staffReplied(t, staffId) {
  run(`INSERT INTO staff_messages VALUES (?,?,1)
       ON CONFLICT (ticket_id,staff_id) DO UPDATE SET count=count+1`, t.id, staffId);
  if (!t.first_response_at) update(t.id, { first_response_at: now() });
}

const blocked = (g, u) => one('SELECT * FROM blacklist WHERE guild_id=? AND user_id=?', g, u);
const block = (g, u, reason, by) => run('INSERT OR REPLACE INTO blacklist VALUES (?,?,?,?,?)', g, u, reason, by, now());
const unblock = (g, u) => run('DELETE FROM blacklist WHERE guild_id=? AND user_id=?', g, u).changes;
const blacklist = (g) => all('SELECT * FROM blacklist WHERE guild_id=? ORDER BY created_at DESC LIMIT 20', g);
const pendingAppeal = (g, u) => one("SELECT * FROM appeals WHERE guild_id=? AND user_id=? AND status='pending'", g, u);
const appeals = (g) => all("SELECT * FROM appeals WHERE guild_id=? AND status='pending' LIMIT 10", g);
const appeal = (id) => one('SELECT * FROM appeals WHERE id=?', id);
const addAppeal = (g, u, body) =>
  run('INSERT INTO appeals (guild_id,user_id,body,created_at) VALUES (?,?,?,?)', g, u, body, now()).lastInsertRowid;
const resolveAppeal = (id, status) => run('UPDATE appeals SET status=? WHERE id=?', status, id);

function stats(g) {
  return {
    totals: one(`SELECT COUNT(*) total, COALESCE(SUM(status='open'),0) open, COALESCE(SUM(status='closed'),0) closed,
      AVG(rating) rating, AVG(first_response_at-created_at) response FROM tickets WHERE guild_id=?`, g),
    staff: all(`SELECT s.staff_id, COUNT(DISTINCT s.ticket_id) tickets, SUM(s.count) messages, AVG(t.rating) rating
      FROM staff_messages s JOIN tickets t ON t.id=s.ticket_id WHERE t.guild_id=?
      GROUP BY s.staff_id ORDER BY tickets DESC LIMIT 10`, g),
  };
}
const recent = (g) => all('SELECT * FROM tickets WHERE guild_id=? ORDER BY id DESC LIMIT 100', g);
const openTickets = () => all("SELECT * FROM tickets WHERE status='open' AND channel_id IS NOT NULL");
const liveTickets = () => all("SELECT * FROM tickets WHERE status!='deleted'");

module.exports = {
  guild, setSetting, saveCategory, category, categories, teams, saveTeam, ticket, byChannel, openCount, openIn,
  lastCreated, createTicket, update, removeFailed, log, history, addNote, notes, staffReplied, blocked, block,
  unblock, blacklist, pendingAppeal, appeals, appeal, addAppeal, resolveAppeal, stats, recent, openTickets, liveTickets,
};
