const { MessageFlags } = require('discord.js');
const tickets = require('../services/tickets');
const ui = require('../utils/ui');

module.exports = async (i, action, rawId) => {
  const id = Number(rawId);
  if (action === 'cancel') return i.update({ content: 'Kept.', embeds: [], components: [] });
  if (action === 'delete') return i.reply({ ...tickets.askDelete(i, id).payload, flags: MessageFlags.Ephemeral });
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (action === 'confirm') return tickets.destroy(i, id); // channel disappears, so no reply
  const fn = { claim: tickets.claim, unclaim: tickets.unclaim, close: tickets.close, reopen: tickets.reopen }[action];
  if (fn) await ui.say(i, await fn(i, id));
};
