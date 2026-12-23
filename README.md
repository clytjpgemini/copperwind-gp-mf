# Copperwind Grand Prix

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/clytjpgemini/copperwind-gp-mf/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/clytjpgemini/copperwind-gp-mf/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original, zero-dependency, true-3D **WebGL2** desktop browser kart racer built for the [make.fun Best Kart Racer Game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

## Highlights
- **Zero-Dependency True-3D WebGL2 Engine** — custom Blinn-Phong + Fresnel rim shader, hemisphere lighting, horizon mist, painterly sky domes, procedural mipmapped textures, additive radial glow plumes, continuous curved skid & slipstream ribbons.
- **3 Storybook Grand Prix Circuits** with flush diverging shortcuts & chevron boost pads:
  - **Windmill Meadow** — sunlit alpine spring valley, rotating lattice windmills, chalets, snow peaks, and the cobblestone **Mill-Race Covered Bridge** shortcut.
  - **Amber Maple Pass** — golden-hour mountain switchback, scarlet & marigold maple groves, carved stone arch, and the **Sawdust Timber-Trestle** shortcut.
  - **Starlight Clocktower** — indigo night festival, towering brass Victorian clocktower, fairy lights, shimmering harbor reflections, **Lantern Viaduct** shortcut, and 3D firework celebration.
- **Deep Arcade Racing Feel** — 8 color-coded sculpted karts, late-apex racing lines, slipstream slingshots, intentional hop-and-drift with 3 mini-turbo tiers (`Cyan` / `Amber` / `Magenta`), and exact single-360° spin recovery with orbiting dizzy stars.
- **6 Position-Weighted Comeback Items** — `Windburst`, `Seeker Orb` (with glowing curved trail & pre-hit `⚠ LOCK-ON!` warning), `Maple Sap Slick` (yellow/black warning ring), `Brass Aegis`, `Gale Overdrive`, and `Pulse Ring`.
- **Offline Web Audio Synthesizer** — engine harmonics, drift sparks, turbo whoosh, countdown fanfare, lock-on sonar, and victory brass chords. No external assets or network requests.

## Controls
- **W / ↑** Accelerate · **S / ↓** Brake / Reverse
- **A / D** or **← / →** Steer (or hold **Left Mouse** and drag horizontally)
- **Space / Shift** Hop & Drift (hold in corners to charge Cyan → Amber → Magenta mini-turbo)
- **E / Enter / Right-Click** Use Held Item
- **P** Pause · **R** Restart · **M** Mute Audio

## Run Locally
```bash
node serve.ts
# Open http://localhost:8080
```

## Build Dossier (make.fun hand-in)
```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License
MIT — see [LICENSE](LICENSE).
