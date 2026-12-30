const repo = require('../database/repo');
const perms = require('../utils/permissions');

module.exports = (message) => {
  if (!message.guildId || message.author.bot) return;
  const t = repo.byChannel(message.channelId);
  if (!t || t.status !== 'open') return;
  repo.update(t.id, { last_activity: Date.now() });
  if (message.author.id !== t.owner_id && perms.memberIsStaff(message.member, t.guild_id, t.category))
    repo.staffReplied(t, message.author.id);
};
