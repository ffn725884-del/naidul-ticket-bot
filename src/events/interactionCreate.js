const { MessageFlags } = require('discord.js');
const commands = require('../commands');
const { openForm } = require('../commands/create');
const repo = require('../database/repo');
const ui = require('../utils/ui');
const { UserError, tooFast } = require('../utils/guard');

async function route(i) {
  if (i.isAutocomplete()) return commands.get(i.commandName)?.autocomplete?.(i);
  if (i.isChatInputCommand()) {
    if (!i.inGuild()) throw new UserError('Use this in a server.');
    return commands.get(i.commandName)?.execute(i);
  }
  if (i.isModalSubmit()) return require('../modals')(i);
  if (i.isStringSelectMenu() && i.customId === 'panel') {
    const key = i.values[0];
    if (repo.blocked(i.guildId, i.user.id)) {
      return i.reply({
        embeds: [ui.embed('You are blacklisted', 'You can ask the staff to review this.')],
        components: [ui.row(ui.button('a:open', 'Appeal', '📨'))], flags: MessageFlags.Ephemeral,
      });
    }
    return openForm(i, key);
  }
  if (i.isButton()) {
    if (tooFast(`${i.user.id}:${i.customId}`)) throw new UserError('Slow down a little.');
    const [type, a, b] = i.customId.split(':');
    if (type === 't') return require('../buttons/ticket')(i, a, b);
    if (type === 'r') return require('../buttons/rating')(i, a, b);
    if (type === 'a') return require('../buttons/appeal')(i, a, b);
  }
}

module.exports = async (i) => {
  try {
    await route(i);
  } catch (err) {
    const known = err instanceof UserError;
    if (!known) console.error(err);
    if (i.isAutocomplete()) return;
    await ui.say(i, known ? err.message : 'Something went wrong. Check the bot permissions and try again.', false).catch(() => {});
  }
};
