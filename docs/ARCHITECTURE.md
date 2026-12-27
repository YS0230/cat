# Architecture and working agreement

CAT ACT NORMAL: 1 human vs 2–8 player cats hidden among NPC cats. Browser game (Three.js + React HUD) and one Node process that serves the static build, HTTP and WebSocket. No database, no Docker, exactly one instance.

## Layers
| Path | Purpose | Owner track |
|---|---|---|
| `shared/types`, `shared/constants`, `shared/protocols`, `shared/sim` | Contract: types, tuning, messages, deterministic movement | lead (small additive edits allowed, see rules) |
| `shared/maps` | Map data: props, colliders, interactables, POIs, spawns | environment |
| `server/src/**` except `game/npc` | Rooms, network, match rules, anti-cheat | server |
| `server/src/game/npc` | NPC AI and navigation | npc |
| `server/src/bots` | Computer players | server |
| `client/src/game/characters`, `client/src/game/animation`, `client/public/models/characters`, `tools/characters` | Cats and human | character |
| `client/src/game/maps`, `client/public/models/props`, `tools/props` | Scene visuals | environment |
| `client/src/game/core`, `camera`, `npcs`, `interactions`, `client/src/multiplayer`, `client/src/main.ts` | Game loop, input, prediction, interpolation, wiring | gameplay client |
| `client/src/game/vfx`, `audio`, `physics` | Particles, sound, cosmetic Rapier debris | vfx/audio |
| `client/src/ui`, `client/src/store` | React UI | ui |
| `tests/e2e`, `docs` | Acceptance, load tests, documents | qa |

Client subsystems meet at `client/src/game/contracts.ts`; UI and game meet at `client/src/store/gameStore.ts`.

## Core decisions
- **Server authority.** Clients send inputs and requests. Position, catches, scores, cooldowns, roles and spawns are decided by the server. 30 Hz tick, 15 Hz snapshots.
- **Prediction.** `stepMovement` is the same function on both sides at a fixed 30 Hz. Snapshots carry `self.ack` and `self.move`; the client rewinds and replays. Remote entities are interpolated ~130 ms in the past.
- **No identity leaks.** The human's client must never receive anything that maps a cat entity to a player. Entity ids are opaque and re-issued on respawn. NPCs use the same movement function, speeds and action vocabulary as players.
- **Computer players are seats without a socket.** A seat has `conn` (a person) or, during a match, `bot` (`BotSeat`). The room hands the bot the messages a socket at that seat would get, and its requests go through the same `Match` checks. Bot brains never import the room or the match. Computers are always ready and present, have no token, never host, give up their seat to people in a full room, and don't keep a room alive.
  - `CREATE_ROOM.solo` = `{ role, players, difficulty }` makes a private room, fills it up to `players` seats and starts.
  - Host only, in the lobby: `PLAYER_ACTION` kinds `add_bot`, `remove_bot`, `set_difficulty`, `set_role`. `set_role` works only while the host is the only person.
  - `RoomInfo.botDifficulty` and `soloRole` hold those settings. `PlayerInfo.isBot` is reported as false to everyone from the countdown until the results.
  - `/health` counts people in `players` and computers in `bots`.
- **One lock-on rule.** `shared/sim/lockOn.ts` picks the cat under the reticle for the client and for computer humans.
- **Clues point at places, never at players.** The human has no tasks and no points for investigating; `INTERACT_OBJECT` only searches boxes for it.
  - `server/src/game/pawPrints.ts`: messy pranks (`MESSY`, `PAWS` in the constants) leave a mess for a while. Any cat that steps in it, player or NPC, leaves prints. `PAW_PRINTS` carries place, direction, kind and age, but no entity, in an order that says nothing about the maker. The human gets only prints within sight.
  - `WORLD_EVENT` `{ e: 'witness', pos }`: a prank on the human's screen and in line of sight. It gives the object's place, not the culprit.
  - Suspect marks (`client/src/game/interactions/suspects.ts`) exist only in the human's client; the server never hears of them. A mark that ended early keeps its slot until its random time is up, so it does not reveal a transform out of sight.
- **Transform has no choice.** `TRANSFORM` has an empty payload. The server picks the look with `shared/sim/nearestLook.ts`; the client uses the same function to announce it. When nobody sees the change, two NPCs change by the same rule.
- **One line of sight.** `shared/sim/sight.ts` (`clearLine`) serves the server's visibility, the bots and the client's marks.
- **Physics split.** Gameplay collision is the shared kinematic controller. Rapier simulates only client-side cosmetic debris triggered by server events, so it never needs syncing.
- **Conventions.** Metres, Y up, floor at y=0. yaw 0 faces +Z, `yaw = atan2(dirX, dirZ)`. Model origins are at the feet.

## Rules for every track
1. Edit only your own paths. For a contract change, make a small additive edit in `shared/` or `contracts.ts` and report it; never rename or remove.
2. Other tracks edit this directory at the same time. A type error in a path you don't own is theirs: ignore it, don't fix it.
3. TypeScript strict, no `any`, split files by responsibility. Imports use explicit `.ts`/`.tsx` and `@shared/...`.
4. Player-visible text is Traditional Chinese. Code comments are short, English, and say why.
5. Original designs only. No assets without a clear CC0 licence; record any used in `docs/ASSETS.md`.
6. Look at what you make: render screenshots and inspect them. Never claim something works that you did not run.
7. No git commands, no deploys, no paid services. Do not use the user's live Blender (MCP) or live Chrome; run Blender with `/Applications/Blender.app/Contents/MacOS/Blender -b`, and Playwright with `channel: 'chrome'`, headless.
8. Slow commands: split independent checks and run them in parallel in one call. Scripts you write to check or measure should finish in about a minute unless reliability needs longer. The machine has 8 cores/16 GB shared by all tracks: at most one Blender and one browser process each. Do not skip checks to save time.
9. Use only your track's port, stop only processes you started, delete only files you created. Build into your own `--outDir` under `/tmp` when testing, so tracks don't overwrite each other's `dist`.
   Ports: character 5201, environment 5202, gameplay client 5203/10203, server 10204, npc 10205, ui 5206/10206, vfx 5207, qa 10208.
10. Finish with a report: what was built, files, tests run and results, contract edits, known problems.
