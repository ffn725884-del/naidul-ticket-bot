const commands = [...require('./create'), ...require('./manage'), ...require('./admin')];
module.exports = new Map(commands.map((c) => [c.data.name, c]));
