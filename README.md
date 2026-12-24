# DEAD AIR: Ten Seconds Live

A first-person 3D arcade shooter built with Three.js. You have ten seconds to live. The clock is your health bar: kills add seconds, hits take them away.

**Play it: https://vanthao03596.github.io/dead-air/**

![Title screen](screenshots/1-title.jpg)

| First kill | The Producer | Low clock |
|---|---|---|
| ![First kill](screenshots/2-first-kill.jpg) | ![The Producer](screenshots/3-boss-the-producer.jpg) | ![Low clock](screenshots/4-low-clock.jpg) |

The whole game is one file, `index.html`. It makes no network requests, so you can also download it and open it offline.

## Controls

| Action | Input |
|---|---|
| Move, look | WASD or arrows, mouse |
| Fire, special | Left click, right click |
| Change special | Scroll or 1-4 |
| Jump, dash, slide | Space, Shift, C |
| Kick | F or middle click |
| Reload, Focus, pause | R, Q, Escape |

Auto-Run in Settings makes the game playable with a mouse alone. Touch screens get a virtual stick and buttons.

## Build

```sh
npm ci
npm run build   # writes index.html
npm run format  # Prettier over src/, run it before committing
```

## Test

```sh
npx playwright install chromium   # once
npm test          # builds, then runs every check in about two minutes
npm run lint
```

GitHub runs the same checks on every pull request, and also checks that `index.html` was rebuilt. For a wider run of the scripted player: `HTML=index.html node tests/batch.mjs '{"ep":"pilot"}' seeds=1-5`.

## Third-party notices

three.js (MIT), Anton and Barlow Condensed (SIL Open Font License 1.1). The full licence texts are inside `index.html` and in the game under Settings.
