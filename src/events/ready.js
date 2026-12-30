const repo = require('../database/repo');
const reminders = require('../services/reminders');
const backup = require('../services/backup');
const config = require('../../config/default');

const safely = (fn) => async () => { try { await fn(); } catch (err) { console.error(err); } };

module.exports = async (client) => {
  console.log(`Logged in as ${client.user.tag}`);
  // Recover after downtime: mark tickets whose channel no longer exists.
  for (const t of repo.liveTickets()) {
    if (!t.channel_id) { repo.update(t.id, { status: 'deleted' }); continue; } // interrupted creation
    try { await client.channels.fetch(t.channel_id); } catch (err) {
      if (err.code === 10003) repo.update(t.id, { status: 'deleted' });
    }
  }
  setInterval(safely(() => reminders.check(client)), config.limits.reminderCheckMinutes * 60e3);
  setInterval(safely(() => backup.create()), config.limits.backupHours * 3600e3);
  await safely(() => backup.create())();
  require('../../dashboard/server').start(client);
};
