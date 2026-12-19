# Swordflight 御剑夜行

A third-person chase-view flight game: ride a moon-white flying sword over an ink-wash
sea of clouds at sunset. Built for make.fun's "Make the best flight game" bounty.

## Core loop — 穿环掠险 + 一剑开山 (thread, graze, split)

- **Thread golden rings** and **graze** ink peaks to build **Sword Intent** (剑意).
- At full intent, **dash** into a mountain marked with a golden crack to **split it in
  two** and fly through the glowing seam for 500 points, with hit-stop and screen shake.
- Spirit orbs, ring combos, a stone bridge over the water, soft collisions (lose speed
  and combo, recover fast — no cheap deaths), forgiving ring/graze hitboxes.
- Flight HUD: **ALT** (m), **SPD** (km/h), **HDG** compass strip, Sword Intent bar.

## Controls

Arrows / WASD / mouse to steer (banking + pitch easing), Space/Shift or click to dash
(FOV widens, speed lines), P to pause. Enter/click to start.

## Tech

- `game/src/main.js` — pseudo-3D canvas projection, course generation (rings, peaks,
  split-mountains, bridge), flight physics, rendering, HUD. No assets, no libraries.
- `game/src/audio.js` — procedural Web Audio: speed-tracking wind, pentatonic guqin
  plucks that climb with ring combos, full-intent sword hum, mountain-split boom.
- `main.ts` / `vendor/` — make.fun kit entry that packages `game/` + `screenshots/`
  into the judge dossier. Run locally with `node serve.ts`, then open localhost:8080.

Palette: warm paper sky `#EFE9DA`, blue-grey far peaks `#91A6A5`, ink near peaks
`#202A2B`, dark-gold rings `#D7A849`, cinnabar sun/sash/trail `#C8321E`.
