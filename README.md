# Fortis

**Rule-bound trading agents for Elysium.** Describe the plan, rehearse it on history, launch it when the results hold.

[![Live site](https://img.shields.io/badge/live%20site-fortisagent.xyz-f0f0f0?labelColor=131313)](https://fortisagent.xyz)

| | |
|---|---|
| Chain | Elysium (chain id `99901` / `0x1863d`, gas currency HYPE) |
| RPC | `https://rpc.elysium.kinetiq.xyz` |
| Explorer | https://explorer.elysium.kinetiq.xyz |
| Contract address | `TBA` (not announced yet) |

## Overview

Fortis converts a plain-language plan into an agent that trades inside limits you set. The site ships a live market board for Elysium that runs around the clock, independent of any token announcement.

## Features

- Live market board: the nine busiest Elysium pools by 24h volume, plus a reserved first row for the Fortis token.
- Ticker driven by the same feed, refreshed every sixty seconds and paused while the tab is hidden.
- Contract slot at the top of the page: inert until an address is stated, then click-to-copy.
- Single project register (`src/register.js`): every external fact is one record with a state of `stated`, `absent` or `unconfirmed`.
- Static output, no framework, self-hosted fonts.

## Develop

```powershell
npm install
npm run build   # writes the deployable site to dist/
npm run dev     # serves dist/ at http://localhost:4391
```

To announce the contract, set `ca` in `src/register.js` to `{ state: "stated", value: "0x..." }` and rebuild. Social links follow the same pattern: set `state: "stated"` and a `url`.

## Links

- Website: https://fortisagent.xyz
- Explorer: https://explorer.elysium.kinetiq.xyz
- X: not published yet
- GitHub: not published yet
- Whitepaper: [docs/whitepaper.md](docs/whitepaper.md)

## License

MIT, see [LICENSE](LICENSE).
