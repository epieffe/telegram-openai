# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start            # Compile TypeScript and run the bot
npm run build        # Production build (clean + compile with tsconfig.release.json)
npm run build:watch  # Watch mode compilation
npm run clean        # Remove build artifacts

npm run lint         # ESLint
npm run prettier     # Prettier formatting
npm test             # Jest tests with coverage
npm run test:watch   # Jest watch mode

npm run release:patch|minor|major  # Bump version and push tag
```

Node.js >= 18 required.

## Architecture

A Telegram bot (using [grammY](https://grammy.dev/)) that connects to OpenAI APIs for chat and image generation.

```
src/
  main.ts              # Entry point: loads .env, starts bot
  bot/
    bot.ts             # Bot setup, command routing, whitelist enforcement
    commands.ts        # Single-shot /chat and /draw for group chats
    conversations.ts   # Multi-turn conversation handlers for private chats
    util.ts            # Permission checking helpers
  ai/
    openai.ts          # OpenAI API calls (chat completions + DALL-E)
    interfaces.ts      # TypeScript interfaces for AI responses
prompt.txt             # System prompt (custom persona)
```

### How it works

**Private chats** use grammY's `@grammyjs/conversations` plugin for stateful multi-turn sessions — `/chat` keeps up to 50 messages of history, `/draw` has unlimited turns. `/exit` ends the session.

**Group chats** use stateless single-shot handlers — `/chat <question>` and `/draw <subject>` with no history.

**Permissions**: If `WHITELISTED_USER_IDS` or `WHITELISTED_GROUP_IDS` env vars are set, only those IDs can use the bot. If neither is set, the bot is public. Group membership is verified via the Telegram API.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `TELEGRAM_TOKEN` | Yes | Bot token from @BotFather |
| `OPENAI_API_KEY` | Yes | OpenAI API key |
| `CHAT_PROMPT_PATH` | No | Path to system prompt file (default: `prompt.txt`) |
| `WHITELISTED_USER_IDS` | No | Comma-separated Telegram user IDs |
| `WHITELISTED_GROUP_IDS` | No | Comma-separated Telegram group IDs |

### Deployment

Multi-stage Dockerfile: `deps → build → runtime`. The GitHub Actions workflow (`.github/workflows/docker-publish.yml`) auto-publishes to Docker Hub on git version tags.
