# AGENTS.md

## Project snapshot
- Small static Pac-Man clone (no package manager, bundler, tests, lint, or CI). Source of truth is the code in `src/` plus `README.md`.
- Run locally by opening `src/index.html` in a browser. If you use a static server, serve `src/` (or repo root) so the relative `css/` and `js/` paths from `src/index.html` resolve.

## Architecture / wiring
- Browser scripts are loaded as globals in this exact order from `src/index.html`: `js/maze.js` -> `js/game.js` -> `js/render.js` -> `js/main.js`. Keep this order; do not convert one file to ES modules without updating all files and the HTML.
- Shared state crosses files via globals / `window.*` exports (`MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`, `POWER_PELLET_*`, `FRIGHT_FRAMES`, `FRIGHT_SPEED_FACTOR`, `EYES_SPEED`, `EATEN_GHOST_BASE_POINTS`, `PEN_CENTER`, `createGame`, `update`, `DIRS`, `draw`). Preserve these names unless you update every consumer.
- `src/js/maze.js` defines the pristine 28x31 map (`MAZE_STR` -> numeric `MAZE`). `MAZE` must stay immutable; `createGame()` copies it to `game.grid` for per-game mutation (dot/pellet eating).
- Tile encoding is fixed across logic/rendering: `1` wall, `2` dot, `0` empty/passable, `3` ghost-house door, `4` power pellet. Tile `4` does not appear in `MAZE_STR`; `createGame()` places 4 fixed pellets at the map corners (`1,1`, `26,1`, `1,29`, `26,29`) into `game.grid` by replacing dots. `TILE` is 20px and canvas is 560x620 (28x31 tiles).

## Game behavior constraints
- Movement/collision logic in `src/js/game.js` depends on grid alignment (`aligned()`), tunnel wrapping on `TUNNEL_ROW`, and actor-specific rules: Pac-Man is blocked by walls/door (`1`/`3`), ghosts only by walls (`1`).
- Speed values are chosen to re-align on tile centers (see comments in `game.js`); if changing speeds, keep alignment/wrapping/collision behavior intact.
- Power pellets (`4`) trigger a 7s global frightened state: normal ghosts invert once, move at half speed, and flee randomly outside the pen. Eating a frightened ghost scores a 200/400/800/1600 chain and turns it into `eyes` that ignore walls to return to the pen, then wait ~1s before exiting.
- Losing a life resets Pac-Man/ghosts, clears fright/chain, but does not respawn eaten dots or pellets. `dotsRemaining` counts both dots and power pellets.
- `src/js/render.js` must draw from `game.grid` (not `MAZE`) so eaten dots/pellets disappear. HUD/overlay strings are currently Spanish (`SCORE/VIDAS/GANASTE/PERDISTE`); match the existing UI language/style when editing.

## Verification
- No automated checks exist. Manual smoke test: open `src/index.html`, confirm Start overlay works, arrow keys move Pac-Man, dots/score update, ghost collision loses a life/reset, clearing dots shows win, restart works.

## Repo-specific workflow notes
- `README.md` states this project is used for Spec Driven Development. A local spec-design skill is installed at `.agents/skills/spec/SKILL.md` (see `skills-lock.json`); use it only when the user explicitly asks to design/write a spec.
- There are no Cursor/Copilot instruction files and no `opencode.json` in this repo.
