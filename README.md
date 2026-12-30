# NAIDUL TICKET BOT (Ultimate Edition)
By NAIDUL DEVELOPING. Node.js, discord.js v14, built-in SQLite (`node:sqlite`).

## Install
1. Install Node.js 22.13 or newer.
2. In this folder run `npm install`, then `npm run check` (offline logic test).
3. An "SQLite is an experimental feature" warning is normal.

## Discord Developer Portal
1. Create an application at discord.com/developers/applications.
2. **Bot** tab: copy/reset the token and turn on **Message Content Intent**.
3. **General Information**: copy the Application ID.
4. **OAuth2 > URL Generator**: scopes `bot` and `applications.commands`. Permissions: View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Manage Channels, Manage Roles, Manage Messages. Open the URL and invite the bot.
5. In Discord enable Developer Mode, right-click your server and copy its ID.

## Configure
Copy `.env.example` to `.env` and set `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`. Never share or commit `.env`.
Brand, colors, emojis, default categories and limits are in `config/default.js`.

## Run
```
npm run deploy   # register slash commands (again after command changes)
npm start
```
Then in Discord:
1. `/ticket-setup general staff_role:@Staff log_channel:#ticket-logs` (make the log channel private; optionally set `parent`).
2. `/ticket-panel` in your public support channel.

## Commands
| Command | Who |
|---|---|
| ticket-create | everyone |
| ticket-close, ticket-reopen | owner or team |
| ticket-claim, unclaim, add, remove, rename, priority, transfer, note, delete | ticket team |
| ticket-stats | staff |
| ticket-blacklist | staff with Manage Messages |
| ticket-setup, panel, backup | Manage Server |

## Features
- **Panel, categories, modals:** select menu opens a form with up to 5 questions per category. Edit with `/ticket-setup category`.
- **Teams:** `/ticket-setup team`, then assign it to a category. Unassigned categories use the default staff role. Changing teams affects new tickets' channel access.
- **Lifecycle:** claim, unclaim, transfer, priority, rename, add/remove, close, reopen, delete with confirmation. Tickets are numbered automatically.
- **Limits:** open-ticket maximum, cooldown, one open ticket per category, button spam protection.
- **Records:** staff notes (never shown in the channel), activity and reopen history, first-response and reply tracking, statistics.
- **Transcripts:** HTML file on close and before delete, sent to the log channel and the owner. Attachment links are Discord links and can expire.
- **Ratings:** 1 to 5 buttons by DM, or in the channel if DMs are closed.
- **Reminders:** one per quiet period after the set number of hours.
- **Blacklist and appeals:** blocked users get an Appeal button on the panel; staff accept or reject in the log channel.
- **Welcome messages:** per category, using `{user}`, `{number}`, `{category}`.
- **Backups:** daily and at startup, last 14 kept in `database/backups`. Restore with the bot stopped: `npm run restore -- <file>`.
- **Restarts:** data lives in SQLite and old buttons keep working.

## Dashboard (optional)
Set `DASHBOARD_PASSWORD` (12+ characters), start the bot, open `http://localhost:3000`. It shows statistics, staff performance and history, and edits limits and categories. It listens on this machine only. To use it remotely, put it behind an HTTPS reverse proxy (or an SSH tunnel) and set `DASHBOARD_SECURE_COOKIE=true`.

## Hosting
Use a host with a **persistent disk** (a VPS, or Railway with a volume mounted at the `database` folder), or your data is lost on redeploy. Transcripts are also sent to the log channel. On a VPS: `npm i -g pm2`, then `pm2 start npm --name tickets -- start` and `pm2 save`.
If your host sets variables itself and has no `.env` file, start with `node src/index.js`.

## Troubleshooting
| Problem | Fix |
|---|---|
| `Used disallowed intents` | Enable Message Content Intent |
| Commands missing | Check IDs, run `npm run deploy` |
| "Setup is not finished" | Set `staff_role` with `/ticket-setup general` |
| Missing Permissions on create | Grant the permissions above, also on the parent category |
| `Cannot find module 'node:sqlite'` | Upgrade Node.js |
| Panel fails after editing a category | Use a valid emoji |
| Rename hangs | Discord limits channel renames to about 2 per 10 minutes |

## Testing checklist (in a test server, with a second account)
- [ ] Open a ticket from the panel and with `/ticket-create`
- [ ] A non-staff account cannot see or claim it
- [ ] Claim, unclaim, transfer, priority, rename, add, remove, note
- [ ] Close: transcript arrives and rating works
- [ ] Reopen, then delete with confirmation
- [ ] Cooldown and open limit apply
- [ ] Blacklist, appeal, accept
- [ ] Restart the bot and use an old button
- [ ] `/ticket-backup create`, then restore
