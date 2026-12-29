# Graphics features

One switch per feature lives in `src/render/gfx.ts`. The quality level sets them all; `gfx.set('key', false)` overrides one, `gfx.set('key', undefined)` gives it back to the level.
Before/after pictures: `shots/gfx-NN-name-before.png` and `-after.png`, same viewpoint, only that switch changed (05 changes four, see its row).

| # | Feature | Key | Where it shows best | Low / High / Ultra | Cost on High | Notes |
|---|---|---|---|---|---|---|
| 1 | Procedural noise on ground and stone | `grain` | every floor, close paving | on / on / on | below noise | Clear gain. |
| 2 | Normal maps on scales and walls | `relief` | floor 1 walls | on / on / on | below noise | Clear on walls. On the leviathan's scales the change is small: they were already deep. |
| 3 | Ambient occlusion | `ao` | contacts, corners | off / 9 taps / 14 taps | below noise | Half size, uses the scene's own depth. |
| 4 | Shadows over the whole valley | `valley` | distant trees and towers | off / on / on | about 2 to 3 ms in the test, see below | Two cascades near (three on Ultra), one wide map beyond. Subtle. |
| 5 | Instanced grass | none of its own | floors 1 and 22 | floors decide | none added | Belongs to the floors; placement not changed. It gained light through the blades, noise and far shadows. Small difference. |
| 6 | Lake reflections | `reflections` | floor 22 | every 2nd frame / every 2nd frame / every frame at double size | about 1 to 4 ms, floor 22 only | The biggest gain. The old mirror was never drawn, so the lake blended in black. |
| 7 | Light through leaves, grass, skin, cloth | `sss` | trees against the sun | on / on / on | below noise | Clear on leaves, subtle on faces. |
| 8 | Volumetric clouds | `clouds` | floors 1 and 22 | off (flat clouds) / on / finer | below noise | Marched into a sky panorama, one strip per frame. The old far cloud sprites remain. |
| 9 | HDR | `hdr` | glows | off / on / on | below noise | Little to see alone; bloom and ACES need it. |
| 10 | ACES tone curve | `aces` | bright sky, blades | off / on / on | below noise | Plain ACES turned gold to cream, so the painted hue is kept and only the highlights roll off. |
| 11 | Rain and snow | `weather` | everywhere outdoors | on / on / on | about 1.5 to 4.5 ms while it falls | Streaks, splashes, wet ground, puddles, rings on the lake, settled snow, grey sky. |
| 12 | Particles simulated on the graphics chip | `particles` | floor 1 field, floor 75 | off / 1280 / 2560 | below noise | Dust, leaves, embers; the hero stirs them. Sparse on purpose, hard to see in a still. |
| 13 | Sky light by direction | `skylight` | shaded sides | on / on / on | below noise | Subtle. |
| 14 | Sunbeams through the shadow maps | `shafts` | floor 22 woods | off / 16 steps / 26 steps | below noise | Weaker on floor 1, where full strength bleached the sky and tower. |
| 15 | Per-object motion blur | `motionblur` | sword swings, running | off / **off** / on | 0 (Ultra: about 1.5 to 2.5 ms, mostly CPU) | Clean, but too faint to be worth its cost on High. |
| 16 | Chase camera | `chasecam` | sprinting | on / on / on | not measured | Falls back, widens, leans into turns, leans towards fights. |

## Speed

- Real play, sprinting, 1344x756, M5 MacBook: High held 60 fps on floors 1, 22 and 75 in clear weather, and Ultra on floor 1. In one busy spell floor 1 fell to 57 fps in rain and 59 in snow.
- All features together add roughly 2 to 5 ms per frame.
- The 8 ms goal is **not proven**. In the quietest moments a whole High frame took about 7.5 ms on floor 1 and 8 to 9.3 ms on floor 22, including the wait for the chip that the test forces.
- The machine was shared with other work. Switching nothing at all "cost" up to 1.3 ms, so "below noise" means under about 1.5 ms, not free. The `valley` figure may be too high, because switching it on forces its map to be redrawn.

## For people who get motion sick

`gfx.set('chasecam', false)` and `gfx.set('motionblur', false)`.

## Calls

- `setWeather('clear' | 'rain' | 'snow', amount, seconds)` from `src/render/weather.ts`.
- `skyLight.amount = 0` indoors, `1` outdoors, from `src/render/skylight.ts`.
