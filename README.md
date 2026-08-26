# Telegram CA Broadcaster

Send a contract address to one private control bot and have the exact message posted to an allowlist of Telegram groups **from your personal account**.

## What it does

- Accepts commands only from one configured Telegram user ID.
- Accepts control messages only in the bot's private chat.
- Sends from the authenticated personal Telegram account, not from the bot.
- Broadcasts immediately to every configured group—there is no confirmation step.
- Validates EVM and Solana-style contract addresses by default.
- Adds a short delivery gap, handles Telegram's flood-wait behavior, blocks rapid duplicates, and reports failures privately.

## Important account warning

This project uses Telegram's user API (MTProto) because the Bot API cannot make a bot message appear as your personal account. Telegram monitors unofficial API clients and can restrict or ban accounts used for flooding or spam. Use this only in groups where you are allowed to post, keep the target list small, and do not reduce the delivery delay aggressively.

The implementation uses `teleproto`, an actively maintained TypeScript MTProto client compatible with the established GramJS API surface.

## Requirements

- Node.js 20+
- Your personal Telegram account must already be in every target group.
- A private bot created through `@BotFather`
- Telegram API credentials from <https://my.telegram.org/apps>

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example configuration:

   ```bash
   cp .env.example .env
   ```

3. Fill in `BOT_TOKEN`, `OWNER_TELEGRAM_USER_ID`, `TELEGRAM_API_ID`, and `TELEGRAM_API_HASH`.

   You can obtain your numeric Telegram ID by messaging a trusted ID bot or by inspecting your own account with Telegram API tooling. Do not use a group ID here.

4. Generate the personal account session locally:

   ```bash
   npm run session
   ```

   Copy the resulting `TELEGRAM_STRING_SESSION=...` line into `.env`. Treat it like a password: whoever has it can access the authenticated Telegram session.

5. Add your five groups to `TARGET_CHATS`. Public `@username` values are simplest. For private groups, use the numeric chat ID (normally beginning with `-100`).

6. Verify and run:

   ```bash
   npm test
   npm run typecheck
   npm start
   ```

7. Open your control bot in a private chat and send a CA, for example:

   ```text
   0x94fef3763ed87051267dcd7ffc5df416b6c03a7e
   ```

   The exact text is immediately posted to all approved groups from your personal account. The bot then replies privately with `Sent to 5/5 groups.`

## Commands

- `/start` — usage summary
- `/status` — sender mode and target count
- `/groups` — current target allowlist

## Configuration

| Variable | Purpose |
| --- | --- |
| `BOT_TOKEN` | Token for the private control bot |
| `OWNER_TELEGRAM_USER_ID` | Only user allowed to trigger broadcasts; must also match the personal session |
| `TELEGRAM_API_ID` / `TELEGRAM_API_HASH` | Credentials for your Telegram API application |
| `TELEGRAM_STRING_SESSION` | Secret authenticated personal-account session |
| `TARGET_CHATS` | Comma-separated group usernames or numeric IDs |
| `BROADCAST_MODE` | `address_only` (default) or `text` |
| `SEND_DELAY_MS` | Delay between groups; minimum 250 ms, default 900 ms |
| `DEDUPE_WINDOW_SECONDS` | Blocks accidental rapid repeats; set `0` to disable |

## Deployment

Run one instance only. A small always-on VPS or container host works well. Put all `.env` values in the host's secret manager and never bake `.env` into an image. The personal session may receive a new-login alert from Telegram the first time the server connects.

If the control bot says a target failed, confirm your personal account is still a member, can send messages, and the configured username/ID is correct.

## Security notes

- Never commit `.env`.
- Never paste your bot token, API hash, login code, 2FA password, or session string into chats or screenshots.
- If the session string leaks, terminate that session from Telegram **Settings → Devices** and generate a new one.
- The app resolves all targets at startup. A bad target prevents startup instead of allowing an unintended partial configuration.

## Official Telegram references

- Telegram API overview: <https://core.telegram.org/>
- Creating an API application: <https://core.telegram.org/api/obtaining_api_id>
- User authorization: <https://core.telegram.org/api/auth>
- Telegram Bot API: <https://core.telegram.org/bots/api>
- Telegram Terms of Service: <https://telegram.org/tos>
