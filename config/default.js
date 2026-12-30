module.exports = {
  brand: 'NAIDUL DEVELOPING',
  botName: 'NAIDUL TICKET BOT',
  colors: { primary: 0x4f5dff, accent: 0x8b5cf6, success: 0x22c55e, danger: 0xef4444, warning: 0xf59e0b },
  // Replace any value with a custom server emoji such as '<:name:123456789012345678>'
  emojis: {
    ticket: '🎫', claim: '🙋', unclaim: '↩️', close: '🔒', reopen: '🔓', delete: '🗑️',
    ok: '✅', error: '❌', star: '⭐', appeal: '📨', reminder: '⏰',
  },
  priorities: { low: '🟢 Low', normal: '🔵 Normal', high: '🟠 High', urgent: '🔴 Urgent' },
  limits: {
    maxOpenPerUser: 3,
    cooldownSeconds: 120,
    inactiveHours: 24,     // remind after this much silence
    reminderCheckMinutes: 15,
    backupHours: 24,
    backupsToKeep: 14,
  },
  // Seeded once per server; later edit them with /ticket-setup or the dashboard
  categories: [
    { key: 'support', label: 'General Support', emoji: '💬', questions: ['What do you need help with?', 'Describe the details'] },
    { key: 'billing', label: 'Billing', emoji: '💳', questions: ['Order or transaction reference', 'What went wrong?'] },
    { key: 'report', label: 'Report a User', emoji: '🚨', questions: ['Who are you reporting?', 'What happened?', 'Links to proof'] },
    { key: 'partner', label: 'Partnership', emoji: '🤝', questions: ['Your server or brand', 'Your proposal'] },
  ],
  welcome: 'Hello {user}, thanks for opening ticket **#{number}** ({category}). The support team will reply soon.',
};
