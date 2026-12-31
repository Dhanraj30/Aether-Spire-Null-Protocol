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
| 10 | Film tone curve | `aces` | bright sky, blades | off / on / on | below noise | No longer ACES, the key kept its name. One curve on the strongest channel: the hue holds, and brighter never comes out darker (ACES drew white rings round bright clouds). |
| 11 | Rain and snow | `weather` | everywhere outdoors | on / on / on | about 1.5 to 4.5 ms while it falls | Streaks, splashes, wet ground, puddles, rings on the lake, settled snow, grey sky. |
| 12 | Particles simulated on the graphics chip | `particles` | floor 1 field, floor 75 | off / 1280 / 2560 | below noise | Dust, leaves, embers; the hero stirs them. Sparse on purpose, hard to see in a still. |
| 13 | Sky light by direction | `skylight` | shaded sides | on / on / on | below noise | Subtle. |
| 14 | Sunbeams through the shadow maps | `shafts` | floor 22 woods | off / 16 steps / 26 steps | below noise | Weaker on floor 1, where full strength bleached the sky and tower. |
| 15 | Per-object motion blur | `motionblur` | sword swings, running | off / **off** / on | 0 (Ultra: about 1.5 to 2.5 ms, mostly CPU) | Clean, but too faint to be worth its cost on High. |
| 16 | Chase camera | `chasecam` | sprinting | on / on / on | not measured | Falls back, widens, leans into turns, leans towards fights. |
| 17 | Photographed sky | `hdri` | floors 1 and 22 | on / on / on | below noise | Two CC0 panoramas from Poly Haven, about 0.45 MB, sources in `public/sky/SOURCES.txt`, made with `tools/sky.py`. The painted sky stays on floor 75 and takes over in rain and snow. |
| 18 | Surfaces mirror the sky | `env` | armour, buckles, wet stone | on / on / on | below noise | Blurred by roughness. Armour mirrors most, leather a little, also in shade (`polish` in `toon.ts`). |
| 19 | Distance in the colour of the sky | `aerial` | far hills, citadel | on / on / on | about 0.5 to 1 ms at the lake | Blue first, warm towards the sun. Switches itself off in the thick air of the forest, bamboo and gorge. |
| 20 | Depth in paving and walls | `depth` | close paving, floor 1 and dungeons | off / 10 steps / 18 steps | below noise | Only within 18 m. Joints are read from the dark parts of the painted picture. |
| 21 | Long highlights on hair and metal | `aniso` | both leads | on / on / on | below noise | |
| 22 | Wider bloom | none of its own | sun, portals, lamps | off / on / on | below noise | Halved in steps down to a 64th of the picture and added back up. |
| 23 | Modelled meadow | none (src/world/meadow.ts, tread.ts) | floors 1, 22 and 75: downs, farm fields, woods, bamboo way, cloister | thinner, 36 m / 60 m / 74 m | 0 to 2 ms, see Speed | Seven sorts of grass (two common, fine, broad, rusty, low, clover), corn, plumes and flowers, each in its own drifts, all modelled, up to four levels of detail. Bends round people, leans with the wind of its floor. Stays short in camps so warnings can be seen. The farm fields are sown when one gets there and grow up in about 1.5 s; beyond 40 m cards stand for them. The old forest path and Amberfell keep their photo-scanned plants. |
| 24 | Photo bark and leaves | none (src/world/tree-tex.ts, public/tex/trees) | trees of floor 22, painted trees of floor 1 | on / on / on | within the figures for 23 | Bark, leaf clumps and pine boughs from CC0 photographs, evened out so each tree can tint them. Crowns on floor 1 are twelve clumps lit as one round mass. If the pictures cannot be loaded, the painted leaves stay. |

## Speed

- Grass on all floors and new trees (23, 24), High at 1280x720, uncapped, against the build before them, two runs each: farm fields 5.3/6.0 to 6.2/7.8 ms, downs 6.7/7.6 to 7.6/9.3, town 5.7/6.5 to 6.1/7.8, cloister on 75 11.4/11.8 to 11.4/12.2. On floor 22: camp 12.1 to 13.0/13.2 ms, glade 8.7/9.9 to 9.9/10.0. Another program used the graphics chip during some runs; those are left out.
- Never multiply the clock by something that changes, as in `sin(t*(2.+gust))`: the shaking grows with playing time. Let the gust shift the phase instead, `sin(t*2.5+gust*2.4)`.

- Light, sky and materials (17 to 22) together, High at 2016x1134 (1.5x), M5 MacBook, uncapped, against the same build without them: close paving 8.4 to 9.2 ms, town 10.6 to 12.1, lake 15.0 to 16.4, bamboo 15.5 to 15.8, forest 16.5 to 17.7. All but the forest stay under the 16.7 ms that 60 fps needs, the lake only just.
- These runs were made on a warm machine. When cool, the lake took 10.7 to 12.0 ms and the forest 12.4 to 14.7. The laptop slows itself down under long tests, so only runs right after each other, with pauses, can be compared.
- **On a warm machine the forest does not hold 60 fps on High at 1.5x**; without 17 to 22 it is right at the limit.

- Real play, sprinting, 1344x756, M5 MacBook: High held 60 fps on floors 1, 22 and 75 in clear weather, and Ultra on floor 1. In one busy spell floor 1 fell to 57 fps in rain and 59 in snow.
- All features together add roughly 2 to 5 ms per frame.
- The 8 ms goal is **not proven**. In the quietest moments a whole High frame took about 7.5 ms on floor 1 and 8 to 9.3 ms on floor 22, including the wait for the chip that the test forces.
- The machine was shared with other work. Switching nothing at all "cost" up to 1.3 ms, so "below noise" means under about 1.5 ms, not free. The `valley` figure may be too high, because switching it on forces its map to be redrawn.

## For people who get motion sick

`gfx.set('chasecam', false)` and `gfx.set('motionblur', false)`.

## Calls

- `setWeather('clear' | 'rain' | 'snow', amount, seconds)` from `src/render/weather.ts`.
- `skyLight.amount = 0` indoors, `1` outdoors, from `src/render/skylight.ts`.
