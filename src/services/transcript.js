const fs = require('node:fs');
const path = require('node:path');
const { ROOT, config } = require('../database/db');

const DIR = path.join(ROOT, 'transcripts');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = (url, name) => (/^https:\/\//.test(url) ? `<a href="${esc(url)}" rel="noreferrer">${esc(name)}</a>` : esc(name));

async function fetchAll(channel) {
  const out = [];
  let before;
  for (;;) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    out.push(...batch.values());
    if (batch.size < 100) return out.reverse();
    before = batch.last().id;
  }
}

function render(t, messages) {
  const body = messages.map((m) => `<article>
<header><b>${esc(m.author.tag)}</b> <time>${esc(new Date(m.createdTimestamp).toISOString().replace('T', ' ').slice(0, 16))} UTC</time></header>
<p>${esc(m.content)}</p>
${(m.embeds || []).map((x) => `<blockquote><b>${esc(x.title)}</b><p>${esc(x.description)}</p>${(x.fields || [])
    .map((f) => `<p><b>${esc(f.name)}</b><br>${esc(f.value)}</p>`).join('')}</blockquote>`).join('')}
${[...(m.attachments?.values() || [])].map((a) => `<p>📎 ${link(a.url, a.name)}</p>`).join('')}
</article>`).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Ticket #${esc(t.number)}</title>
<style>body{margin:0 auto;max-width:760px;padding:20px;background:#17163a;color:#eceaff;font:15px/1.55 system-ui,sans-serif}
h1{border-bottom:3px solid #8b5cf6;padding-bottom:8px}article{padding:12px 0;border-bottom:1px solid #35316e}
b{color:#aab2ff}time{color:#9c97cf;font-size:12px}p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}
blockquote{margin:6px 0;padding:6px 12px;border-left:3px solid #4f5dff;background:#211f4d}a{color:#c4b5fd}</style>
<h1>${esc(config.botName)}: ticket #${esc(t.number)}</h1>
<p>Category: ${esc(t.category)} | Owner ID: ${esc(t.owner_id)} | Messages: ${messages.length}</p>
${body}</html>`;
}

async function generate(t, channel) {
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${t.guild_id}-${t.number}.html`);
  fs.writeFileSync(file, render(t, await fetchAll(channel)));
  return file;
}

module.exports = { generate, render, DIR };
