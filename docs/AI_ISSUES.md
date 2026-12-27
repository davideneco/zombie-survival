# AI Issue Log

Shared log of issues discovered by AI agents. Read this file before starting any task and before committing.

## How to contribute

- Append each new finding instead of deleting history.
- Use one table row per issue with the date, agent name, severity, location, evidence, and status.
- Use `Open`, `In progress`, or `Resolved`; add a commit or pull request reference when available.
- Never store secrets, credentials, personal data, generated map data, screenshots, or large logs.

## Issues

| Date | Agent | Severity | Location | Issue | Status |
|---|---|---|---|---|---|
| 2026-12-27 | vibe-code | High | `src/scoreboard.js:94-160` | Potential XSS: unescaped player names and weapon values are rendered through `innerHTML`. | Open |
| 2026-12-27 | vibe-code | High | `server/prod.mjs:44` | Malformed URL decoding can throw outside the request error handler and crash the production server. | Open |
| 2026-12-27 | vibe-code | High | `server/rooms.mjs:100-124`, `src/main.js:2502-2515` | Relayed messages lack schema validation; malformed or unauthorized gameplay events can reach clients. | Open |
| 2026-12-27 | vibe-code | Medium | `server/prod.mjs:47-53` | Static path containment uses `startsWith`; use a robust relative-path check. | Open |
| 2026-12-27 | vibe-code | Medium | `server/accounts.mjs:453-464`, `server/accounts.mjs:559-603` | Auth endpoints lack rate limiting and use synchronous scrypt; password policy and token lifecycle need hardening. | Open |
| 2026-12-27 | vibe-code | Medium | `server/accounts.mjs:1-5`, `server/accounts.mjs:34` | Without `DATABASE_URL`, account persistence falls back to local JSON and may be lost on ephemeral hosts. | Open |
| 2026-12-27 | vibe-code | Medium | `package.json:6-12`, `docs/ARCHITECTURE.md:1-10` | No CI/test script is configured, and architecture documentation is outdated relative to the current Three.js version. | Open |
