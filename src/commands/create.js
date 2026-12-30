const { SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const repo = require('../database/repo');
const tickets = require('../services/tickets');

/** Shows the category's question form. Must be the first response to the interaction. */
async function openForm(i, key) {
  const cat = tickets.assertCanOpen(i.guildId, i.user.id, key);
  const inputs = cat.questions.slice(0, 5).map((q, n) => new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId(`q${n}`).setLabel(q.slice(0, 45)).setRequired(true).setMaxLength(800)
      .setStyle(n === 0 ? TextInputStyle.Short : TextInputStyle.Paragraph)));
  await i.showModal(new ModalBuilder().setCustomId(`create:${key}`).setTitle(cat.label.slice(0, 45)).addComponents(...inputs));
}

module.exports = [{
  data: new SlashCommandBuilder().setName('ticket-create').setDescription('Open a new ticket')
    .addStringOption((o) => o.setName('category').setDescription('Category').setRequired(true).setAutocomplete(true)),
  execute: (i) => openForm(i, i.options.getString('category', true)),
  async autocomplete(i) {
    const typed = i.options.getFocused().toLowerCase();
    await i.respond(repo.categories(i.guildId).filter((c) => c.label.toLowerCase().includes(typed))
      .slice(0, 25).map((c) => ({ name: c.label, value: c.key })));
  },
}];
module.exports.openForm = openForm;
