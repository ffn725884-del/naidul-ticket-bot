const repo = require('../database/repo');
const { embed } = require('../utils/ui');

async function sendLog(guild, payload) {
  const id = repo.guild(guild.id).log_channel;
  if (!id) return false;
  try {
    const channel = await guild.channels.fetch(id);
    await channel.send({ allowedMentions: { parse: [] }, ...payload });
    return true;
  } catch (err) {
    console.error('Log channel unavailable:', err.message);
    return false;
  }
}

async function record(guild, t, actorId, action, detail = '') {
  repo.log(t.id, actorId, action, detail);
  await sendLog(guild, { embeds: [embed(`Ticket #${t.number}: ${action}`, `By <@${actorId}>${detail ? `\n${detail}` : ''}`)] });
}

module.exports = { sendLog, record };
