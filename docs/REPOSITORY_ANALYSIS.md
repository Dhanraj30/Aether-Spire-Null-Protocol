# Repository analysis and architecture

Checked on 29 December 2026 against each project's README, licence, latest release and, where one exists, its web package.
**Status: waiting for approval.** Section 8 lists the decisions.

## 1. Recommended engine

**Babylon.js 9.40 with TypeScript 7.1 and Vite 8.4: what the game runs on now.**

- It runs in a browser on any computer with nothing to install, which has been the goal from the start.
- The playable game (three floors, three bosses, combat, quests, saving, tests) is built on it. Godot, Unity, Unreal or raylib would mean starting again.
- Four of the ten repositories work with it today. Two of the ten (Terrain3D, Voxel Tools) only work inside Godot, and two terrain features do not justify moving a finished game.

## 2. Integration matrix

| # | Repository | What it is | Licence | Latest release | In a browser? | Recommendation |
|---|---|---|---|---|---|---|
| 1 | Jolt Physics | C++ library | MIT | 5.7.0, Nov 2026 | Yes: official `jolt-physics` 1.1.2 | **Use** (in the game) |
| 2 | Terrain3D | Godot 4 plugin | MIT | 1.1.0, Oct 2026 | No, needs Godot | **Not suitable** |
| 3 | Effekseer | Effect editor and player | MIT | 1.80.8, Oct 2026 | Yes: WebGL build, WebGPU version started | **Optional** |
| 4 | Voxel Tools | Godot 4 module | MIT | 1.7, Aug 2026 | No, needs Godot | **Not suitable** |
| 5 | Recast Navigation | C++ library | Zlib | 1.6.0, May 2023, still developed | Yes: `@recast-navigation` 0.44.0 (MIT) | **Use** (in the game) |
| 6 | Material Maker | Desktop app | MIT | 1.8, Oct 2026 | Not needed: it exports pictures | **Optional**, as a tool |
| 7 | ozz-animation | C++ library | MIT | 0.17.0, Aug 2026 | Compiles to WebAssembly, no JavaScript package | **Not suitable** now |
| 8 | meshoptimizer | C++ library and `gltfpack` tool | MIT | 1.3, Sep 2026 | Yes: `meshoptimizer` 1.3.0 | **Use** (installed, not connected yet) |
| 9 | FastNoiseLite | Single-file library | MIT | 1.1.1, Mar 2024 | Yes: `fastnoise-lite` 1.1.1 | **Use** (in the game) |
| 10 | raylib | Separate engine | Zlib | 6.2, Oct 2026 | Yes, but it would replace Babylon.js | **Not suitable** |

All ten licences allow free and commercial use. Shipped libraries need their copyright notices included with the game.

## 3. Each repository

### Jolt Physics: use
- **Features for us:** rigid bodies, ragdolls, character controller, vehicles, soft bodies.
- **Used for:** crystal debris when enemies shatter (`src/fx/jolt.ts`), loaded in the background. If it fails to load, a simple built-in version takes over.
- **Next:** falling scenery and ragdolls for defeated human-shaped enemies.
- **Not for player movement:** the combat rules are flat and repeatable, which lets automated tests play whole fights. A physics-driven player would lose that.
- **Cost:** about 2 MB of WebAssembly plus 0.9 MB of script. Objects must be freed by hand. The multithreaded build needs special server headers, so we use the single-threaded one.

### Terrain3D: not suitable
- Excellent terrain (up to 65 km, sculpting, foliage, detail levels), but it is a Godot plugin and cannot run elsewhere.
- **Instead:** terrain meshes shaped by FastNoiseLite, with instanced grass and trees. Our floors are hundreds of metres across, not kilometres.

### Effekseer: optional
- A visual editor for effects plus a player. The editor is the attraction: effects without programming.
- **Issues:** it draws straight to WebGL beside Babylon.js, so the graphics state must be reset around it every frame, and our glow, depth and slow motion would have to be matched by hand. The separate WebGL repository's own release page stopped in 2023; current builds come from the main repository. There is no npm package.
- **Now:** sword trails, sparks, beams and warnings are our own shaders and take few draw calls.
- **Use it if** you want to design effects yourself in an editor. Start with a one-effect trial.

### Voxel Tools: not suitable
- Diggable worlds, only as a Godot module. Its blocky or smoothed terrain also does not match the painted look.
- **Instead:** chosen breakable props with Jolt debris.

### Recast Navigation: use
- **Used for:** paths around obstacles for enemies and the partner (`src/combat/nav.ts`).
- **Next:** its crowd feature, if enemy groups grow beyond the present two or three attackers at a time.
- **Issues:** memory from WebAssembly must be freed by hand (handled). About 0.7 MB.

### Material Maker: optional, as a tool
- Node-based texture painting, free on macOS. It exports normal image files, so nothing is added to the game.
- **Now:** textures are painted by code. Exported textures could replace the weakest ones (stone, bark, cloth).

### ozz-animation: not suitable now
- A very good, fast animation runtime. It is tested on WebAssembly, but we would have to compile it and write and maintain the JavaScript link ourselves.
- **Overlap:** Babylon.js already plays and blends skeleton animation, and the game has its own procedural rig.
- **Reconsider** only if animating many characters becomes the measured bottleneck.

### meshoptimizer: use
- **Next:** `gltfpack` for the hero and any other model file (smaller, faster to draw), and simplified versions of far-away buildings and trees. This matters more as the world grows.
- **Issues:** simplification struggles with hard-edged, many-seamed meshes, so each result needs a look.

### FastNoiseLite: use
- **Used for:** hills, cliffs, rocks, colour variation. Tiny and complete. No recent releases because it needs none.

### raylib: not suitable
- A fine C library for making games from scratch. It draws, takes input and plays sound, all of which Babylon.js and the browser already do. Two engines cannot sensibly share one picture.

## 4. Architecture

```mermaid
flowchart LR
  subgraph In[Input]
    KB[Keyboard, trackpad] --> I[Intent]
    G[Drawn gestures] --> I
    V[Voice] --> I
    C[Later: gamepad, phone, webcam] -.-> I
  end
  subgraph Rules[Rules, no graphics]
    S[Sim] --> P[Player, sword skills]
    S --> E[Enemies, bosses]
    S --> L[Partner]
    N[Pathfinding: Recast] --> S
    GR[Growth: levels, items, quests, save]
  end
  subgraph Out[What you see and hear]
    CAM[Camera]
    A[Characters, animation]
    W[World, dungeon]
    FX[Effects, debris: Jolt]
    UI[HUD, menus]
    AU[Sound, music]
  end
  I --> S
  S -- state --> CAM & A & W & FX & UI
  S -- events --> BUS((Event bus))
  BUS --> GR & FX & UI & AU
  GR -- modifiers --> S
  BJ[Babylon.js 9] --- CAM & A & W & FX
```

The rules never touch graphics. They change state and send events, and everything else reacts. Tests can therefore play whole fights without a browser, and a new controller only has to send the same `Intent` messages. Each third-party library sits behind one or two files of ours.

### What exists and what is missing

| System you asked for | Now | To add |
|---|---|---|
| Player controller | Move, sprint, dodge | Roll animation |
| Camera | Third person, lock-on framing | First person |
| Attacks | Light cuts, drawn sword skills | Heavy attack, true combo chains |
| Stamina, skill cooldowns | Health, potions, burst meter, cooldown on Switch | Stamina, a cooldown per skill |
| Parry and dodge | Timed parry, perfect dodge | A tighter "perfect" grade on the parry |
| Warnings, lock-on, damage | Done | |
| Enemy and boss AI | Done; bosses adapt to your habits | More enemy kinds (three being made) |
| Twin-Fang Sync | Done | |
| Switch! | Partner parry and takeover | Playing as Lyra |
| Skill trees | Levels per skill | A tree per weapon type |
| Boss finishers | Slow-motion crystal shatter | A cinematic finishing move |
| World | Three floors | Open land, villages, dungeons (being made) |
| Materials | Painted by code | Optional Material Maker textures |
| Animation | Procedural | Rigged hero file (being made) |
| Inventory, quests, companion, save | Done, simple | More quests, armour |
| Diegetic HUD | Done | Stamina, cooldowns, area names |

## 5. Folder structure

The present structure stays. New parts are marked `+`.

```
src/
  core/      types, event bus, data, camera, + height, + first-person camera
  combat/    sim, player, enemies, partner, nav, tuning, + stamina, + combos, + finishers
  growth/    levels, items, quests, dialogue, save, + weapon skill trees
  input/     keyboard, trackpad, gestures, voice, + gamepad
  actors/    characters, creatures, animation, model loader
  world/     floors, sky, water, + dungeon, + villages, + places to find
  render/    lighting and shading
  fx/        trails, shatter (Jolt), post-processing
  ui/ audio/
public/models/   optional .glb files, packed with gltfpack
tests/ tools/ docs/ sandbox/
```

## WebGPU trial

Run on 29 December 2026 on this Mac (M5) in a separate copy of the game; the real game was not changed.

| Floor 1, 1344 x 756, High, no frame limit | WebGL 2 (now) | WebGPU |
|---|---|---|
| Time per frame, median of three runs | 3.4 to 4.9 ms | 4.6 to 5.2 ms |
| Script time per frame, median | 2.3 to 3.2 ms | 3.4 to 4.0 ms |
| Loading | 5.9 to 6.4 s | 6.8 to 7.0 s |
| Errors after porting | none | none |

Other jobs were running at the same time, so treat the numbers as approximate. Both are far under the 16.7 ms that 60 fps allows. Floor 75 also ran without errors; Floor 22, Ultra, fights and other browsers were not tried.

**What porting needed:** three switches in the engine set-up, and shader settings declared one per line in four files. It also downloads about 2.7 MB of shader translators.

**Recommendation:** keep WebGL 2 as the default. As a straight swap, WebGPU gave no speed here. It pays off with work done on the graphics chip: very dense grass and leaves moved by wind, thousands of particles, culling large areas. Add it as an option when the open world needs those, falling back to WebGL 2 where a browser lacks it. It does not bring hardware ray tracing.

## 6. Risks

| Risk | Effect | Answer |
|---|---|---|
| Open land costs too much to draw | Below 60 fps, hot laptop | Detail levels, hiding far areas, a measured budget per floor |
| Stamina and cooldowns change the balance | Bosses become too hard or too easy | Repeat the 24-fight test on every difficulty |
| Hero quality | Free image-to-3D tools are weak at faces and hair | Clean CC0 body as the base; keep the built-in hero unless the new one is better |
| Skill trees and stamina make drawing gestures feel restricted | Less fun | Sword skills use cooldowns, only heavy attacks and dodges use stamina |
| First-person view hides large attacks | Unfair hits | Offer it for exploring; return to third person in fights |
| Likeness to Sword Art Online | Legal | Only the genre is shared: all names, characters and designs stay original |

## 7. Milestones

| # | Milestone | State |
|---|---|---|
| 1 | Foundation and architecture | Done |
| 2 | Movement, camera, combat | Playable. Left: stamina, heavy attack, combos, roll, first person |
| 3 | Enemy and boss AI | Playable. Left: more enemies, finishers |
| 4 | Sword skills and effects | Playable. Left: cooldowns, weapon trees |
| 5 | World and exploration | In progress |
| 6 | HUD, inventory, progression | Playable. Left: the new systems' displays |
| 7 | Optimisation and build | Repeats after each milestone; meshoptimizer goes here |

Each milestone ends with tests passing, a full playthrough of all three floors and a working build.

**First playable scope:** Floor 1 complete. Town, open meadow, village, dungeon with the key, boss gate, Ignis, stair to Floor 22; light and heavy attacks, one combo chain, stamina, cooldowns, parry, dodge, lock-on, Switch and one finishing move.

## 8. Decisions needed

1. **Engine:** stay on Babylon.js. *Recommended.*
2. **Repositories:** use Jolt, Recast, FastNoiseLite and meshoptimizer; keep Effekseer and Material Maker as options; leave out the other four. *Recommended.*
3. **New combat systems:** stamina for heavy attacks and dodges, cooldowns for sword skills, combo chains, weapon trees, a finishing move per boss, playing as Lyra. *Recommended in that order.*
4. **Look:** this brief says cel-shaded with crisp outlines, while your reference pictures are softer and more painted. *Recommended: keep the painted light, and make character outlines crisper.*
5. **Graphics interface:** keep WebGL 2, and add WebGPU as an option once the open world needs dense grass and particles. *Recommended.*
