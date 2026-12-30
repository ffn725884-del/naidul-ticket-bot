const { PermissionFlagsBits: P } = require('discord.js');
const repo = require('../database/repo');

const isAdmin = (i) => Boolean(i.memberPermissions?.has(P.ManageGuild));
const roles = (member) => member?.roles?.cache ?? { has: (id) => member?.roles?.includes(id) };

/** Role IDs allowed to handle a category: its team, or the default staff role and all teams when unassigned. */
function staffRoles(guildId, categoryKey) {
  const g = repo.guild(guildId);
  const teams = repo.teams(guildId);
  const cat = categoryKey && repo.category(guildId, categoryKey);
  const team = cat?.team && teams.find((x) => x.name === cat.team);
  const ids = team ? [team.role_id] : [g.staff_role, ...(categoryKey ? [] : teams.map((x) => x.role_id))];
  return [...new Set(ids.filter(Boolean))];
}

const memberIsStaff = (member, guildId, categoryKey) =>
  Boolean(member?.permissions?.has?.(P.ManageGuild)) || staffRoles(guildId, categoryKey).some((id) => roles(member).has(id));
const isStaff = (i, categoryKey) => isAdmin(i) || memberIsStaff(i.member, i.guildId, categoryKey);

module.exports = { isAdmin, isStaff, memberIsStaff, staffRoles };
