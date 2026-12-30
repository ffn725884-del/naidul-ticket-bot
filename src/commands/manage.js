const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const repo = require('../database/repo');
const tickets = require('../services/tickets');
const ui = require('../utils/ui');
const config = require('../../config/default');
const { UserError, clean } = require('../utils/guard');

function here(i) {
  const t = repo.byChannel(i.channelId);
  if (!t) throw new UserError('Use this command inside a ticket channel.');
  return t;
}
const base = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc);

/** Defers privately, runs the service action, then reports its message. */
const action = (data, fn) => ({
  data,
  async execute(i) {
    const t = here(i);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    await ui.say(i, await fn(i, t.id));
  },
});

module.exports = [
  action(base('ticket-close', 'Close this ticket').addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(500)),
    (i, id) => tickets.close(i, id, i.options.getString('reason') || '')),
  action(base('ticket-reopen', 'Reopen this ticket'), tickets.reopen),
  {
    data: base('ticket-delete', 'Delete this ticket (asks for confirmation)'),
    execute: (i) => i.reply({ ...tickets.askDelete(i, here(i).id).payload, flags: MessageFlags.Ephemeral }),
  },
  action(base('ticket-claim', 'Claim this ticket'), tickets.claim),
  action(base('ticket-unclaim', 'Release this ticket'), tickets.unclaim),
  action(base('ticket-add', 'Add a member').addUserOption((o) => o.setName('member').setDescription('Member').setRequired(true)),
    (i, id) => tickets.setMember(i, id, i.options.getUser('member', true), true)),
  action(base('ticket-remove', 'Remove a member').addUserOption((o) => o.setName('member').setDescription('Member').setRequired(true)),
    (i, id) => tickets.setMember(i, id, i.options.getUser('member', true), false)),
  action(base('ticket-rename', 'Rename this channel').addStringOption((o) => o.setName('name').setDescription('New name').setRequired(true).setMaxLength(90)),
    (i, id) => tickets.rename(i, id, i.options.getString('name', true))),
  action(base('ticket-priority', 'Set priority').addStringOption((o) => o.setName('level').setDescription('Level').setRequired(true)
    .addChoices(...Object.entries(config.priorities).map(([value, name]) => ({ name, value })))),
    (i, id) => tickets.priority(i, id, i.options.getString('level', true))),
  action(base('ticket-transfer', 'Transfer to another staff member').addUserOption((o) => o.setName('staff').setDescription('Staff member').setRequired(true)),
    async (i, id) => {
      const user = i.options.getUser('staff', true);
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      return tickets.transfer(i, id, member);
    }),
  {
    data: base('ticket-note', 'Private staff notes')
      .addStringOption((o) => o.setName('text').setDescription('Leave empty to read notes and history').setMaxLength(900)),
    async execute(i) {
      const t = here(i);
      tickets.needStaff(i, t);
      const text = clean(i.options.getString('text'), 900);
      if (text) {
        repo.addNote(t.id, i.user.id, text);
        repo.log(t.id, i.user.id, 'note added');
        return ui.say(i, 'Note saved. Only staff can read it.');
      }
      const notes = repo.notes(t.id).map((n) => `<@${n.author_id}>: ${n.body}`).join('\n') || 'No notes yet.';
      const past = repo.history(t.id).slice(-15).map((h) => `<t:${Math.floor(h.created_at / 1000)}:R> ${h.action} by <@${h.actor_id}>`).join('\n');
      return i.reply({ embeds: [ui.embed('Staff notes', notes), ui.embed('History (including reopenings)', past || 'Empty')], flags: MessageFlags.Ephemeral });
    },
  },
];
