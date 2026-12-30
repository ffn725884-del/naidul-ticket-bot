const repo = require('../database/repo');

module.exports = (channel) => {
  const t = repo.byChannel(channel.id);
  if (!t) return;
  repo.update(t.id, { status: 'deleted', closed_at: t.closed_at || Date.now() });
  repo.log(t.id, channel.client.user.id, 'channel deleted manually');
};
