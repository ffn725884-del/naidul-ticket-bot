const { ChannelType, PermissionFlagsBits: P, AttachmentBuilder } = require('discord.js');
const repo = require('../database/repo');
const config = require('../../config/default');
const ui = require('../utils/ui');
const perms = require('../utils/permissions');
const { exclusive, UserError, clean } = require('../utils/guard');
const { record, sendLog } = require('./logger');
const transcript = require('./transcript');

const MEMBER = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];

/** Throws if the user may not open a ticket right now. */
function assertCanOpen(guildId, userId, key) {
  const g = repo.guild(guildId);
  if (repo.blocked(guildId, userId)) throw new UserError('You are blacklisted from opening tickets.');
  const cat = repo.category(guildId, key);
  if (!cat?.enabled) throw new UserError('That category is not available.');
  if (!perms.staffRoles(guildId, key).length) throw new UserError('Setup is not finished. An admin must set a staff role with /ticket-setup.');
  const dup = repo.openIn(guildId, userId, key);
  if (dup) throw new UserError(`You already have an open ticket here: <#${dup.channel_id}>`);
  if (repo.openCount(guildId, userId) >= g.max_open) throw new UserError(`You have reached the limit of ${g.max_open} open tickets.`);
  const wait = Math.ceil((repo.lastCreated(guildId, userId) + g.cooldown * 1000 - Date.now()) / 1000);
  if (wait > 0) throw new UserError(`Please wait ${wait}s before opening another ticket.`);
  return cat;
}

const create = (guild, user, key, answers) => exclusive(`create:${guild.id}:${user.id}`, async () => {
  const cat = assertCanOpen(guild.id, user.id, key);
  const roles = perms.staffRoles(guild.id, key);
  let t = repo.createTicket(guild.id, user.id, key, answers);
  let channel;
  try {
    channel = await guild.channels.create({
      name: `ticket-${String(t.number).padStart(4, '0')}`,
      type: ChannelType.GuildText,
      parent: repo.guild(guild.id).parent_category || undefined,
      topic: `Ticket #${t.number} | owner ${user.id}`,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
        { id: guild.client.user.id, allow: [...MEMBER, P.ManageChannels, P.ManageMessages] },
        { id: user.id, allow: MEMBER },
        ...roles.map((id) => ({ id, allow: MEMBER })),
      ],
    });
    t = repo.update(t.id, { channel_id: channel.id });
    const text = (cat.welcome || config.welcome)
      .replaceAll('{user}', `<@${user.id}>`).replaceAll('{number}', t.number).replaceAll('{category}', cat.label);
    await channel.send({
      content: `<@${user.id}> ${roles.map((id) => `<@&${id}>`).join(' ')}`,
      allowedMentions: { users: [user.id], roles },
      embeds: [ui.embed('Welcome', text, config.colors.accent), ui.ticketEmbed(t, cat.label)],
      components: [ui.openControls(t)],
    });
  } catch (err) {
    await channel?.delete().catch(() => {});
    repo.removeFailed(t.id);
    throw err;
  }
  await record(guild, t, user.id, 'created', cat.label);
  return channel;
});

// Every state change reloads the ticket inside a per-ticket lock.
const locked = (id, fn) => exclusive(`ticket:${id}`, () => {
  const t = repo.ticket(id);
  if (!t || t.status === 'deleted') throw new UserError('That ticket no longer exists.');
  return fn(t);
});
const needOpen = (t) => { if (t.status !== 'open') throw new UserError('This ticket is closed. Reopen it first.'); };
const needStaff = (i, t) => { if (!perms.isStaff(i, t.category)) throw new UserError('Only the support team for this ticket can do that.'); };
const needOwnerOrStaff = (i, t) => { if (i.user.id !== t.owner_id) needStaff(i, t); };

const claim = (i, id) => locked(id, async (t) => {
  needOpen(t); needStaff(i, t);
  if (t.claimed_by) throw new UserError(`Already claimed by <@${t.claimed_by}>.`);
  repo.update(t.id, { claimed_by: i.user.id });
  await record(i.guild, t, i.user.id, 'claimed');
  return `<@${i.user.id}> claimed this ticket.`;
});

const unclaim = (i, id) => locked(id, async (t) => {
  needOpen(t); needStaff(i, t);
  if (!t.claimed_by) throw new UserError('This ticket is not claimed.');
  if (t.claimed_by !== i.user.id && !perms.isAdmin(i)) throw new UserError('Only the claimer or an admin can unclaim it.');
  repo.update(t.id, { claimed_by: null });
  await record(i.guild, t, i.user.id, 'unclaimed');
  return 'Ticket is unclaimed.';
});

const close = (i, id, reason = '') => locked(id, async (t) => {
  needOpen(t); needOwnerOrStaff(i, t);
  const channel = await i.guild.channels.fetch(t.channel_id);
  await channel.permissionOverwrites.edit(t.owner_id, { SendMessages: false });
  const closed = repo.update(t.id, { status: 'closed', closed_at: Date.now() });
  let file = null;
  try {
    file = await transcript.generate(closed, channel);
    repo.update(t.id, { transcript: file });
    await sendLog(i.guild, { content: `Transcript for ticket #${t.number}`, files: [new AttachmentBuilder(file)] });
  } catch (err) {
    console.error('Transcript failed:', err.message);
  }
  await record(i.guild, t, i.user.id, 'closed', clean(reason, 500));
  await channel.send({ embeds: [ui.embed(`${config.emojis.close} Ticket closed`, clean(reason, 500) || 'No reason given.', config.colors.warning)], components: [ui.closedControls(closed)] });
  try {
    const owner = await i.client.users.fetch(t.owner_id);
    await owner.send({
      embeds: [ui.embed(`How was your support for ticket #${t.number}?`, 'Rate it from 1 to 5.', config.colors.accent)],
      components: [ui.ratingRow(closed)], files: file ? [new AttachmentBuilder(file)] : [],
    });
  } catch {
    await channel.send({ content: `<@${t.owner_id}> please rate your support:`, components: [ui.ratingRow(closed)] });
  }
  return 'Ticket closed.';
});

const reopen = (i, id) => locked(id, async (t) => {
  if (t.status !== 'closed') throw new UserError('This ticket is already open.');
  needOwnerOrStaff(i, t);
  if (repo.blocked(t.guild_id, i.user.id)) throw new UserError('You are blacklisted.');
  if (repo.openIn(t.guild_id, t.owner_id, t.category) || repo.openCount(t.guild_id, t.owner_id) >= repo.guild(t.guild_id).max_open)
    throw new UserError('The owner already has an open ticket that blocks reopening.');
  const channel = await i.guild.channels.fetch(t.channel_id);
  await channel.permissionOverwrites.edit(t.owner_id, { ViewChannel: true, SendMessages: true });
  const open = repo.update(t.id, { status: 'open', closed_at: null, last_activity: Date.now(), rating: null });
  await record(i.guild, t, i.user.id, 'reopened');
  await channel.send({ embeds: [ui.embed('Ticket reopened', `By <@${i.user.id}>`)], components: [ui.openControls(open)] });
  return 'Ticket reopened.';
});

function askDelete(i, id) {
  const t = repo.ticket(id);
  if (!t || t.status === 'deleted') throw new UserError('That ticket no longer exists.');
  needStaff(i, t);
  return { t, payload: { embeds: [ui.embed('Delete this ticket?', 'The channel is removed for good. A transcript is saved first.', config.colors.danger)], components: [ui.confirmDelete(t)] } };
}

const destroy = (i, id) => locked(id, async (t) => {
  needStaff(i, t);
  const channel = await i.guild.channels.fetch(t.channel_id);
  let file;
  try { file = await transcript.generate(t, channel); } catch {
    throw new UserError('The transcript could not be saved, so nothing was deleted.');
  }
  repo.update(t.id, { status: 'deleted', transcript: file, closed_at: t.closed_at || Date.now() });
  await sendLog(i.guild, { content: `Final transcript for ticket #${t.number}`, files: [new AttachmentBuilder(file)] });
  await record(i.guild, t, i.user.id, 'deleted');
  await channel.delete();
});

const setMember = (i, id, user, add) => locked(id, async (t) => {
  needStaff(i, t);
  if (!add && (user.id === t.owner_id || user.id === i.client.user.id)) throw new UserError('The owner and the bot cannot be removed.');
  const channel = await i.guild.channels.fetch(t.channel_id);
  if (add) await channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
  else await channel.permissionOverwrites.delete(user.id);
  await record(i.guild, t, i.user.id, add ? 'member added' : 'member removed', `<@${user.id}>`);
  return `<@${user.id}> ${add ? 'added' : 'removed'}.`;
});

const rename = (i, id, name) => locked(id, async (t) => {
  needStaff(i, t);
  const safe = name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 90);
  if (!safe) throw new UserError('Use letters or numbers in the name.');
  const channel = await i.guild.channels.fetch(t.channel_id);
  await channel.setName(safe);
  await record(i.guild, t, i.user.id, 'renamed', safe);
  return `Renamed to ${safe}.`;
});

const priority = (i, id, level) => locked(id, async (t) => {
  needOpen(t); needStaff(i, t);
  if (!config.priorities[level]) throw new UserError('Unknown priority.');
  repo.update(t.id, { priority: level });
  await record(i.guild, t, i.user.id, 'priority changed', config.priorities[level]);
  return `Priority is now ${config.priorities[level]}.`;
});

const transfer = (i, id, member) => locked(id, async (t) => {
  needOpen(t); needStaff(i, t);
  if (!member || !perms.memberIsStaff(member, t.guild_id, t.category)) throw new UserError('That person is not on the support team for this ticket.');
  const channel = await i.guild.channels.fetch(t.channel_id);
  await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
  repo.update(t.id, { claimed_by: member.id });
  await record(i.guild, t, i.user.id, 'transferred', `To <@${member.id}>`);
  return `Ticket transferred to <@${member.id}>.`;
});

function rate(userId, id, score) {
  const t = repo.ticket(id);
  if (!t || t.owner_id !== userId) throw new UserError('Only the ticket owner can rate it.');
  if (t.status === 'open') throw new UserError('You can rate after the ticket is closed.');
  if (t.rating) throw new UserError('You already rated this ticket.');
  if (![1, 2, 3, 4, 5].includes(score)) throw new UserError('Ratings go from 1 to 5.');
  repo.update(t.id, { rating: score });
  repo.log(t.id, userId, 'rated', String(score));
}

module.exports = { assertCanOpen, create, claim, unclaim, close, reopen, askDelete, destroy, setMember, rename, priority, transfer, rate, needStaff };
