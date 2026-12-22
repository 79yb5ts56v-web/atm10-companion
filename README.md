# ATM10 Companion

A calm, installable companion for an All the Mods 10 **8.7** playthrough.

## Run it
    npm install
    npm run dev                      # develop
    npm test                         # unit tests (ATM10_DIR=<pack clone> adds the real quest book tests)
    npm run build && npm run preview # production build
    npm run e2e                      # click-through, with preview running

To publish: upload the contents of `dist/` to a public GitHub repository and turn on Pages (deploy from branch, root).

## Status
| Area | State |
| --- | --- |
| Home, profile, objectives, ideas, session notes, backup | Done |
| Quest book download, search, chapters, prerequisites, rewards, completion | Done |
| Item and mod pages linked to quests | Done, names guessed from item IDs |
| Copy to Claude, paste reply, plan to objective | Done |
| In-app chat (Gemini, Claude) | Built, **not tried against the real services** |
| Safari / real iPhone | **Not tried**; tested in Chromium at iPhone and desktop sizes |

## Backlog
1. Recipe and item-name export from the game (`tools/atm10_companion_probe.js` is the feasibility test).
2. Import completed quests from a single-player save.
3. Short mod profiles with sources, early-game mods first.
4. Session planner: suggested plan with time estimates.
5. Later: cloud sync, ComputerCraft, dependency maps.

## Decisions
- No server. Player data is in IndexedDB on the device; backups are JSON and never include API keys.
- ATM's quests are All Rights Reserved, so none are in this repository. Each device downloads them from
  `AllTheMods/ATM-10` at a pinned commit (`src/pack/manifest.json`).
- Pack knowledge and player data are separate tables, so re-importing the pack keeps progress.
- Exactly one primary objective; choosing another pauses the old one.
- When a prerequisite is "any one of", "mark everything before it" does not guess which branch you took.
