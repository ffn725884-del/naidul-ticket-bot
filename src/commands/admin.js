const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const repo = require('../database/repo');
const ui = require('../utils/ui');
const perms = require('../utils/permissions');
const backup = require('../services/backup');
const { UserError, clean } = require('../utils/guard');

const needAdmin = (i) => { if (!perms.isAdmin(i)) throw new UserError('You need the Manage Server permission.'); };
const needStaff = (i) => { if (!perms.isStaff(i)) throw new UserError('Staff only.'); };
const base = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc);
const adminOnly = (name, desc) => base(name, desc).setDefaultMemberPermissions(P.ManageGuild);
const show = (i, title, text) => i.reply({ embeds: [ui.embed(title, text)], flags: MessageFlags.Ephemeral });
const userOpt = (o) => o.setName('user').setDescription('User').setRequired(true);

const setup = adminOnly('ticket-setup', 'Configure the ticket system')
  .addSubcommand((s) => s.setName('general').setDescription('Server settings')
    .addRoleOption((o) => o.setName('staff_role').setDescription('Default staff role'))
    .addChannelOption((o) => o.setName('log_channel').setDescription('Private log channel').addChannelTypes(ChannelType.GuildText))
    .addChannelOption((o) => o.setName('parent').setDescription('Category for ticket channels').addChannelTypes(ChannelType.GuildCategory))
    .addIntegerOption((o) => o.setName('max_open').setDescription('Open tickets per user').setMinValue(1).setMaxValue(10))
    .addIntegerOption((o) => o.setName('cooldown').setDescription('Seconds between tickets').setMinValue(0).setMaxValue(86400))
    .addIntegerOption((o) => o.setName('inactive_hours').setDescription('Reminder after hours, 0 = off').setMinValue(0).setMaxValue(720)))
  .addSubcommand((s) => s.setName('team').setDescription('Add or update a support team')
    .addStringOption((o) => o.setName('name').setDescription('Team name').setRequired(true).setMaxLength(30))
    .addRoleOption((o) => o.setName('role').setDescription('Team role').setRequired(true)))
  .addSubcommand((s) => s.setName('category').setDescription('Add or edit a category')
    .addStringOption((o) => o.setName('key').setDescription('Short id, e.g. support').setRequired(true).setMaxLength(30))
    .addStringOption((o) => o.setName('label').setDescription('Display name').setMaxLength(45))
    .addStringOption((o) => o.setName('questions').setDescription('Up to 5, separated by |').setMaxLength(230))
    .addStringOption((o) => o.setName('team').setDescription('Team name').setMaxLength(30))
    .addStringOption((o) => o.setName('welcome').setDescription('Use {user} {number} {category}').setMaxLength(1000))
    .addBooleanOption((o) => o.setName('enabled').setDescription('Show this category')));

module.exports = [
  {
    data: adminOnly('ticket-panel', 'Post the ticket panel here'),
    async execute(i) {
      needAdmin(i);
      const cats = repo.categories(i.guildId);
      if (!cats.length) throw new UserError('Enable at least one category first.');
      await i.channel.send(ui.panel(cats));
      await ui.say(i, 'Panel posted.');
    },
  },
  {
    data: setup,
    async execute(i) {
      needAdmin(i);
      const sub = i.options.getSubcommand();
      const o = i.options;
      if (sub === 'general') {
        const values = {
          staff_role: o.getRole('staff_role')?.id, log_channel: o.getChannel('log_channel')?.id,
          parent_category: o.getChannel('parent')?.id, max_open: o.getInteger('max_open'),
          cooldown: o.getInteger('cooldown'), inactive_hours: o.getInteger('inactive_hours'),
        };
        for (const [k, v] of Object.entries(values)) if (v != null) repo.setSetting(i.guildId, k, v);
        const g = repo.guild(i.guildId);
        return show(i, 'Settings', `Staff role: ${g.staff_role ? `<@&${g.staff_role}>` : 'not set'}\nLog channel: ${g.log_channel ? `<#${g.log_channel}>` : 'not set'}\nMax open: ${g.max_open}\nCooldown: ${g.cooldown}s\nReminder: ${g.inactive_hours}h`);
      }
      repo.guild(i.guildId);
      if (sub === 'team') {
        const name = clean(o.getString('name'), 30).toLowerCase();
        repo.saveTeam(i.guildId, name, o.getRole('role').id);
        return ui.say(i, `Team "${name}" saved.`);
      }
      const key = o.getString('key').toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const old = repo.category(i.guildId, key);
      const questions = o.getString('questions')?.split('|').map((q) => clean(q, 45)).filter(Boolean).slice(0, 5);
      const team = o.getString('team')?.toLowerCase();
      if (!key) throw new UserError('The key needs a-z or 0-9.');
      if (team && !repo.teams(i.guildId).some((t) => t.name === team)) throw new UserError('Create that team first.');
      if (!old && repo.categories(i.guildId, true).length >= 25) throw new UserError('Discord allows 25 categories.');
      repo.saveCategory(i.guildId, {
        key, emoji: old?.emoji, label: o.getString('label') || old?.label || key,
        questions: questions?.length ? questions : old?.questions || ['How can we help?'],
        team: team ?? old?.team, welcome: o.getString('welcome') || old?.welcome,
        enabled: o.getBoolean('enabled') ?? Boolean(old?.enabled ?? 1),
      });
      return ui.say(i, `Category "${key}" saved. Run /ticket-panel again to refresh the panel.`);
    },
  },
  {
    data: base('ticket-stats', 'Ticket statistics'),
    async execute(i) {
      needStaff(i);
      const { totals: t, staff } = repo.stats(i.guildId);
      const lines = staff.map((s) => `<@${s.staff_id}>: ${s.tickets} tickets, ${s.messages} replies, rating ${s.rating?.toFixed(1) ?? 'none'}`).join('\n');
      return show(i, 'Ticket statistics', `Total: ${t.total}\nOpen: ${t.open}\nClosed: ${t.closed}\nAverage rating: ${t.rating?.toFixed(2) ?? 'none'}\nAverage first response: ${t.response ? `${Math.round(t.response / 60000)} min` : 'none'}\n\n${lines}`);
    },
  },
  {
    data: base('ticket-blacklist', 'Block users from tickets').setDefaultMemberPermissions(P.ManageMessages)
      .addSubcommand((s) => s.setName('add').setDescription('Block a user').addUserOption(userOpt)
        .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(300)))
      .addSubcommand((s) => s.setName('remove').setDescription('Unblock a user').addUserOption(userOpt))
      .addSubcommand((s) => s.setName('list').setDescription('Show blocked users and pending appeals')),
    async execute(i) {
      needStaff(i);
      const sub = i.options.getSubcommand();
      if (sub === 'list') {
        const users = repo.blacklist(i.guildId).map((b) => `<@${b.user_id}>: ${b.reason}`).join('\n') || 'Nobody is blocked.';
        const pending = repo.appeals(i.guildId).map((a) => `#${a.id} <@${a.user_id}>: ${a.body.slice(0, 200)}`).join('\n') || 'None';
        return show(i, 'Blacklist', `${users}\n\n**Pending appeals**\n${pending}`);
      }
      const user = i.options.getUser('user', true);
      if (sub === 'remove') return ui.say(i, repo.unblock(i.guildId, user.id) ? 'User unblocked.' : 'That user was not blocked.');
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (user.id === i.user.id || (member && perms.memberIsStaff(member, i.guildId))) throw new UserError('You cannot blacklist yourself or staff.');
      repo.block(i.guildId, user.id, clean(i.options.getString('reason'), 300) || 'No reason', i.user.id);
      return ui.say(i, `<@${user.id}> is blacklisted. They can appeal from the ticket panel.`);
    },
  },
  {
    data: adminOnly('ticket-backup', 'Database backups')
      .addSubcommand((s) => s.setName('create').setDescription('Back up now'))
      .addSubcommand((s) => s.setName('list').setDescription('List backups')),
    async execute(i) {
      needAdmin(i);
      if (i.options.getSubcommand() === 'create') return ui.say(i, `Saved ${backup.create()}`);
      return show(i, 'Backups', `${backup.list().join('\n') || 'None yet.'}\n\nRestore on the server with the bot stopped: \`npm run restore -- <file>\``);
    },
  },
];
