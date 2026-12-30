const { Client, Events, GatewayIntentBits, Partials } = require('discord.js');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel],
});

client.once(Events.ClientReady, require('./events/ready'));
client.on(Events.InteractionCreate, require('./events/interactionCreate'));
client.on(Events.MessageCreate, require('./events/messageCreate'));
client.on(Events.ChannelDelete, require('./events/channelDelete'));
client.on(Events.Error, (err) => console.error(err));
process.on('unhandledRejection', (err) => console.error(err));

client.login(process.env.DISCORD_TOKEN);
