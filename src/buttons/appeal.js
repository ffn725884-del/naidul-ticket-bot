const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const repo = require('../database/repo');
const ui = require('../utils/ui');
const perms = require('../utils/permissions');
const { UserError } = require('../utils/guard');

module.exports = async (i, action, id) => {
  if (action === 'open') {
    if (!repo.blocked(i.guildId, i.user.id)) throw new UserError('You are not blacklisted.');
    if (repo.pendingAppeal(i.guildId, i.user.id)) throw new UserError('Your appeal is already waiting for review.');
    const input = new TextInputBuilder().setCustomId('body').setLabel('Why should the block be lifted?')
      .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000);
    return i.showModal(new ModalBuilder().setCustomId('appeal').setTitle('Blacklist appeal')
      .addComponents(new ActionRowBuilder().addComponents(input)));
  }
  if (!perms.isStaff(i)) throw new UserError('Staff only.');
  const a = repo.appeal(Number(id));
  if (!a || a.guild_id !== i.guildId || a.status !== 'pending') throw new UserError('This appeal was already handled.');
  repo.resolveAppeal(a.id, action === 'accept' ? 'accepted' : 'rejected');
  if (action === 'accept') repo.unblock(a.guild_id, a.user_id);
  await ui.say(i, `Appeal ${action === 'accept' ? 'accepted' : 'rejected'}.`);
};
