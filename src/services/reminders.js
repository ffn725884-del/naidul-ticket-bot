const repo = require('../database/repo');
const { embed } = require('../utils/ui');
const { config } = require('../database/db');

async function check(client) {
  for (const t of repo.openTickets()) {
    const hours = repo.guild(t.guild_id).inactive_hours;
    if (!hours || Date.now() - t.last_activity < hours * 3600e3) continue;
    if (t.reminded_at && t.reminded_at >= t.last_activity) continue; // one reminder per quiet period
    try {
      const channel = await client.channels.fetch(t.channel_id);
      const who = t.claimed_by || t.owner_id;
      await channel.send({
        content: `<@${who}>`, allowedMentions: { users: [who] },
        embeds: [embed(`${config.emojis.reminder} Still waiting`, `No activity for ${hours} hours. Reply, or close the ticket if it is solved.`, config.colors.warning)],
      });
      repo.update(t.id, { reminded_at: Date.now() });
    } catch (err) {
      console.error(`Reminder failed for ticket ${t.id}:`, err.message);
    }
  }
}

module.exports = { check };
