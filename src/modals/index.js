const { MessageFlags } = require('discord.js');
const repo = require('../database/repo');
const tickets = require('../services/tickets');
const ui = require('../utils/ui');
const { sendLog } = require('../services/logger');
const { UserError, clean } = require('../utils/guard');

module.exports = async (i) => {
  const [kind, key] = i.customId.split(':');
  if (kind === 'create') {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const cat = repo.category(i.guildId, key);
    if (!cat) throw new UserError('That category no longer exists.');
    const answers = cat.questions.slice(0, 5).map((q, n) => ({ q, a: clean(i.fields.getTextInputValue(`q${n}`)) }));
    const channel = await tickets.create(i.guild, i.user, key, answers);
    return ui.say(i, `Your ticket is ready: <#${channel.id}>`);
  }
  if (kind === 'appeal') {
    if (!repo.blocked(i.guildId, i.user.id) || repo.pendingAppeal(i.guildId, i.user.id)) throw new UserError('No appeal is needed or one is already pending.');
    const body = clean(i.fields.getTextInputValue('body'));
    const id = repo.addAppeal(i.guildId, i.user.id, body);
    await sendLog(i.guild, {
      embeds: [ui.embed(`Appeal #${id}`, `From <@${i.user.id}>\n\n${body}`)],
      components: [ui.row(ui.button(`a:accept:${id}`, 'Accept', '✅'), ui.button(`a:reject:${id}`, 'Reject', '❌'))],
    });
    return ui.say(i, 'Appeal sent to the staff team.');
  }
};
