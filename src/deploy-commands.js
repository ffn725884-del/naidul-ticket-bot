const { REST, Routes } = require('discord.js');
const commands = require('./commands');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error('Set DISCORD_TOKEN, CLIENT_ID and GUILD_ID in .env');
  process.exit(1);
}

new REST().setToken(DISCORD_TOKEN)
  .put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: [...commands.values()].map((c) => c.data.toJSON()) })
  .then((r) => console.log(`Deployed ${r.length} commands.`))
  .catch((err) => { console.error(err); process.exit(1); });
