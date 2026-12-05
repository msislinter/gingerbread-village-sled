# Gingerbread Village Sled

**Play it live in your browser:** [https://msislinter.github.io/gingerbread-village-sled/](https://msislinter.github.io/gingerbread-village-sled/)

Built for **Factory.ai Guildmas — Stop O (04 / 07 · Dec 4): Gingerbread Village**, created with [Factory Workstreams](https://docs.factory.com/workstreams/quickstart).

## About This Project

### Factory.ai Guildmas · Stop O (Gingerbread Village)
This game is an entry for Stop 04 / 07 of **Factory.ai Guildmas**, where the prompt is to build a gingerbread village (houses, candy, snow, a scene or little game) using **Factory Workstreams**.

Using Workstreams, parallel agents split and built the project end to end:
- One agent built the 3-lane downhill simulation, guaranteed-solvable obstacle pattern generator, 150ms input buffer, Web Audio festive sound effects/music, HUD, and Vitest unit tests.
- Another agent built the Three.js 3D world, procedural textures, gingerbread sled character, moonlit alpine sky, glowing gingerbread cottages, chocolate arch bridges, obstacles, and snow effects.
- After integrating everything, the game was playtested in a live browser and refined across multiple review passes (village density, lighting, downhill scroll direction, and a full-scale lie-flat duck tuck animation).

### Game Concept & Inspiration
**Gingerbread Village Sled** combines the fast, addictive 3-lane arcade flow of **Subway Surfers** with the joyful feel of racing a wooden sled downhill through a snowy Christmas mountain village (inspired by classic winter sledding scenes like the Grinch's snowy hill run, reimagined with a cute **Gingerbread** character riding the wooden sled).

You start at the snowy summit and slide continuously downhill through five festive village zones (**Summit Cottages**, **Candy Cane Market**, **Chocolate Bridge**, **Gingerbread Plaza**, and **Starlight Valley**), weaving past snowmen, wooden fences, candy cane barriers, overhead gingerbread arches, giant lollipops, and snow-covered trees while collecting golden star coins, Christmas sweets, and power-ups.

## Features

- **Cute 3D Gingerbread Character & Wooden Sled:** Piped white icing details, curved Santa hat, fluttering red scarf, and a slatted wooden sled with twin snow-spray plumes that stays visible beneath the character while carving, jumping, and ducking.
- **Continuous Downhill Gingerbread Village:** Moonlit starry sky, glowing full moon, snow-capped alpine peaks, two tiers of warm glowing gingerbread cottages, chocolate arch bridges, decorated Christmas trees, falling snow, and a distant valley skyline.
- **Subway Surfers-Style Controls:** Responsive 3-lane steering, jump arcs, full-scale lie-flat sled tuck + camera dip for ducking under overhead arches, mid-air fast-fall, and 150ms input buffering.
- **Collectibles & Power-Ups:** Spinning golden star coins, candy canes, peppermints, Coin Magnet (with clickable HUD charge button), Sugar Shield, and 2x Sweet Multiplier.
- **Zero External Assets:** All 3D geometry, procedural canvas textures, particle effects, and Web Audio festive SFX/music are generated directly in code.

## Controls

- **Switch lanes:** Swipe left/right, `ArrowLeft` / `ArrowRight`, or `A` / `D`
- **Jump:** Swipe up, `ArrowUp`, `W`, or `Space`
- **Duck / fast-fall:** Swipe down, `ArrowDown`, or `S`
- **Activate Coin Magnet:** Tap/click the bottom-left Magnet button, or press `E`, `M`, or `Shift`
- **Pause:** Top-left yellow button, `P`, or `Escape`

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

## Build & Test

```bash
npm test
npm run build
npm run preview
```

## Tech Stack

- [Three.js](https://threejs.org/) (WebGL 3D rendering & procedural models/textures)
- [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vite.dev/)
- [Vitest](https://vitest.dev/)
- Web Audio API (synthesized holiday SFX & music)
