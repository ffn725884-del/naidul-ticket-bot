const tickets = require('../services/tickets');
const ui = require('../utils/ui');

module.exports = async (i, id, score) => {
  tickets.rate(i.user.id, Number(id), Number(score));
  await ui.say(i, `Thank you. You rated ${score}/5.`);
};
