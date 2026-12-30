const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const config = require('../../config/default');
const { colors, emojis: e, priorities } = config;

const embed = (title, description, color = colors.primary) => {
  const out = new EmbedBuilder().setColor(color).setTitle(title).setFooter({ text: `${config.botName} • ${config.brand}` });
  if (description) out.setDescription(description.slice(0, 4000));
  return out;
};

async function say(i, text, ok = true) {
  const payload = {
    embeds: [embed(ok ? `${e.ok} Done` : `${e.error} Not possible`, text, ok ? colors.success : colors.danger)],
    flags: MessageFlags.Ephemeral,
  };
  if (i.deferred && !i.replied) return i.editReply({ embeds: payload.embeds });
  if (i.replied) return i.followUp(payload);
  return i.reply(payload);
}

const button = (id, label, emoji, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style);
const row = (...items) => new ActionRowBuilder().addComponents(...items);

const openControls = (t) => row(
  button(`t:claim:${t.id}`, 'Claim', e.claim, ButtonStyle.Primary),
  button(`t:unclaim:${t.id}`, 'Unclaim', e.unclaim),
  button(`t:close:${t.id}`, 'Close', e.close, ButtonStyle.Danger));
const closedControls = (t) => row(
  button(`t:reopen:${t.id}`, 'Reopen', e.reopen, ButtonStyle.Success),
  button(`t:delete:${t.id}`, 'Delete', e.delete, ButtonStyle.Danger));
const confirmDelete = (t) => row(
  button(`t:confirm:${t.id}`, 'Delete permanently', e.delete, ButtonStyle.Danger),
  button(`t:cancel:${t.id}`, 'Keep ticket', e.ok));
const ratingRow = (t) => row(...[1, 2, 3, 4, 5].map((n) => button(`r:${t.id}:${n}`, String(n), e.star)));

const panel = (categories) => ({
  embeds: [embed(`${e.ticket} Open a ticket`, 'Choose a category below. A private channel will be created for you and the support team.', colors.accent)],
  components: [row(new StringSelectMenuBuilder().setCustomId('panel').setPlaceholder('Choose a category')
    .addOptions(categories.slice(0, 25).map((c) => ({ label: c.label, value: c.key, emoji: c.emoji }))))],
});

const ticketEmbed = (t, label) => embed(`${e.ticket} Ticket #${t.number}`, null,
  t.status === 'open' ? colors.primary : colors.warning).addFields(
  { name: 'Owner', value: `<@${t.owner_id}>`, inline: true },
  { name: 'Category', value: label, inline: true },
  { name: 'Priority', value: priorities[t.priority], inline: true },
  ...JSON.parse(t.answers || '[]').map((a) => ({ name: a.q.slice(0, 256), value: a.a.slice(0, 1024) || '-' })));

module.exports = { embed, say, button, row, openControls, closedControls, confirmDelete, ratingRow, panel, ticketEmbed };
