# Swordflight 御剑夜行

A third-person pseudo-3D sword-riding flight game in ink-wash style,
built for the make.fun best-flight-game competition. Canvas 2D, plain
ES modules, no libraries, no network requests, procedural Web Audio.

## How to play

You ride a flying sword over ink mountains at dusk, seen from behind.

- **Steer** with arrow keys, WASD, or the mouse.
- **SPACE / click** dashes (wider FOV, speed lines, sword shing).
- **P** pauses, **R** restarts.
- Thread **golden rings** (+1.5 s each), collect **spirit orbs**, skim
  **ink peaks** for near misses, and dive **under stone bridges** —
  all of it charges **Sword Intent**.
- At full Sword Intent, dash into a **cracked peak** (golden crack down
  its face) to split the mountain in two: hit-stop, screen shake,
  blade-light seam, big score.
- Crashes are soft: you only lose speed, combo, and some intent.
  You have **120 seconds**; rings buy time back.

## HUD

Flight instruments in English: **ALT** (metres), **SPD** (km/h), an
**HDG** compass tape, score/combo/time, and the Sword Intent bar.

## Structure

- `game/index.html` — page shell (1280×720 canvas, letterboxed by CSS)
- `game/src/main.js` — world generation, pseudo-3D projection, gameplay,
  rendering (paper sky `#EFE9DA`, far range `#91A6A5`, ink peaks
  `#202A2B`, gold rings `#D7A849`, vermilion sun/ribbons `#C8321E`)
- `game/src/audio.js` — procedural wind, pentatonic ring chimes, sword
  shing, mountain-split boom
- `game/rider.png` — rider sprite generated in-session and chroma-keyed
- `main.ts` / `vendor/` — make.fun kit dossier builder (unmodified)
- `serve.ts` — local static server: `node serve.ts`, then open the page

Screenshot scenes are staged with `?shot=1..4&seed=7` (scripted autopilot).
