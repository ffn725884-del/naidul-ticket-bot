// Offline test: runs the real ticket logic against fake Discord objects and a temporary database.
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert');
const Module = require('node:module');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tickets-'));
process.env.DB_PATH = path.join(dir, 't.db');

// Stand-in for discord.js so the check needs no network or token.
const chain = () => new Proxy(function () {}, {
  get: (_, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 1 : chain()),
  apply: () => chain(), construct: () => chain(),
});
const load = Module._load;
Module._load = function (name, ...rest) { return name === 'discord.js' ? chain() : load.call(this, name, ...rest); };

const repo = require('../src/database/repo');
const tickets = require('../src/services/tickets');
const backup = require('../src/services/backup');
require('../src/commands');
require('../src/events/interactionCreate');

const sent = [];
const channel = {
  id: 'c1', send: async (m) => sent.push(m), delete: async () => {}, setName: async () => {},
  permissionOverwrites: { edit: async () => {}, delete: async () => {} },
  messages: { fetch: async () => new Map() },
};
const client = { user: { id: 'bot' }, users: { fetch: async () => ({ send: async () => {} }) } };
const guild = { id: 'g', client, roles: { everyone: { id: 'g' } }, channels: { create: async () => channel, fetch: async () => channel } };
const as = (id, roles = [], admin = false) => ({ user: { id }, guild, guildId: 'g', client, member: { roles }, memberPermissions: { has: () => admin } });
const rejects = (p, re) => assert.rejects(async () => p, re);

(async () => {
  repo.setSetting('g', 'staff_role', 'staff');
  const owner = as('u1'); const staff = as('s1', ['staff']); const stranger = as('x');
  await tickets.create(guild, owner.user, 'support', [{ q: 'Q', a: 'A' }]);
  const t = repo.byChannel('c1');
  assert.equal(t.number, 1);
  await rejects(tickets.create(guild, owner.user, 'support', []), /already have/);
  await rejects(tickets.claim(stranger, t.id), /support team/);
  await tickets.claim(staff, t.id);
  await rejects(tickets.claim(staff, t.id), /Already claimed/);
  await tickets.priority(staff, t.id, 'urgent');
  await tickets.setMember(staff, t.id, { id: 'u2' }, true);
  await tickets.rename(staff, t.id, 'My Issue!');
  await tickets.unclaim(staff, t.id);
  await rejects(tickets.close(stranger, t.id), /support team/);
  await tickets.close(owner, t.id, 'solved');
  assert.throws(() => tickets.rate('x', t.id, 5), /owner/);
  tickets.rate('u1', t.id, 5);
  await tickets.reopen(owner, t.id);
  await rejects(tickets.destroy(owner, t.id), /support team/);
  await tickets.destroy(staff, t.id);
  assert.equal(repo.ticket(t.id).status, 'deleted');
  repo.block('g', 'u1', 'spam', 's1');
  await rejects(tickets.create(guild, owner.user, 'billing', []), /blacklisted/);
  assert.ok(backup.create());
  assert.equal(repo.stats('g').totals.total, 1);
  fs.rmSync(path.join(__dirname, '../transcripts/g-1.html'), { force: true });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('All checks passed.');
})().catch((err) => { console.error(err); process.exit(1); });
