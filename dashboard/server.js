// Optional dashboard using only Node built-ins. The bot token never reaches the browser.
const http = require('node:http');
const crypto = require('node:crypto');
const repo = require('../src/database/repo');
const config = require('../config/default');

const sessions = new Map();
const failures = new Map();
const HOUR = 3600e3;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const date = (t) => (t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : '');

const page = (body) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Ticket desk</title>
<style>:root{color-scheme:light dark;--bg:#f4f3ff;--ink:#1d1a45;--line:#c9c5f2;--card:#fff;--blue:#4f5dff;--violet:#8b5cf6}
@media(prefers-color-scheme:dark){:root{--bg:#15132f;--ink:#eceaff;--line:#38336f;--card:#1f1c45}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
header{background:linear-gradient(100deg,var(--blue),var(--violet));color:#fff;padding:20px}main{max-width:900px;margin:auto;padding:16px}
dl{display:flex;flex-wrap:wrap;gap:24px}dt{font-size:13px}dd{margin:0;font-size:30px;font-weight:700}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:var(--card)}th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
form{display:grid;gap:8px;max-width:420px;margin-bottom:12px}input,textarea,button{font:inherit;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}
button{background:var(--blue);color:#fff;border:0;cursor:pointer}:focus-visible{outline:3px solid var(--violet)}summary{cursor:pointer;padding:8px 0}</style>
<header><strong>${esc(config.botName)}</strong></header><main>${body}</main></html>`;

const loginPage = (error = '') => page(`<h1>Sign in</h1><p>${esc(error)}</p>
<form method="post" action="/login"><input type="password" name="password" aria-label="Password" placeholder="Password" required><button>Sign in</button></form>`);

const table = (head, rows) => `<div class="scroll"><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows
  .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;

function home(guild, csrf) {
  const id = guild.id;
  const g = repo.guild(id);
  const { totals: t, staff } = repo.stats(id);
  const hidden = `<input type="hidden" name="csrf" value="${csrf}">`;
  const field = (name, label, value) => `<label>${label}<br><input name="${name}" value="${esc(value)}"></label>`;
  return page(`<h1>${esc(guild.name)}</h1>
<dl>${[['Members', guild.memberCount], ['Open', t.open], ['Closed', t.closed], ['All tickets', t.total], ['Rating', t.rating?.toFixed(1) ?? '-']]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<h2>Staff performance</h2>${table(['Staff ID', 'Tickets', 'Replies', 'Rating'], staff.map((s) => [s.staff_id, s.tickets, s.messages, s.rating?.toFixed(1) ?? '-']))}
<h2>Ticket history</h2>${table(['No.', 'Status', 'Category', 'Priority', 'Owner ID', 'Created (UTC)'], repo.recent(id).map((x) => [x.number, x.status, x.category, x.priority, x.owner_id, date(x.created_at)]))}
<h2>Settings</h2><form method="post" action="/settings">${hidden}
${field('max_open', 'Open tickets per user (1-10)', g.max_open)}${field('cooldown', 'Cooldown seconds', g.cooldown)}${field('inactive_hours', 'Reminder hours (0 = off)', g.inactive_hours)}<button>Save settings</button></form>
<h2>Categories</h2>${[...repo.categories(id, true), { key: '', label: '', emoji: '🎫', questions: [], enabled: 1 }].map((c) => `<details><summary>${esc(c.key ? c.label : 'Add a category')}</summary>
<form method="post" action="/category">${hidden}${field('key', 'Key (a-z)', c.key)}${field('label', 'Name', c.label)}${field('emoji', 'Emoji', c.emoji)}
<label>Questions, one per line<br><textarea name="questions" rows="4">${esc(c.questions.join('\n'))}</textarea></label>
<label><input type="checkbox" name="enabled" ${c.enabled ? 'checked' : ''}> Enabled</label><button>Save category</button></form></details>`).join('')}
<form method="post" action="/logout">${hidden}<button>Sign out</button></form>`);
}

const readForm = (req) => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', (d) => { body += d; if (body.length > 10000) req.destroy(); });
  req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(body))));
  req.on('error', reject);
});

function save(path, guildId, f) {
  if (path === '/settings') {
    const limits = { max_open: [1, 10], cooldown: [0, 86400], inactive_hours: [0, 720] };
    for (const [k, [min, max]] of Object.entries(limits)) {
      const n = Number(f[k]);
      if (Number.isInteger(n) && n >= min && n <= max) repo.setSetting(guildId, k, n);
    }
  }
  if (path === '/category') {
    const key = String(f.key).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
    const questions = String(f.questions).split('\n').map((q) => q.trim().slice(0, 45)).filter(Boolean).slice(0, 5);
    const old = key && repo.category(guildId, key);
    if (!key || !f.label?.trim() || !questions.length || (!old && repo.categories(guildId, true).length >= 25)) return;
    repo.saveCategory(guildId, { ...old, key, label: f.label.trim().slice(0, 45), emoji: f.emoji?.trim().slice(0, 40), questions, enabled: Boolean(f.enabled) });
  }
}

function start(client) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password || password.length < 12) return console.log('Dashboard off (set DASHBOARD_PASSWORD, 12+ characters).');
  const secure = process.env.DASHBOARD_SECURE_COOKIE === 'true' ? '; Secure' : '';
  const server = http.createServer(async (req, res) => {
    const send = (code, html, headers = {}) => {
      res.writeHead(code, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
        ...headers,
      });
      res.end(html);
    };
    const redirect = (headers = {}) => send(303, '', { Location: '/', ...headers });
    try {
      const sid = /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
      let session = sessions.get(sid);
      if (session && session.expires < Date.now()) { sessions.delete(sid); session = null; }
      if (req.method === 'POST' && req.url === '/login') {
        const ip = req.socket.remoteAddress;
        const f = failures.get(ip);
        if (f && f.n >= 5 && Date.now() - f.t < HOUR / 4) return send(429, loginPage('Too many attempts. Try again in 15 minutes.'));
        const form = await readForm(req);
        if (!same(form.password, password)) {
          failures.set(ip, { n: (f && Date.now() - f.t < HOUR / 4 ? f.n : 0) + 1, t: Date.now() });
          return send(401, loginPage('Wrong password.'));
        }
        failures.delete(ip);
        const id = crypto.randomBytes(32).toString('hex');
        sessions.set(id, { csrf: crypto.randomBytes(24).toString('hex'), expires: Date.now() + 8 * HOUR });
        return redirect({ 'Set-Cookie': `sid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure}` });
      }
      if (!session) return send(200, loginPage());
      const guild = client.guilds.cache.get(process.env.GUILD_ID);
      if (!guild) return send(503, page('<p>Set GUILD_ID in .env to a server the bot has joined.</p>'));
      if (req.method === 'POST') {
        const form = await readForm(req);
        if (!same(form.csrf, session.csrf)) return send(403, page('<p>Form expired. Reload and try again.</p>'));
        if (req.url === '/logout') sessions.delete(sid);
        else save(req.url, guild.id, form);
        return redirect();
      }
      return req.url === '/' ? send(200, home(guild, session.csrf)) : send(404, page('<p>Page not found.</p>'));
    } catch (err) {
      console.error(err);
      return send(500, page('<p>Could not load the page. Check the bot log.</p>'));
    }
  });
  server.on('error', (err) => console.error('Dashboard error:', err.message));
  server.listen(Number(process.env.DASHBOARD_PORT) || 3000, process.env.DASHBOARD_HOST || '127.0.0.1',
    () => console.log('Dashboard running.'));
  return server;
}

module.exports = { start };
